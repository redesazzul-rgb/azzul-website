/* ==========================================================================
   AZZUL SAN BLAS — RFC 5545 ICALENDAR (.ICS) EXPORTER & PARSER
   Zero external dependencies — Standard Bidirectional Channel Sync
   ========================================================================== */

function toIcsDate(isoDateStr) {
  // '2026-12-05' -> '20261205'
  return String(isoDateStr || '').replace(/-/g, '').slice(0, 8);
}

function toIcsStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function addDaysIso(isoDate, days) {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates an RFC 5545 compliant .ics calendar string for a property.
 * Includes CONFIRMED and active HOLD bookings across all sources (DIRECT_WEB,
 * MANUAL_BLOCK, AIRBNB, BOOKING, VRBO) so every channel stays mutually blocked.
 */
export function generateIcsCalendar(property, bookings) {
  const nowStamp = toIcsStamp(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AZZUL San Blas//Direct Booking & Channel Sync 1.0//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(property.name || property.slug)} - AZZUL`,
    'X-WR-TIMEZONE:America/El_Salvador'
  ];

  for (const b of bookings) {
    if (!['CONFIRMED', 'HOLD'].includes(b.booking_status)) continue;
    const dtStart = toIcsDate(b.check_in);
    const dtEnd = toIcsDate(b.check_out);
    if (dtStart.length !== 8 || dtEnd.length !== 8) continue;

    const uid = b.external_uid
      ? String(b.external_uid)
      : `azzul-booking-${b.id}-${property.slug}@azzulsv.com`;

    const summaryLabel =
      b.source === 'MANUAL_BLOCK'
        ? `Bloqueo Manual - AZZUL (${property.name})`
        : b.source === 'DIRECT_WEB'
        ? `Reservado Web AZZUL (${b.booking_status === 'HOLD' ? 'HOLD' : 'Confirmado'})`
        : `Reservado ${b.source} - Sync AZZUL`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeIcsText(uid)}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summaryLabel)}`,
      `DESCRIPTION:${escapeIcsText(`Origen: ${b.source} | Estado: ${b.booking_status}`)}`,
      'STATUS:CONFIRMED',
      'TRANSP:OPAQUE',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}

function parseIcsDateValue(rawVal) {
  if (!rawVal) return null;
  const clean = rawVal.trim().replace(/^VALUE=DATE:/i, '');
  const m = clean.match(/(\d{4})(\d{2})(\d{2})/);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/**
 * Robust RFC 5545 .ics parser. Unfolds multiline fields and extracts active VEVENTs.
 */
export function parseIcsCalendar(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  // Unfold RFC 5545 folded lines (CRLF/LF followed by single space or tab)
  const unfolded = rawText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }

    if (line === 'END:VEVENT') {
      if (current && current.uid && current.check_in) {
        const status = (current.status || 'CONFIRMED').toUpperCase();
        if (status !== 'CANCELLED') {
          let checkOut = current.check_out;
          if (!checkOut || checkOut <= current.check_in) {
            checkOut = addDaysIso(current.check_in, 1);
          }
          events.push({
            uid: current.uid,
            check_in: current.check_in,
            check_out: checkOut,
            summary: current.summary || 'Reserva Externa (iCal)',
            description: current.description || ''
          });
        }
      }
      current = null;
      continue;
    }

    if (!current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const propKey = line.slice(0, colonIdx).split(';')[0].toUpperCase();
    const propVal = line.slice(colonIdx + 1).trim();

    if (propKey === 'UID') current.uid = propVal;
    else if (propKey === 'DTSTART') current.check_in = parseIcsDateValue(propVal);
    else if (propKey === 'DTEND') current.check_out = parseIcsDateValue(propVal);
    else if (propKey === 'SUMMARY') current.summary = propVal.replace(/\\n/g, ' ').replace(/\\,/g, ',');
    else if (propKey === 'DESCRIPTION') current.description = propVal.replace(/\\n/g, ' ').replace(/\\,/g, ',');
    else if (propKey === 'STATUS') current.status = propVal;
  }

  return events;
}
