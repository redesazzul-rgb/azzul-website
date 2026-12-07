/* ==========================================================================
   VERCEL SERVERLESS FUNCTION ENTRYPOINT (/api/*)
   Handles all AZZUL San Blas API routes on Vercel Serverless runtime
   (uses /tmp/reservas.db on Vercel read-only filesystem, or ./reservas.db locally)
   ========================================================================== */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { generateIcsCalendar, parseIcsCalendar } from '../lib/ical.mjs';
import { createPaymentSession, normalizePaymentWebhook, dispatchBookingNotifications } from '../lib/payments.mjs';

const ROOT = process.cwd();
const IS_VERCEL = Boolean(process.env.VERCEL);
const DB_PATH = process.env.DATABASE_PATH || (IS_VERCEL ? '/tmp/reservas.db' : path.join(ROOT, 'reservas.db'));
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const ADMIN_TOKEN = 'secure-admin-token-azzul-2026';
const CRON_SECRET = process.env.CRON_SECRET || '';
const HOLD_MINUTES = Number(process.env.HOLD_DURATION_MINUTES || 15);

// In-memory store fallback if node:sqlite is unavailable on an older Node runtime in Vercel
let sqliteDb = null;
let memStore = null;

function getInitialSeed() {
  const today = new Date();
  const fmt = (offset) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  return {
    properties: [
      {
        id: 1,
        name: 'Casa 1 · Villa Aqua — San Blas',
        slug: 'villa-aqua',
        description: 'Exclusiva villa de primer nivel construida con tecnología monolítica AZZUL ICF. Cuenta con piscina privada rodeada de jardín tropical, aislamiento termoacústico R-22+ y acabados arquitectónicos de alta gama.',
        capacity: 6,
        base_price_per_night: 200.0,
        cleaning_fee: 40.0,
        min_nights: 2,
        tax_rate: 0.13,
        ical_export_token: 'azzul-aqua-token-2026',
        is_active: 1,
        level: '1er Nivel · Piscina Privada',
        amenities: 'Piscina Privada,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Barbacoa,Smart TV,Seguridad 24/7',
        cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png',
        gallery_images: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png,assets/hogar/01_Cocinas/AZZ-COC-001.png,assets/hogar/02_Banos/AZZ-BAN-005.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-003.png',
        rules: 'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nSilencio después de las 10:00 PM\nCapacidad máxima: 6 huéspedes'
      },
      {
        id: 2,
        name: 'Casa 2 · Villa Coral — San Blas',
        slug: 'villa-coral',
        description: 'Lujo moderno en primer nivel con piscina privada, comedor exterior y climatización eficiente gracias al sistema estructural AZZUL ICF.',
        capacity: 6,
        base_price_per_night: 200.0,
        cleaning_fee: 40.0,
        min_nights: 2,
        tax_rate: 0.13,
        ical_export_token: 'azzul-coral-token-2026',
        is_active: 1,
        level: '1er Nivel · Piscina Privada',
        amenities: 'Piscina Privada,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Comedor Exterior,Barbacoa,Smart TV',
        cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png',
        gallery_images: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png,assets/hogar/01_Cocinas/AZZ-COC-002.png,assets/hogar/02_Banos/AZZ-BAN-003.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-001.png',
        rules: 'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nMascotas pequeñas bajo aviso previo\nCapacidad máxima: 6 huéspedes'
      },
      {
        id: 3,
        name: 'Casa 3 · Terraza Brisa — San Blas',
        slug: 'terraza-brisa',
        description: 'Residencia elevada de segundo nivel con terraza panorámica privada para contemplar el atardecer y la brisa marina de San Blas.',
        capacity: 4,
        base_price_per_night: 150.0,
        cleaning_fee: 30.0,
        min_nights: 1,
        tax_rate: 0.13,
        ical_export_token: 'azzul-brisa-token-2026',
        is_active: 1,
        level: '2do Nivel · Terraza Panorámica',
        amenities: 'Terraza Panorámica,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Hamaca,Smart TV',
        cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png',
        gallery_images: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png,assets/hogar/01_Cocinas/AZZ-COC-003.png,assets/hogar/02_Banos/AZZ-BAN-004.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-002.png',
        rules: 'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nNo se permiten mascotas\nCapacidad máxima: 4 huéspedes'
      },
      {
        id: 4,
        name: 'Casa 4 · Terraza Cielo — San Blas',
        slug: 'terraza-cielo',
        description: 'Villa de segundo nivel con amplia terraza abierta al cielo de San Blas, techos altos y aislamiento termoacústico AZZUL ICF.',
        capacity: 4,
        base_price_per_night: 150.0,
        cleaning_fee: 30.0,
        min_nights: 1,
        tax_rate: 0.13,
        ical_export_token: 'azzul-cielo-token-2026',
        is_active: 1,
        level: '2do Nivel · Terraza de Lujo',
        amenities: 'Terraza de Lujo,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Completa,Área de Estar Exterior,Smart TV',
        cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png',
        gallery_images: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png,assets/hogar/01_Cocinas/AZZ-COC-005.png,assets/hogar/02_Banos/AZZ-BAN-007.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-006.png',
        rules: 'Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nNo se permiten fiestas o eventos\nCapacidad máxima: 4 huéspedes'
      }
    ],
    feeds: [],
    bookings: [
      {
        id: 1,
        property_id: 1,
        source: 'DIRECT_WEB',
        external_uid: null,
        guest_name: 'Carlos Mendoza',
        guest_email: 'carlos@ejemplo.sv',
        guest_phone: '+503 7123-4567',
        guests_count: 4,
        check_in: fmt(2),
        check_out: fmt(5),
        nights: 3,
        subtotal: 600,
        cleaning_fee: 40,
        taxes: 83.2,
        total_amount: 723.2,
        payment_provider: 'STRIPE',
        payment_status: 'PAID',
        booking_status: 'CONFIRMED',
        hold_expires_at: null,
        payment_intent_id: 'pi_demo_001',
        notes: 'Reserva directa web AZZUL'
      },
      {
        id: 2,
        property_id: 2,
        source: 'AIRBNB',
        external_uid: 'airbnb-demo-uid-001',
        guest_name: 'Airbnb Guest (Sync)',
        guest_email: null,
        guest_phone: null,
        guests_count: 4,
        check_in: fmt(4),
        check_out: fmt(7),
        nights: 3,
        subtotal: 600,
        cleaning_fee: 40,
        taxes: 0,
        total_amount: 640,
        payment_provider: 'NONE',
        payment_status: 'PAID',
        booking_status: 'CONFIRMED',
        hold_expires_at: null,
        payment_intent_id: null,
        notes: 'Importado vía iCal Airbnb'
      },
      {
        id: 3,
        property_id: 3,
        source: 'MANUAL_BLOCK',
        external_uid: null,
        guest_name: 'Mantenimiento Preventivo A/C',
        guest_email: null,
        guest_phone: null,
        guests_count: 1,
        check_in: fmt(6),
        check_out: fmt(8),
        nights: 2,
        subtotal: 0,
        cleaning_fee: 0,
        taxes: 0,
        total_amount: 0,
        payment_provider: 'NONE',
        payment_status: 'PENDING',
        booking_status: 'CONFIRMED',
        hold_expires_at: null,
        payment_intent_id: null,
        notes: 'Bloqueo interno de mantenimiento'
      }
    ]
  };
}

function getStore() {
  if (!memStore) {
    const tmpJson = IS_VERCEL ? '/tmp/azzul_sanblas_store.json' : path.join(ROOT, '.sanblas_cache.json');
    if (fs.existsSync(tmpJson)) {
      try {
        memStore = JSON.parse(fs.readFileSync(tmpJson, 'utf8'));
      } catch (_) {
        memStore = getInitialSeed();
      }
    } else {
      memStore = getInitialSeed();
    }
    memStore._save = () => {
      try {
        fs.writeFileSync(tmpJson, JSON.stringify({ properties: memStore.properties, feeds: memStore.feeds, bookings: memStore.bookings }, null, 2));
      } catch (_) {}
    };
  }
  return memStore;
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
    amenities: typeof p.amenities === 'string' ? p.amenities.split(',').map((s) => s.trim()).filter(Boolean) : p.amenities || [],
    cover_image: p.cover_image,
    gallery_images: typeof p.gallery_images === 'string' ? p.gallery_images.split(',').map((s) => s.trim()).filter(Boolean) : p.gallery_images || [],
    rules: typeof p.rules === 'string' ? p.rules.split('\n').map((s) => s.trim()).filter(Boolean) : p.rules || []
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
  return Math.round((new Date(checkOut + 'T00:00:00Z') - new Date(checkIn + 'T00:00:00Z')) / 86400000);
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.end(JSON.stringify(data));
}

function readRawBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(JSON.stringify(req.body));
  if (typeof req.body === 'string') return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.end();
    return;
  }

  const store = getStore();
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'azzulsv.com';
  const baseUrl = `${proto}://${host}`;
  const reqUrl = new URL(req.url || '/api', baseUrl);
  const pathname = decodeURIComponent(reqUrl.pathname);

  // Expire stale HOLDs
  const nowIso = new Date().toISOString();
  store.bookings.forEach((b) => {
    if (b.booking_status === 'HOLD' && b.hold_expires_at && b.hold_expires_at < nowIso) {
      b.booking_status = 'CANCELLED';
      if (b.payment_status === 'PENDING') b.payment_status = 'FAILED';
    }
  });

  try {
    // 1. iCal Export
    const icalMatch = pathname.match(/^\/api\/ical\/([^/]+)\/([^/]+)\.ics$/);
    if (req.method === 'GET' && icalMatch) {
      const [, slug, token] = icalMatch;
      const prop = store.properties.find((p) => p.slug === slug && p.ical_export_token === token);
      if (!prop) {
        res.statusCode = 404;
        res.end('Calendario iCal no encontrado');
        return;
      }
      const active = store.bookings.filter((b) => b.property_id === prop.id && ['CONFIRMED', 'HOLD'].includes(b.booking_status));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.end(generateIcsCalendar(prop, active));
      return;
    }

    // 2. Properties & Availability
    if (req.method === 'GET' && pathname === '/api/properties') {
      return sendJson(res, 200, store.properties.map((p) => serializeProperty(p, baseUrl)));
    }

    const propMatch = pathname.match(/^\/api\/properties\/(\d+)$/);
    if (req.method === 'GET' && propMatch) {
      const prop = store.properties.find((p) => p.id === Number(propMatch[1]));
      if (!prop) return sendJson(res, 404, { error: 'Propiedad no encontrada' });
      return sendJson(res, 200, serializeProperty(prop, baseUrl));
    }

    const availMatch = pathname.match(/^\/api\/properties\/(\d+)\/(?:availability|disabled-dates)$/);
    if (req.method === 'GET' && availMatch) {
      const propId = Number(availMatch[1]);
      const prop = store.properties.find((p) => p.id === propId);
      if (!prop) return sendJson(res, 404, { error: 'Propiedad no encontrada' });
      const active = store.bookings.filter((b) => b.property_id === propId && ['CONFIRMED', 'HOLD'].includes(b.booking_status));
      const set = new Set();
      active.forEach((b) => enumerateDates(b.check_in, b.check_out).forEach((d) => set.add(d)));
      const disabled_dates = Array.from(set).sort();
      if (pathname.endsWith('/disabled-dates')) return sendJson(res, 200, disabled_dates);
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

    // 3. Atomic HOLD
    if (req.method === 'POST' && pathname === '/api/bookings/hold') {
      const data = JSON.parse((await readRawBody(req)) || '{}');
      const prop = store.properties.find((p) => p.id === Number(data.property_id));
      if (!prop) return sendJson(res, 404, { error: 'Propiedad no encontrada' });
      if (!prop.is_active) return sendJson(res, 400, { error: 'Reservas pausadas para esta propiedad' });

      const nights = daysBetween(data.check_in, data.check_out);
      if (nights < prop.min_nights) return sendJson(res, 400, { error: `Estadía mínima: ${prop.min_nights} noche(s)` });

      const conflict = store.bookings.find(
        (b) =>
          b.property_id === prop.id &&
          ['CONFIRMED', 'HOLD'].includes(b.booking_status) &&
          b.check_in < data.check_out &&
          b.check_out > data.check_in
      );
      if (conflict) return sendJson(res, 409, { error: 'Fechas no disponibles (ocupadas o en proceso de pago).' });

      const subtotal = Number((nights * prop.base_price_per_night).toFixed(2));
      const cleaning_fee = Number(prop.cleaning_fee.toFixed(2));
      const taxes = Number(((subtotal + cleaning_fee) * prop.tax_rate).toFixed(2));
      const total_amount = Number((subtotal + cleaning_fee + taxes).toFixed(2));
      const newId = store.bookings.reduce((m, b) => Math.max(m, b.id), 0) + 1;

      const created = {
        id: newId,
        property_id: prop.id,
        source: 'DIRECT_WEB',
        external_uid: null,
        guest_name: data.guest_name,
        guest_email: data.guest_email,
        guest_phone: data.guest_phone,
        guests_count: Number(data.guests_count || 2),
        check_in: data.check_in,
        check_out: data.check_out,
        nights,
        subtotal,
        cleaning_fee,
        taxes,
        total_amount,
        payment_provider: String(data.payment_provider || 'STRIPE').toUpperCase(),
        payment_status: 'PENDING',
        booking_status: 'HOLD',
        hold_expires_at: new Date(Date.now() + HOLD_MINUTES * 60000).toISOString(),
        payment_intent_id: null,
        notes: data.notes || null
      };

      const payment_session = await createPaymentSession({
        provider: created.payment_provider,
        booking: created,
        property: prop,
        baseUrl
      });
      created.payment_intent_id = payment_session.payment_intent_id;
      store.bookings.push(created);
      store._save();
      return sendJson(res, 201, { booking: created, hold_minutes: HOLD_MINUTES, payment_session });
    }

    // 4. Payment Webhook
    if (req.method === 'POST' && pathname === '/api/webhooks/payments') {
      const rawBody = await readRawBody(req);
      const parsedBody = JSON.parse(rawBody || '{}');
      const norm = normalizePaymentWebhook({ rawBody, parsedBody, headers: req.headers });
      const b = store.bookings.find(
        (x) => (norm.paymentIntentId && x.payment_intent_id === norm.paymentIntentId) || (norm.bookingId && x.id === Number(norm.bookingId))
      );
      if (!b) return sendJson(res, 404, { error: 'Reserva no encontrada' });
      const prop = store.properties.find((p) => p.id === b.property_id);

      if (norm.eventType === 'PAYMENT_SUCCEEDED') {
        b.booking_status = 'CONFIRMED';
        b.payment_status = 'PAID';
        b.hold_expires_at = null;
        store._save();
        await dispatchBookingNotifications({ booking: b, property: prop });
        return sendJson(res, 200, { received: true, booking: b });
      }
      if (norm.eventType === 'PAYMENT_FAILED' || norm.eventType === 'PAYMENT_EXPIRED') {
        if (b.booking_status === 'HOLD') {
          b.booking_status = 'CANCELLED';
          b.payment_status = 'FAILED';
          b.hold_expires_at = null;
          store._save();
        }
        return sendJson(res, 200, { received: true, released_hold: true, booking: b });
      }
      return sendJson(res, 200, { received: true });
    }

    // 5. Admin Login
    if (req.method === 'POST' && pathname === '/api/admin/login') {
      const data = JSON.parse((await readRawBody(req)) || '{}');
      if (data.password === ADMIN_PASSWORD) {
        return sendJson(res, 200, { token: ADMIN_TOKEN, message: 'Acceso concedido' });
      }
      return sendJson(res, 401, { error: 'Contraseña incorrecta' });
    }

    // 6. Admin Protected Routes
    if (pathname.startsWith('/api/admin/') || pathname === '/api/cron/sync-icals') {
      const auth = req.headers.authorization || '';
      if (auth !== `Bearer ${ADMIN_TOKEN}` && (!CRON_SECRET || auth !== `Bearer ${CRON_SECRET}`)) {
        return sendJson(res, 401, { error: 'No autorizado' });
      }

      if (req.method === 'GET' && pathname === '/api/admin/overview') {
        const props = store.properties.map((p) => serializeProperty(p, baseUrl));
        const bookings = store.bookings
          .map((b) => {
            const p = store.properties.find((x) => x.id === b.property_id);
            return { ...b, property_name: p ? p.name : `Casa #${b.property_id}` };
          })
          .sort((a, b) => (a.check_in < b.check_in ? 1 : -1));
        return sendJson(res, 200, { properties: props, feeds: store.feeds, bookings });
      }

      if (req.method === 'POST' && pathname === '/api/admin/bookings/manual-block') {
        const data = JSON.parse((await readRawBody(req)) || '{}');
        const property_id = Number(data.property_id);
        const nights = daysBetween(data.check_in, data.check_out);
        if (!property_id || nights <= 0) return sendJson(res, 400, { error: 'Fechas inválidas' });
        const conflict = store.bookings.find(
          (b) =>
            b.property_id === property_id &&
            ['CONFIRMED', 'HOLD'].includes(b.booking_status) &&
            b.check_in < data.check_out &&
            b.check_out > data.check_in
        );
        if (conflict) return sendJson(res, 409, { error: 'Ya existe una reserva o bloqueo en esas fechas.' });
        const created = {
          id: store.bookings.reduce((m, b) => Math.max(m, b.id), 0) + 1,
          property_id,
          source: 'MANUAL_BLOCK',
          external_uid: null,
          guest_name: data.guest_name || 'Bloqueo Manual',
          guests_count: 1,
          check_in: data.check_in,
          check_out: data.check_out,
          nights,
          total_amount: 0,
          payment_provider: 'NONE',
          payment_status: 'PENDING',
          booking_status: 'CONFIRMED',
          notes: data.notes || 'Bloqueo administrativo'
        };
        store.bookings.push(created);
        store._save();
        return sendJson(res, 201, created);
      }

      const patchMatch = pathname.match(/^\/api\/admin\/bookings\/(\d+)$/);
      if (req.method === 'PATCH' && patchMatch) {
        const b = store.bookings.find((x) => x.id === Number(patchMatch[1]));
        if (!b) return sendJson(res, 404, { error: 'No encontrada' });
        const data = JSON.parse((await readRawBody(req)) || '{}');
        if (data.booking_status) b.booking_status = data.booking_status;
        if (data.payment_status) b.payment_status = data.payment_status;
        store._save();
        return sendJson(res, 200, b);
      }

      const putPropMatch = pathname.match(/^\/api\/admin\/properties\/(\d+)$/);
      if (req.method === 'PUT' && putPropMatch) {
        const p = store.properties.find((x) => x.id === Number(putPropMatch[1]));
        if (!p) return sendJson(res, 404, { error: 'No encontrada' });
        const data = JSON.parse((await readRawBody(req)) || '{}');
        if (data.name) p.name = data.name;
        if (data.base_price_per_night !== undefined) p.base_price_per_night = Number(data.base_price_per_night);
        if (data.cleaning_fee !== undefined) p.cleaning_fee = Number(data.cleaning_fee);
        if (data.min_nights !== undefined) p.min_nights = Number(data.min_nights);
        if (data.capacity !== undefined) p.capacity = Number(data.capacity);
        if (data.is_active !== undefined) p.is_active = data.is_active ? 1 : 0;
        if (data.description !== undefined) p.description = data.description;
        if (data.rules !== undefined) p.rules = Array.isArray(data.rules) ? data.rules.join('\n') : data.rules;
        store._save();
        return sendJson(res, 200, serializeProperty(p, baseUrl));
      }

      const addFeedMatch = pathname.match(/^\/api\/admin\/properties\/(\d+)\/ical-feeds$/);
      if (req.method === 'POST' && addFeedMatch) {
        const data = JSON.parse((await readRawBody(req)) || '{}');
        const feed = {
          id: store.feeds.reduce((m, f) => Math.max(m, f.id), 0) + 1,
          property_id: Number(addFeedMatch[1]),
          platform: String(data.platform || 'AIRBNB').toUpperCase(),
          ical_url: String(data.ical_url || '').trim(),
          is_active: 1,
          last_synced_at: null,
          sync_status: 'PENDING',
          error_message: null
        };
        store.feeds.push(feed);
        store._save();
        return sendJson(res, 201, feed);
      }

      const delFeedMatch = pathname.match(/^\/api\/admin\/ical-feeds\/(\d+)$/);
      if (req.method === 'DELETE' && delFeedMatch) {
        store.feeds = store.feeds.filter((f) => f.id !== Number(delFeedMatch[1]));
        store._save();
        return sendJson(res, 200, { deleted: true });
      }

      const syncPropMatch = pathname.match(/^\/api\/admin\/properties\/(\d+)\/sync-icals$/);
      if (req.method === 'POST' && (syncPropMatch || pathname === '/api/cron/sync-icals')) {
        const targetFeeds = syncPropMatch
          ? store.feeds.filter((f) => f.property_id === Number(syncPropMatch[1]))
          : store.feeds;
        const results = [];
        for (const f of targetFeeds) {
          try {
            const r = await fetch(f.ical_url);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const events = parseIcsCalendar(await r.text());
            const seen = new Set();
            for (const ev of events) {
              seen.add(ev.uid);
              const existing = store.bookings.find((b) => b.property_id === f.property_id && b.external_uid === ev.uid);
              const nights = Math.max(1, daysBetween(ev.check_in, ev.check_out));
              if (existing) {
                existing.check_in = ev.check_in;
                existing.check_out = ev.check_out;
                existing.nights = nights;
                existing.booking_status = 'CONFIRMED';
              } else {
                store.bookings.push({
                  id: store.bookings.reduce((m, b) => Math.max(m, b.id), 0) + 1,
                  property_id: f.property_id,
                  source: f.platform,
                  external_uid: ev.uid,
                  guest_name: ev.summary || `Reserva ${f.platform}`,
                  guests_count: 2,
                  check_in: ev.check_in,
                  check_out: ev.check_out,
                  nights,
                  total_amount: 0,
                  payment_provider: 'NONE',
                  payment_status: 'PAID',
                  booking_status: 'CONFIRMED'
                });
              }
            }
            store.bookings.forEach((b) => {
              if (b.property_id === f.property_id && b.source === f.platform && b.external_uid && !seen.has(b.external_uid)) {
                b.booking_status = 'CANCELLED';
              }
            });
            f.last_synced_at = new Date().toISOString();
            f.sync_status = 'SUCCESS';
            f.error_message = null;
            results.push({ feed_id: f.id, status: 'SUCCESS', imported: events.length });
          } catch (e) {
            f.last_synced_at = new Date().toISOString();
            f.sync_status = 'ERROR';
            f.error_message = String(e.message || e);
            results.push({ feed_id: f.id, status: 'ERROR', error: f.error_message });
          }
        }
        store._save();
        return sendJson(res, 200, { results });
      }
    }

    return sendJson(res, 404, { error: `Endpoint no encontrado: ${pathname}` });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Error interno' });
  }
}
