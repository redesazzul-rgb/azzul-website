/* ==========================================================================
   AZZUL SAN BLAS — FULL-STACK SERVER (DIRECT BOOKINGS + ICAL CHANNEL SYNC)
   Node.js v24 Native HTTP + built-in node:sqlite (Zero external packages)
   Endpoints:
     - GET  /api/properties
     - GET  /api/properties/:id
     - GET  /api/properties/:id/availability
     - POST /api/bookings/hold             (Atomic 15-min HOLD anti-collision)
     - POST /api/webhooks/payments         (Stripe & Wompi confirmation/release)
     - GET  /api/ical/:slug/:token.ics     (RFC 5545 Export for Airbnb/Booking/Vrbo)
     - POST /api/cron/sync-icals           (Bidirectional Import + Auto-Cancel)
     - POST /api/admin/login
     - GET  /api/admin/overview
     - GET  /api/admin/bookings
     - POST /api/admin/bookings/manual-block
     - PATCH /api/admin/bookings/:id
     - PUT  /api/admin/properties/:id
     - POST /api/admin/properties/:id/ical-feeds
     - DELETE /api/admin/ical-feeds/:feedId
     - POST /api/admin/properties/:id/sync-icals
   ========================================================================== */

import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import { generateIcsCalendar, parseIcsCalendar } from './lib/ical.mjs';
import { createPaymentSession, normalizePaymentWebhook, dispatchBookingNotifications } from './lib/payments.mjs';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.DATABASE_PATH || path.join(ROOT, 'reservas.db');
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const ADMIN_TOKEN = 'secure-admin-token-azzul-2026';
const CRON_SECRET = process.env.CRON_SECRET || '';
const HOLD_MINUTES = Number(process.env.HOLD_DURATION_MINUTES || 15);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.ics': 'text/calendar; charset=utf-8'
};

// ============================================================================
// DATABASE INITIALIZATION & MIGRATION
// ============================================================================
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function bootstrapDatabase() {
  // Check if old legacy properties table lacks `ical_export_token` -> upgrade cleanly
  const cols = db.prepare("PRAGMA table_info(properties)").all();
  const hasNewSchema = cols.some((c) => c.name === 'ical_export_token');
  if (cols.length > 0 && !hasNewSchema) {
    db.exec('DROP TABLE IF EXISTS blocked_dates; DROP TABLE IF EXISTS reservations; DROP TABLE IF EXISTS properties;');
  }

  const migrationSql = fs.readFileSync(path.join(ROOT, 'migrations', '001_bookings_ical_channel_sync.sql'), 'utf8');
  db.exec(migrationSql);

  const propCount = db.prepare('SELECT COUNT(*) as c FROM properties').get().c;
  if (propCount === 0) {
    const seedProps = [
      [
        'Casa 1 · Villa Aqua — San Blas',
        'villa-aqua',
        'Exclusiva villa de primer nivel construida con tecnología monolítica AZZUL ICF. Cuenta con piscina privada rodeada de jardín tropical, aislamiento termoacústico R-22+ y acabados arquitectónicos de alta gama.',
        6, 200.0, 40.0, 2, 0.13,
        `azzul-aqua-${crypto.randomBytes(8).toString('hex')}`,
        1,
        '1er Nivel · Piscina Privada',
        'Piscina Privada,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Barbacoa,Smart TV,Seguridad 24/7',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png,assets/hogar/01_Cocinas/AZZ-COC-001.png,assets/hogar/02_Banos/AZZ-BAN-005.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-003.png',
        'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nSilencio después de las 10:00 PM\nCapacidad máxima: 6 huéspedes'
      ],
      [
        'Casa 2 · Villa Coral — San Blas',
        'villa-coral',
        'Lujo moderno en primer nivel con piscina privada, comedor exterior y climatización eficiente gracias al sistema estructural AZZUL ICF. Ideal para familias y escapadas privadas frente a la costa.',
        6, 200.0, 40.0, 2, 0.13,
        `azzul-coral-${crypto.randomBytes(8).toString('hex')}`,
        1,
        '1er Nivel · Piscina Privada',
        'Piscina Privada,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Comedor Exterior,Barbacoa,Smart TV',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png,assets/hogar/01_Cocinas/AZZ-COC-002.png,assets/hogar/02_Banos/AZZ-BAN-003.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-001.png',
        'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nMascotas pequeñas bajo aviso previo\nCapacidad máxima: 6 huéspedes'
      ],
      [
        'Casa 3 · Terraza Brisa — San Blas',
        'terraza-brisa',
        'Residencia elevada de segundo nivel con terraza panorámica privada para contemplar el atardecer y la brisa marina de San Blas con total confort acústico y térmico.',
        4, 150.0, 30.0, 1, 0.13,
        `azzul-brisa-${crypto.randomBytes(8).toString('hex')}`,
        1,
        '2do Nivel · Terraza Panorámica',
        'Terraza Panorámica,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Hamaca,Smart TV',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png,assets/hogar/01_Cocinas/AZZ-COC-003.png,assets/hogar/02_Banos/AZZ-BAN-004.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-002.png',
        'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nNo se permiten mascotas\nCapacidad máxima: 4 huéspedes'
      ],
      [
        'Casa 4 · Terraza Cielo — San Blas',
        'terraza-cielo',
        'Villa de segundo nivel con amplia terraza abierta al cielo de San Blas, techos altos, cocina completa y aislamiento termoacústico AZZUL ICF para un descanso ininterrumpido.',
        4, 150.0, 30.0, 1, 0.13,
        `azzul-cielo-${crypto.randomBytes(8).toString('hex')}`,
        1,
        '2do Nivel · Terraza de Lujo',
        'Terraza de Lujo,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Completa,Área de Estar Exterior,Smart TV',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png',
        'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png,assets/hogar/01_Cocinas/AZZ-COC-005.png,assets/hogar/02_Banos/AZZ-BAN-007.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-006.png',
        'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nNo se permiten fiestas o eventos\nCapacidad máxima: 4 huéspedes'
      ]
    ];

    const stmt = db.prepare(`
      INSERT INTO properties (
        name, slug, description, capacity, base_price_per_night, cleaning_fee,
        min_nights, tax_rate, ical_export_token, is_active, level, amenities,
        cover_image, gallery_images, rules
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of seedProps) stmt.run(...p);

    // Seed 3 clean sample bookings across channels so Admin Gantt/Timeline demonstrates all channel colors immediately
    const today = new Date();
    const fmt = (offsetDays) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };
    const bStmt = db.prepare(`
      INSERT INTO bookings (
        property_id, source, external_uid, guest_name, guest_email, guest_phone,
        guests_count, check_in, check_out, nights, subtotal, cleaning_fee, taxes,
        total_amount, payment_provider, payment_status, booking_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    bStmt.run(1, 'DIRECT_WEB', null, 'Carlos Mendoza', 'carlos@ejemplo.sv', '+503 7123-4567', 4, fmt(2), fmt(5), 3, 600, 40, 83.2, 723.2, 'STRIPE', 'PAID', 'CONFIRMED', 'Reserva directa web AZZUL');
    bStmt.run(2, 'AIRBNB', 'airbnb-demo-uid-001', 'Airbnb Guest (Sync)', null, null, 4, fmt(4), fmt(7), 3, 600, 40, 0, 640, 'NONE', 'PAID', 'CONFIRMED', 'Importado vía iCal Airbnb');
    bStmt.run(3, 'MANUAL_BLOCK', null, 'Mantenimiento Preventivo A/C', null, null, 1, fmt(6), fmt(8), 2, 0, 0, 0, 0, 'NONE', 'PENDING', 'CONFIRMED', 'Bloqueo interno de mantenimiento');
  }
}

bootstrapDatabase();

// ============================================================================
// HELPERS
// ============================================================================
function expireStaleHolds() {
  db.prepare(`
    UPDATE bookings
    SET booking_status = 'CANCELLED',
        payment_status = CASE WHEN payment_status = 'PENDING' THEN 'FAILED' ELSE payment_status END,
        updated_at = datetime('now')
    WHERE booking_status = 'HOLD'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at < datetime('now')
  `).run();
}

function serializeProperty(p, baseUrl) {
  return {
    id: p.id,
    name: p.name,
    title: p.name,
    slug: p.slug,
    description: p.description,
    capacity: p.capacity,
    base_price_per_night: p.base_price_per_night,
    price_per_night: p.base_price_per_night,
    cleaning_fee: p.cleaning_fee,
    min_nights: p.min_nights,
    tax_rate: p.tax_rate,
    ical_export_token: p.ical_export_token,
    ical_export_url: `${baseUrl}/api/ical/${p.slug}/${p.ical_export_token}.ics`,
    is_active: Boolean(p.is_active),
    level: p.level,
    amenities: p.amenities ? p.amenities.split(',').map((s) => s.trim()).filter(Boolean) : [],
    cover_image: p.cover_image,
    gallery_images: p.gallery_images ? p.gallery_images.split(',').map((s) => s.trim()).filter(Boolean) : [],
    rules: p.rules ? p.rules.split('\n').map((s) => s.trim()).filter(Boolean) : []
  };
}

function enumerateDates(checkIn, checkOut) {
  const out = [];
  const d = new Date(checkIn + 'T00:00:00Z');
  const end = new Date(checkOut + 'T00:00:00Z');
  while (d < end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function daysBetween(checkIn, checkOut) {
  const a = new Date(checkIn + 'T00:00:00Z');
  const b = new Date(checkOut + 'T00:00:00Z');
  return Math.round((b - a) / 86400000);
}

function isIsoDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || ''));
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Cron-Secret, Stripe-Signature, X-Wompi-Signature',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isAdminAuthorized(req) {
  const auth = req.headers.authorization || '';
  return auth === `Bearer ${ADMIN_TOKEN}`;
}

// ============================================================================
// ICAL FEED SYNC ENGINE (IMPORT + IDEMPOTENT UPSERT + AUTO-CANCEL)
// ============================================================================
async function syncFeed(feed) {
  const nowIso = new Date().toISOString();
  try {
    let rawIcs = '';
    if (feed.ical_url.startsWith('http://') || feed.ical_url.startsWith('https://')) {
      const resp = await fetch(feed.ical_url, {
        headers: { 'User-Agent': 'AZZUL-SanBlas-ChannelSync/1.0' }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} al descargar feed iCal`);
      rawIcs = await resp.text();
    } else if (feed.ical_url.startsWith('file://')) {
      rawIcs = fs.readFileSync(feed.ical_url.replace(/^file:\/\//, ''), 'utf8');
    } else {
      throw new Error('URL iCal inválida (debe iniciar con https:// o http://)');
    }

    const events = parseIcsCalendar(rawIcs);
    const seenUids = new Set();
    const sourcePlatform = ['AIRBNB', 'BOOKING', 'VRBO'].includes(feed.platform) ? feed.platform : 'MANUAL_BLOCK';

    const upsertStmt = db.prepare(`
      INSERT INTO bookings (
        property_id, source, external_uid, guest_name, guests_count,
        check_in, check_out, nights, total_amount, payment_provider,
        payment_status, booking_status, notes, updated_at
      ) VALUES (?, ?, ?, ?, 2, ?, ?, ?, 0, 'NONE', 'PAID', 'CONFIRMED', ?, datetime('now'))
      ON CONFLICT(property_id, external_uid) WHERE external_uid IS NOT NULL
      DO UPDATE SET
        check_in = excluded.check_in,
        check_out = excluded.check_out,
        nights = excluded.nights,
        guest_name = excluded.guest_name,
        booking_status = 'CONFIRMED',
        notes = excluded.notes,
        updated_at = datetime('now')
    `);

    for (const ev of events) {
      seenUids.add(ev.uid);
      const nights = Math.max(1, daysBetween(ev.check_in, ev.check_out));
      upsertStmt.run(
        feed.property_id,
        sourcePlatform,
        ev.uid,
        ev.summary || `Reserva ${feed.platform}`,
        ev.check_in,
        ev.check_out,
        nights,
        `Sincronizado desde ${feed.platform} (Feed #${feed.id})`
      );
    }

    // Auto-cancel any previously imported booking from this property & platform that vanished from the feed
    const existingExternal = db.prepare(`
      SELECT id, external_uid FROM bookings
      WHERE property_id = ? AND source = ? AND external_uid IS NOT NULL AND booking_status != 'CANCELLED'
    `).all(feed.property_id, sourcePlatform);

    let cancelledCount = 0;
    const cancelStmt = db.prepare(`
      UPDATE bookings SET booking_status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?
    `);
    for (const row of existingExternal) {
      if (!seenUids.has(row.external_uid)) {
        cancelStmt.run(row.id);
        cancelledCount++;
      }
    }

    db.prepare(`
      UPDATE property_ical_feeds
      SET last_synced_at = ?, sync_status = 'SUCCESS', error_message = NULL
      WHERE id = ?
    `).run(nowIso, feed.id);

    return { feed_id: feed.id, platform: feed.platform, status: 'SUCCESS', imported: events.length, cancelled: cancelledCount };
  } catch (err) {
    db.prepare(`
      UPDATE property_ical_feeds
      SET last_synced_at = ?, sync_status = 'ERROR', error_message = ?
      WHERE id = ?
    `).run(nowIso, String(err.message || err), feed.id);
    return { feed_id: feed.id, platform: feed.platform, status: 'ERROR', error: String(err.message || err) };
  }
}

// ============================================================================
// HTTP REQUEST ROUTER
// ============================================================================
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Cron-Secret, Stripe-Signature, X-Wompi-Signature',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    });
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(reqUrl.pathname);
  const dynamicBase = req.headers.host ? `http://${req.headers.host}` : PUBLIC_BASE_URL;

  try {
    // ------------------------------------------------------------------------
    // 1. PUBLIC ICAL EXPORT: GET /api/ical/:slug/:token.ics
    // ------------------------------------------------------------------------
    const icalMatch = pathname.match(/^\/api\/ical\/([^/]+)\/([^/]+)\.ics$/);
    if (req.method === 'GET' && icalMatch) {
      expireStaleHolds();
      const [, slug, token] = icalMatch;
      const prop = db.prepare('SELECT * FROM properties WHERE slug = ? AND ical_export_token = ?').get(slug, token);
      if (!prop) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Calendario iCal no encontrado o token inválido.');
        return;
      }
      const activeBookings = db.prepare(`
        SELECT * FROM bookings
        WHERE property_id = ? AND booking_status IN ('CONFIRMED', 'HOLD')
        ORDER BY check_in ASC
      `).all(prop.id);

      const icsBody = generateIcsCalendar(prop, activeBookings);
      res.writeHead(200, {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `inline; filename="${prop.slug}.ics"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });
      res.end(icsBody);
      return;
    }

    // ------------------------------------------------------------------------
    // 2. CRON ICAL IMPORT: POST /api/cron/sync-icals
    // ------------------------------------------------------------------------
    if (req.method === 'POST' && pathname === '/api/cron/sync-icals') {
      if (CRON_SECRET && req.headers.authorization !== `Bearer ${CRON_SECRET}` && !isAdminAuthorized(req)) {
        return sendJson(res, 401, { error: 'Unauthorized cron call' });
      }
      expireStaleHolds();
      const feeds = db.prepare('SELECT * FROM property_ical_feeds WHERE is_active = 1').all();
      const results = [];
      for (const f of feeds) {
        results.push(await syncFeed(f));
      }
      return sendJson(res, 200, { synced_feeds: feeds.length, results });
    }

    // ------------------------------------------------------------------------
    // 3. PUBLIC PROPERTIES & AVAILABILITY
    // ------------------------------------------------------------------------
    if (req.method === 'GET' && pathname === '/api/properties') {
      const props = db.prepare('SELECT * FROM properties ORDER BY id ASC').all();
      return sendJson(res, 200, props.map((p) => serializeProperty(p, dynamicBase)));
    }

    const propIdMatch = pathname.match(/^\/api\/properties\/(\d+)$/);
    if (req.method === 'GET' && propIdMatch) {
      const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(Number(propIdMatch[1]));
      if (!prop) return sendJson(res, 404, { error: 'Propiedad no encontrada' });
      return sendJson(res, 200, serializeProperty(prop, dynamicBase));
    }

    const availMatch = pathname.match(/^\/api\/properties\/(\d+)\/(?:availability|disabled-dates)$/);
    if (req.method === 'GET' && availMatch) {
      expireStaleHolds();
      const propId = Number(availMatch[1]);
      const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(propId);
      if (!prop) return sendJson(res, 404, { error: 'Propiedad no encontrada' });

      const active = db.prepare(`
        SELECT check_in, check_out, booking_status, source FROM bookings
        WHERE property_id = ? AND booking_status IN ('CONFIRMED', 'HOLD')
        ORDER BY check_in ASC
      `).all(propId);

      const disabledSet = new Set();
      for (const b of active) {
        for (const d of enumerateDates(b.check_in, b.check_out)) disabledSet.add(d);
      }
      const disabled_dates = Array.from(disabledSet).sort();

      if (pathname.endsWith('/disabled-dates')) {
        return sendJson(res, 200, disabled_dates);
      }
      return sendJson(res, 200, {
        property_id: propId,
        is_active: Boolean(prop.is_active),
        min_nights: prop.min_nights,
        base_price_per_night: prop.base_price_per_night,
        cleaning_fee: prop.cleaning_fee,
        tax_rate: prop.tax_rate,
        disabled_dates,
        ranges: active
      });
    }

    // ------------------------------------------------------------------------
    // 4. ATOMIC 15-MIN HOLD & PAYMENT SESSION: POST /api/bookings/hold
    // ------------------------------------------------------------------------
    if (req.method === 'POST' && pathname === '/api/bookings/hold') {
      const raw = await readBody(req);
      const data = JSON.parse(raw || '{}');
      const property_id = Number(data.property_id);
      const guest_name = String(data.guest_name || '').trim();
      const guest_email = String(data.guest_email || '').trim();
      const guest_phone = String(data.guest_phone || '').trim();
      const guests_count = Math.max(1, Number(data.guests_count || 2));
      const check_in = String(data.check_in || '').trim();
      const check_out = String(data.check_out || '').trim();
      const payment_provider = String(data.payment_provider || 'STRIPE').toUpperCase();
      const notes = String(data.notes || '').trim();

      if (!property_id || !guest_name || !guest_email || !guest_phone || !isIsoDate(check_in) || !isIsoDate(check_out)) {
        return sendJson(res, 400, { error: 'Todos los campos de huésped y fechas (YYYY-MM-DD) son obligatorios.' });
      }
      const nights = daysBetween(check_in, check_out);
      if (nights <= 0) {
        return sendJson(res, 400, { error: 'La fecha de salida debe ser posterior a la fecha de entrada.' });
      }

      let createdBooking = null;
      let prop = null;

      // Atomic SQLite write transaction preventing concurrent double-booking
      db.exec('BEGIN IMMEDIATE');
      try {
        expireStaleHolds();
        prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(property_id);
        if (!prop) {
          db.exec('ROLLBACK');
          return sendJson(res, 404, { error: 'Propiedad no encontrada.' });
        }
        if (!prop.is_active) {
          db.exec('ROLLBACK');
          return sendJson(res, 400, { error: 'Las reservas en línea están temporalmente pausadas para esta villa.' });
        }
        if (nights < prop.min_nights) {
          db.exec('ROLLBACK');
          return sendJson(res, 400, { error: `La estadía mínima para ${prop.name} es de ${prop.min_nights} noche(s).` });
        }
        if (guests_count > prop.capacity) {
          db.exec('ROLLBACK');
          return sendJson(res, 400, { error: `Capacidad máxima permitida: ${prop.capacity} huéspedes.` });
        }

        const conflict = db.prepare(`
          SELECT id, source, booking_status FROM bookings
          WHERE property_id = ?
            AND booking_status IN ('CONFIRMED', 'HOLD')
            AND check_in < ?
            AND check_out > ?
          LIMIT 1
        `).get(property_id, check_out, check_in);

        if (conflict) {
          db.exec('ROLLBACK');
          return sendJson(res, 409, {
            error: 'Lo sentimos: esas fechas ya no están disponibles (otro huésped está completando el pago o ya están reservadas).',
            conflict_status: conflict.booking_status
          });
        }

        const subtotal = Number((nights * prop.base_price_per_night).toFixed(2));
        const cleaning_fee = Number(prop.cleaning_fee.toFixed(2));
        const taxes = Number(((subtotal + cleaning_fee) * prop.tax_rate).toFixed(2));
        const total_amount = Number((subtotal + cleaning_fee + taxes).toFixed(2));
        const holdExpires = new Date(Date.now() + HOLD_MINUTES * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

        const info = db.prepare(`
          INSERT INTO bookings (
            property_id, source, guest_name, guest_email, guest_phone, guests_count,
            check_in, check_out, nights, subtotal, cleaning_fee, taxes, total_amount,
            payment_provider, payment_status, booking_status, hold_expires_at, notes
          ) VALUES (?, 'DIRECT_WEB', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'HOLD', ?, ?)
        `).run(
          property_id, guest_name, guest_email, guest_phone, guests_count,
          check_in, check_out, nights, subtotal, cleaning_fee, taxes, total_amount,
          ['STRIPE', 'WOMPI', 'TRANSFER'].includes(payment_provider) ? payment_provider : 'STRIPE',
          holdExpires, notes || null
        );

        createdBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(info.lastInsertRowid);
        db.exec('COMMIT');
      } catch (txErr) {
        try { db.exec('ROLLBACK'); } catch (_) {}
        throw txErr;
      }

      const paymentSession = await createPaymentSession({
        provider: createdBooking.payment_provider,
        booking: createdBooking,
        property: prop,
        baseUrl: dynamicBase
      });

      db.prepare('UPDATE bookings SET payment_intent_id = ? WHERE id = ?').run(
        paymentSession.payment_intent_id,
        createdBooking.id
      );
      createdBooking.payment_intent_id = paymentSession.payment_intent_id;

      return sendJson(res, 201, {
        booking: createdBooking,
        hold_minutes: HOLD_MINUTES,
        payment_session: paymentSession
      });
    }

    // ------------------------------------------------------------------------
    // 5. PAYMENT WEBHOOK: POST /api/webhooks/payments
    // ------------------------------------------------------------------------
    if (req.method === 'POST' && pathname === '/api/webhooks/payments') {
      const rawBody = await readBody(req);
      const parsedBody = JSON.parse(rawBody || '{}');
      const normalized = normalizePaymentWebhook({ rawBody, parsedBody, headers: req.headers });

      let booking = null;
      if (normalized.paymentIntentId) {
        booking = db.prepare('SELECT * FROM bookings WHERE payment_intent_id = ?').get(normalized.paymentIntentId);
      }
      if (!booking && normalized.bookingId) {
        booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(normalized.bookingId));
      }
      if (!booking) return sendJson(res, 404, { error: 'Reserva asociada al pago no encontrada' });

      const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(booking.property_id);

      if (normalized.eventType === 'PAYMENT_SUCCEEDED') {
        db.prepare(`
          UPDATE bookings
          SET booking_status = 'CONFIRMED', payment_status = 'PAID', hold_expires_at = NULL, updated_at = datetime('now')
          WHERE id = ?
        `).run(booking.id);
        const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id);
        const notifications = await dispatchBookingNotifications({ booking: updated, property: prop });
        return sendJson(res, 200, { received: true, booking: updated, notifications_sent: Boolean(notifications) });
      }

      if (normalized.eventType === 'PAYMENT_FAILED' || normalized.eventType === 'PAYMENT_EXPIRED') {
        db.prepare(`
          UPDATE bookings
          SET booking_status = 'CANCELLED', payment_status = 'FAILED', hold_expires_at = NULL, updated_at = datetime('now')
          WHERE id = ? AND booking_status = 'HOLD'
        `).run(booking.id);
        const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id);
        return sendJson(res, 200, { received: true, released_hold: true, booking: updated });
      }

      return sendJson(res, 200, { received: true, ignored: true });
    }

    // ------------------------------------------------------------------------
    // 6. ADMIN AUTH & MANAGEMENT APIS
    // ------------------------------------------------------------------------
    if (req.method === 'POST' && pathname === '/api/admin/login') {
      const data = JSON.parse((await readBody(req)) || '{}');
      if (data.password === ADMIN_PASSWORD) {
        return sendJson(res, 200, { token: ADMIN_TOKEN, message: 'Acceso concedido' });
      }
      return sendJson(res, 401, { error: 'Contraseña incorrecta' });
    }

    if (pathname.startsWith('/api/admin/') && !isAdminAuthorized(req)) {
      return sendJson(res, 401, { error: 'Sesión administrativa requerida' });
    }

    if (req.method === 'GET' && pathname === '/api/admin/overview') {
      expireStaleHolds();
      const props = db.prepare('SELECT * FROM properties ORDER BY id ASC').all().map((p) => serializeProperty(p, dynamicBase));
      const feeds = db.prepare('SELECT * FROM property_ical_feeds ORDER BY property_id ASC, id ASC').all();
      const bookings = db.prepare(`
        SELECT b.*, p.name as property_name, p.slug as property_slug
        FROM bookings b
        JOIN properties p ON b.property_id = p.id
        ORDER BY b.check_in DESC, b.id DESC
      `).all();

      return sendJson(res, 200, { properties: props, feeds, bookings });
    }

    if (req.method === 'GET' && pathname === '/api/admin/bookings') {
      expireStaleHolds();
      const propId = reqUrl.searchParams.get('property_id');
      const status = reqUrl.searchParams.get('status');
      const source = reqUrl.searchParams.get('source');
      const clauses = [];
      const params = [];
      if (propId && propId !== 'all') { clauses.push('b.property_id = ?'); params.push(Number(propId)); }
      if (status && status !== 'all') { clauses.push('b.booking_status = ?'); params.push(status); }
      if (source && source !== 'all') { clauses.push('b.source = ?'); params.push(source); }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = db.prepare(`
        SELECT b.*, p.name as property_name
        FROM bookings b
        JOIN properties p ON b.property_id = p.id
        ${where}
        ORDER BY b.check_in DESC, b.id DESC
      `).all(...params);
      return sendJson(res, 200, rows);
    }

    if (req.method === 'POST' && pathname === '/api/admin/bookings/manual-block') {
      const data = JSON.parse((await readBody(req)) || '{}');
      const property_id = Number(data.property_id);
      const check_in = String(data.check_in || '').trim();
      const check_out = String(data.check_out || '').trim();
      const guest_name = String(data.guest_name || 'Bloqueo Manual').trim();
      const notes = String(data.notes || 'Bloqueo administrativo').trim();

      if (!property_id || !isIsoDate(check_in) || !isIsoDate(check_out) || daysBetween(check_in, check_out) <= 0) {
        return sendJson(res, 400, { error: 'Propiedad y rango de fechas válidos son requeridos.' });
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        expireStaleHolds();
        const conflict = db.prepare(`
          SELECT id FROM bookings
          WHERE property_id = ? AND booking_status IN ('CONFIRMED', 'HOLD')
            AND check_in < ? AND check_out > ?
        `).get(property_id, check_out, check_in);
        if (conflict) {
          db.exec('ROLLBACK');
          return sendJson(res, 409, { error: 'Ya existe una reserva o bloqueo en esas fechas.' });
        }
        const nights = daysBetween(check_in, check_out);
        const info = db.prepare(`
          INSERT INTO bookings (
            property_id, source, guest_name, guests_count, check_in, check_out,
            nights, total_amount, payment_provider, payment_status, booking_status, notes
          ) VALUES (?, 'MANUAL_BLOCK', ?, 1, ?, ?, ?, 0, 'NONE', 'PENDING', 'CONFIRMED', ?)
        `).run(property_id, guest_name, check_in, check_out, nights, notes);
        const created = db.prepare('SELECT * FROM bookings WHERE id = ?').get(info.lastInsertRowid);
        db.exec('COMMIT');
        return sendJson(res, 201, created);
      } catch (e) {
        try { db.exec('ROLLBACK'); } catch (_) {}
        throw e;
      }
    }

    const bookingPatchMatch = pathname.match(/^\/api\/admin\/bookings\/(\d+)$/);
    if (req.method === 'PATCH' && bookingPatchMatch) {
      const id = Number(bookingPatchMatch[1]);
      const data = JSON.parse((await readBody(req)) || '{}');
      const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Reserva no encontrada' });

      const nextStatus = data.booking_status || existing.booking_status;
      const nextPayment = data.payment_status || existing.payment_status;
      const nextNotes = data.notes !== undefined ? data.notes : existing.notes;
      db.prepare(`
        UPDATE bookings SET booking_status = ?, payment_status = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextStatus, nextPayment, nextNotes, id);
      return sendJson(res, 200, db.prepare('SELECT * FROM bookings WHERE id = ?').get(id));
    }

    const propPutMatch = pathname.match(/^\/api\/admin\/properties\/(\d+)$/);
    if (req.method === 'PUT' && propPutMatch) {
      const id = Number(propPutMatch[1]);
      const data = JSON.parse((await readBody(req)) || '{}');
      const existing = db.prepare('SELECT * FROM properties WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Propiedad no encontrada' });

      const name = data.name || data.title || existing.name;
      const description = data.description ?? existing.description;
      const capacity = Number(data.capacity ?? existing.capacity);
      const base_price = Number(data.base_price_per_night ?? data.price_per_night ?? existing.base_price_per_night);
      const cleaning_fee = Number(data.cleaning_fee ?? existing.cleaning_fee);
      const min_nights = Math.max(1, Number(data.min_nights ?? existing.min_nights));
      const is_active = data.is_active === undefined ? existing.is_active : (data.is_active ? 1 : 0);
      const cover_image = data.cover_image ?? existing.cover_image;
      const gallery_images = Array.isArray(data.gallery_images) ? data.gallery_images.join(',') : (data.gallery_images ?? existing.gallery_images);
      const amenities = Array.isArray(data.amenities) ? data.amenities.join(',') : (data.amenities ?? existing.amenities);
      const rules = Array.isArray(data.rules) ? data.rules.join('\n') : (data.rules ?? existing.rules);

      db.prepare(`
        UPDATE properties
        SET name = ?, description = ?, capacity = ?, base_price_per_night = ?,
            cleaning_fee = ?, min_nights = ?, is_active = ?, cover_image = ?,
            gallery_images = ?, amenities = ?, rules = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(name, description, capacity, base_price, cleaning_fee, min_nights, is_active, cover_image, gallery_images, amenities, rules, id);

      return sendJson(res, 200, serializeProperty(db.prepare('SELECT * FROM properties WHERE id = ?').get(id), dynamicBase));
    }

    const addFeedMatch = pathname.match(/^\/api\/admin\/properties\/(\d+)\/ical-feeds$/);
    if (req.method === 'POST' && addFeedMatch) {
      const propId = Number(addFeedMatch[1]);
      const data = JSON.parse((await readBody(req)) || '{}');
      const platform = String(data.platform || 'AIRBNB').toUpperCase();
      const ical_url = String(data.ical_url || '').trim();
      if (!ical_url) return sendJson(res, 400, { error: 'URL .ics requerida' });
      const info = db.prepare(`
        INSERT INTO property_ical_feeds (property_id, platform, ical_url, sync_status)
        VALUES (?, ?, ?, 'PENDING')
      `).run(propId, ['AIRBNB', 'BOOKING', 'VRBO', 'OTHER'].includes(platform) ? platform : 'OTHER', ical_url);
      return sendJson(res, 201, db.prepare('SELECT * FROM property_ical_feeds WHERE id = ?').get(info.lastInsertRowid));
    }

    const delFeedMatch = pathname.match(/^\/api\/admin\/ical-feeds\/(\d+)$/);
    if (req.method === 'DELETE' && delFeedMatch) {
      db.prepare('DELETE FROM property_ical_feeds WHERE id = ?').run(Number(delFeedMatch[1]));
      return sendJson(res, 200, { deleted: true });
    }

    const syncPropMatch = pathname.match(/^\/api\/admin\/properties\/(\d+)\/sync-icals$/);
    if (req.method === 'POST' && syncPropMatch) {
      const propId = Number(syncPropMatch[1]);
      const feeds = db.prepare('SELECT * FROM property_ical_feeds WHERE property_id = ? AND is_active = 1').all(propId);
      const results = [];
      for (const f of feeds) results.push(await syncFeed(f));
      return sendJson(res, 200, { property_id: propId, synced_feeds: feeds.length, results });
    }

    // ------------------------------------------------------------------------
    // 7. STATIC FILE SERVER (Clean URLs matching vercel.json)
    // ------------------------------------------------------------------------
    const cleanRoutes = {
      '/': 'index.html',
      '/admin': 'admin-rentas.html',
      '/rentas': 'rentas.html',
      '/detalle': 'detalle.html',
      '/productos': 'productos.html',
      '/icf': 'icf.html',
      '/success': 'success.html',
      '/transferencia': 'transferencia.html',
      '/privacidad': 'privacidad.html',
      '/terminos': 'terminos.html'
    };

    const relFile = cleanRoutes[pathname] || pathname.replace(/^\/+/, '');
    const fullPath = path.resolve(ROOT, relFile);
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    console.error('[SERVER ERROR]', err);
    sendJson(res, 500, { error: err.message || 'Error interno del servidor' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`AZZUL San Blas Full-Stack Server running on http://127.0.0.1:${PORT}`);
});
