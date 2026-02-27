import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(projectRoot, '.env') });
dotenv.config({ path: path.join(projectRoot, '.env.local'), override: false });
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { DateTime } from 'luxon';
import { openDb } from './db.js';
import { sendBookingNotification } from './email.js';

// Log any crash so we see why the server is "not running"
process.on('uncaughtException', (err) => {
  console.error('');
  console.error('[FATAL] Server crashed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
process.on('unhandledRejection', (err) => {
  console.error('[FATAL] Unhandled promise rejection:', err);
  process.exit(1);
});

const TIMEZONE = process.env.BOOKING_TZ || 'Europe/Berlin';

// Default hours (Berlin local time)
const OPEN_HOUR = Number(process.env.OPEN_HOUR || 10); // 10:00
const CLOSE_HOUR = Number(process.env.CLOSE_HOUR || 20); // 20:00
const SLOT_INTERVAL_MIN = Number(process.env.SLOT_INTERVAL_MIN || 15);
const CAPACITY = Number(process.env.CAPACITY || 2);

let db;
try {
  db = openDb();
} catch (e) {
  console.error('[FATAL] Database failed to open:', e.message);
  console.error('  Try: npm install (better-sqlite3 may need rebuilding)');
  process.exit(1);
}

const app = express();

// Log every request first (before body parsing) so we know if the request reaches the server at all
app.use((req, res, next) => {
  if (req.method === 'POST' && (req.url === '/api/bookings' || req.url === '/api/bookings/')) {
    console.log('[API] Request reached server:', req.method, req.url);
  }
  next();
});

app.use(cors());

// Catch JSON body parse errors so we return JSON 500 and see the real reason (e.g. "Unexpected token")
app.use(express.json({
  strict: true,
  verify: (req, res, buf, encoding) => {
    if (req.url === '/api/bookings' || req.url === '/api/bookings/') {
      try {
        const raw = buf.toString(encoding || 'utf8');
        if (raw && raw.length > 0) console.log('[API] Body length:', raw.length, 'first 200 chars:', raw.slice(0, 200));
      } catch (e) {
        console.warn('[API] Could not log body:', e.message);
      }
    }
  },
}));

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3333';
const ADMIN_KEY = String(process.env.ADMIN_KEY || '').trim();

// When ADMIN_KEY is set, require x-admin-key header to match. Otherwise allow (dev).
function requireAdmin(req, res, next) {
  if (!ADMIN_KEY) return next();
  const provided = String(req.headers['x-admin-key'] || '').trim();
  if (provided !== ADMIN_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// Admin login: when ADMIN_KEY is set, password must match. When not set (dev), any password works.
app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password || '').trim();
  if (!password) return res.status(400).json({ error: 'Missing password.' });
  if (ADMIN_KEY && password !== ADMIN_KEY) {
    return res.status(401).json({ error: 'Invalid password.' });
  }
  const token = ADMIN_KEY || 'dev-admin';
  res.json({ token });
});

app.get('/', (req, res) => {
  // Return 200 for health checks (Railway, load balancers); redirect browsers to frontend
  const wantsHtml = (req.headers.accept || '').includes('text/html');
  if (wantsHtml) {
    res.redirect(302, FRONTEND_URL);
  } else {
    res.status(200).json({ ok: true, message: 'Booking API' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/services', (_req, res) => {
  const rows = db
    .prepare(`select id, name, duration_min from services where active = 1 order by duration_min asc`)
    .all();
  res.json({ services: rows });
});

app.get('/api/availability', (req, res) => {
  const date = String(req.query.date || '');
  const serviceId = String(req.query.serviceId || '');

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid date. Expected YYYY-MM-DD.' });
  }
  if (!serviceId) {
    return res.status(400).json({ error: 'Missing serviceId.' });
  }

  const service = db
    .prepare(`select id, duration_min from services where id = ? and active = 1`)
    .get(serviceId);
  if (!service) return res.status(404).json({ error: 'Unknown service.' });

  const dayStart = DateTime.fromISO(date, { zone: TIMEZONE }).set({
    hour: OPEN_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
  const dayEnd = DateTime.fromISO(date, { zone: TIMEZONE }).set({
    hour: CLOSE_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0,
  });

  const rangeStartTs = dayStart.toMillis();
  const rangeEndTs = dayEnd.toMillis();

  const bookings = db
    .prepare(
      `select start_ts, end_ts
       from bookings
       where status = 'confirmed'
         and start_ts < ?
         and end_ts > ?`
    )
    .all(rangeEndTs, rangeStartTs);

  const blocks = db
    .prepare(
      `select start_ts, end_ts
       from blocks
       where start_ts < ?
         and end_ts > ?`
    )
    .all(rangeEndTs, rangeStartTs);

  const durationMin = Number(service.duration_min);
  const durationMs = durationMin * 60 * 1000;
  const intervalMs = SLOT_INTERVAL_MIN * 60 * 1000;
  const slots = [];

  const nowTs = DateTime.now().setZone(TIMEZONE).toMillis();

  for (
    let slotStartTs = rangeStartTs;
    slotStartTs + durationMs <= rangeEndTs;
    slotStartTs += intervalMs
  ) {
    const slotEndTs = slotStartTs + durationMs;

    if (slotStartTs <= nowTs) continue; // no past slots

    const overlappingCount =
      countOverlaps(bookings, slotStartTs, slotEndTs) + countOverlaps(blocks, slotStartTs, slotEndTs);

    const available = overlappingCount < CAPACITY;
    if (available) {
      const slotStart = DateTime.fromMillis(slotStartTs, { zone: TIMEZONE });
      const slotEnd = DateTime.fromMillis(slotEndTs, { zone: TIMEZONE });

      slots.push({
        start: slotStart.toISO(),
        end: slotEnd.toISO(),
        label: slotStart.toFormat('HH:mm'),
      });
    }
  }

  res.json({
    date,
    timezone: TIMEZONE,
    serviceId,
    slotIntervalMin: SLOT_INTERVAL_MIN,
    durationMin,
    slots,
  });
});

app.post('/api/bookings', (req, res) => {
  console.log('[API] POST /api/bookings received');
  try {
    const body = req.body || {};
    console.log('[API] POST /api/bookings body:', JSON.stringify(body));
    const serviceId = String(body.serviceId || '');
    const startIso = String(body.start || '');
    const customerName = String(body.name || '').trim();
    const customerPhone = String(body.phone || '').trim();
    const customerEmail = String(body.email || '').trim() || null;

    if (!serviceId) return res.status(400).json({ error: 'Missing serviceId.' });
    if (!startIso) return res.status(400).json({ error: 'Missing start.' });
    if (!customerName) return res.status(400).json({ error: 'Missing name.' });
    if (!customerPhone) return res.status(400).json({ error: 'Missing phone.' });

    const service = db
      .prepare(`select id, duration_min from services where id = ? and active = 1`)
      .get(serviceId);
    if (!service) return res.status(404).json({ error: 'Unknown service.' });

    let start;
    try {
      start = DateTime.fromISO(startIso, { zone: TIMEZONE });
    } catch (parseErr) {
      console.error('[API] Start time parse error:', startIso, parseErr);
      return res.status(400).json({ error: 'Invalid start time format. Use YYYY-MM-DDTHH:mm:ss.' });
    }
    if (!start.isValid) return res.status(400).json({ error: 'Invalid start time.' });

    const end = start.plus({ minutes: Number(service.duration_min) });

    // Enforce business hours
    const startLocal = start.setZone(TIMEZONE);
    const endLocal = end.setZone(TIMEZONE);
    const open = startLocal.set({ hour: OPEN_HOUR, minute: 0, second: 0, millisecond: 0 });
    const close = startLocal.set({ hour: CLOSE_HOUR, minute: 0, second: 0, millisecond: 0 });
    if (!(startLocal >= open && endLocal <= close)) {
      return res.status(400).json({ error: 'Outside business hours.' });
    }
    if (startLocal < DateTime.now().setZone(TIMEZONE)) {
      return res.status(400).json({ error: 'Cannot book a past time.' });
    }

    const startTs = start.toUTC().toMillis();
    const endTs = end.toUTC().toMillis();

    const conflictsRow = db
      .prepare(
        `select count(*) as c
         from bookings
         where status = 'confirmed'
           and start_ts < ?
           and end_ts > ?`
      )
      .get(endTs, startTs);
    const conflicts = Number(conflictsRow?.c ?? 0);

    const blockRow = db
      .prepare(
        `select count(*) as c
         from blocks
         where start_ts < ?
           and end_ts > ?`
      )
      .get(endTs, startTs);
    const blockConflicts = Number(blockRow?.c ?? 0);

    if (conflicts + blockConflicts >= CAPACITY) {
      return res.status(409).json({ error: 'That slot is no longer available.' });
    }

    const id = crypto.randomUUID();
    const createdAt = Date.now();

    try {
      db.prepare(
        `insert into bookings
          (id, service_id, start_ts, end_ts, customer_name, customer_phone, customer_email, status, created_at)
         values
          (?,  ?,          ?,        ?,      ?,             ?,              ?,              'confirmed', ?)`
      ).run(id, serviceId, startTs, endTs, customerName, customerPhone, customerEmail, createdAt);
    } catch (dbErr) {
      console.error('[API] Database write failed:', dbErr.code || dbErr.message, dbErr);
      return res.status(503).json({
        error: 'Booking storage is temporarily unavailable. Please try again later or contact us.',
      });
    }

    sendBookingNotification({
      name: customerName,
      email: customerEmail,
      start: start.toISO(),
    }).catch((err) => console.error('[Email]', err));

    res.status(201).json({
      id,
      serviceId,
      start: start.toISO(),
      end: end.toISO(),
      timezone: TIMEZONE,
      name: customerName,
      phone: customerPhone,
      email: customerEmail,
    });
  } catch (err) {
    const msg = (err && (err.message || String(err))) || 'Server error. Try again.';
    console.error('[API] POST /api/bookings error:', err?.message || err);
    if (err && err.stack) console.error(err.stack);
    try {
      res.status(500).setHeader('Content-Type', 'application/json').end(JSON.stringify({ error: msg }));
    } catch (e) {
      console.error('[API] Failed to send 500 response:', e);
    }
  }
});

// List all bookings (for admin dashboard) — protected when ADMIN_KEY is set
app.get('/api/bookings', requireAdmin, (req, res) => {
  try {
    const rows = db
      .prepare(
        `select b.id, b.service_id, b.start_ts, b.end_ts, b.customer_name, b.customer_phone, b.customer_email, b.status
         from bookings b
         order by b.start_ts desc
         limit 500`
      )
      .all();

    const items = rows.map((r) => ({
      ...r,
      start: DateTime.fromMillis(r.start_ts, { zone: 'utc' }).setZone(TIMEZONE).toISO(),
      end: DateTime.fromMillis(r.end_ts, { zone: 'utc' }).setZone(TIMEZONE).toISO(),
    }));

    res.json(items);
  } catch (err) {
    console.error('[API] GET /api/bookings error:', err);
    res.status(500).json({ error: err?.message || 'Server error.' });
  }
});

app.put('/api/bookings/:id', requireAdmin, (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Missing booking id.' });

    const body = req.body || {};
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const email = (String(body.email || '').trim() || null);
    const serviceId = String(body.service || body.serviceId || '');
    const dateStr = String(body.date || '');
    const timeStr = String(body.time || '');

    if (!name) return res.status(400).json({ error: 'Missing name.' });
    if (!phone) return res.status(400).json({ error: 'Missing phone.' });
    if (!serviceId) return res.status(400).json({ error: 'Missing service.' });
    if (!dateStr || !timeStr) return res.status(400).json({ error: 'Missing date or time.' });

    const existing = db.prepare('select id, service_id, start_ts, end_ts from bookings where id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Booking not found.' });

    const service = db.prepare('select id, duration_min from services where id = ? and active = 1').get(serviceId);
    if (!service) return res.status(404).json({ error: 'Unknown service.' });

    const startIso = `${dateStr}T${timeStr}:00`;
    let start;
    try {
      start = DateTime.fromISO(startIso, { zone: TIMEZONE });
    } catch (parseErr) {
      return res.status(400).json({ error: 'Invalid date or time format.' });
    }
    if (!start.isValid) return res.status(400).json({ error: 'Invalid date or time.' });

    const end = start.plus({ minutes: Number(service.duration_min) });
    const startTs = start.toUTC().toMillis();
    const endTs = end.toUTC().toMillis();

    const startLocal = start.setZone(TIMEZONE);
    const endLocal = end.setZone(TIMEZONE);
    const open = startLocal.set({ hour: OPEN_HOUR, minute: 0, second: 0, millisecond: 0 });
    const close = startLocal.set({ hour: CLOSE_HOUR, minute: 0, second: 0, millisecond: 0 });
    if (!(startLocal >= open && endLocal <= close)) {
      return res.status(400).json({ error: 'Outside business hours.' });
    }

    const conflictRow = db
      .prepare(
        `select count(*) as c from bookings where status = 'confirmed' and id != ? and start_ts < ? and end_ts > ?`
      )
      .get(id, endTs, startTs);
    if (Number(conflictRow?.c ?? 0) > 0) {
      return res.status(409).json({ error: 'That slot is no longer available.' });
    }

    db.prepare(
      `update bookings set service_id = ?, start_ts = ?, end_ts = ?, customer_name = ?, customer_phone = ?, customer_email = ? where id = ?`
    ).run(serviceId, startTs, endTs, name, phone, email, id);

    res.status(200).json({
      id,
      serviceId,
      start: start.toISO(),
      end: end.toISO(),
      name,
      phone,
      email,
    });
  } catch (err) {
    console.error('[API] PUT /api/bookings/:id error:', err);
    res.status(500).json({ error: err?.message || 'Server error.' });
  }
});

app.delete('/api/bookings/:id', requireAdmin, (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Missing booking id.' });
    const result = db.prepare('delete from bookings where id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Booking not found.' });
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[API] DELETE /api/bookings/:id error:', err);
    res.status(500).json({ error: err?.message || 'Server error.' });
  }
});

// Basic admin listing (optional) — protected by ADMIN_KEY env var if set.
app.get('/api/admin/bookings', (req, res) => {
  const adminKey = process.env.ADMIN_KEY;
  if (adminKey) {
    const provided = String(req.header('x-admin-key') || '');
    if (provided !== adminKey) return res.status(401).json({ error: 'Unauthorized' });
  }

  const date = String(req.query.date || '');
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid date. Expected YYYY-MM-DD.' });
  }

  let startTs = null;
  let endTs = null;
  if (date) {
    const dayStart = DateTime.fromISO(date, { zone: TIMEZONE }).startOf('day');
    const dayEnd = dayStart.plus({ days: 1 });
    startTs = dayStart.toUTC().toMillis();
    endTs = dayEnd.toUTC().toMillis();
  }

  const rows = date
    ? db
        .prepare(
          `select b.id, b.service_id, b.start_ts, b.end_ts, b.customer_name, b.customer_phone, b.customer_email, b.status
           from bookings b
           where b.start_ts >= ? and b.start_ts < ?
           order by b.start_ts asc`
        )
        .all(startTs, endTs)
    : db
        .prepare(
          `select b.id, b.service_id, b.start_ts, b.end_ts, b.customer_name, b.customer_phone, b.customer_email, b.status
           from bookings b
           order by b.start_ts desc
           limit 200`
        )
        .all();

  const items = rows.map((r) => ({
    ...r,
    start: DateTime.fromMillis(r.start_ts, { zone: 'utc' }).setZone(TIMEZONE).toISO(),
    end: DateTime.fromMillis(r.end_ts, { zone: 'utc' }).setZone(TIMEZONE).toISO(),
  }));

  res.json({ items });
});

function countOverlaps(ranges, startTs, endTs) {
  let c = 0;
  for (const r of ranges) {
    if (r.start_ts < endTs && r.end_ts > startTs) c++;
  }
  return c;
}

// Prevent uncaught route errors (e.g. body parse failure) — log full error and return JSON so frontend shows real reason
app.use((err, _req, res, _next) => {
  const msg = err && (err.message || err.type || String(err));
  console.error('[Express] Unhandled error:', msg);
  if (err && err.stack) console.error(err.stack);
  const isBodyParse = (msg || '').toLowerCase().includes('json') || (err && err.type === 'entity.parse.failed');
  res.status(500).setHeader('Content-Type', 'application/json').json({
    error: isBodyParse ? `Invalid request body: ${msg}` : (msg || 'Server error. Try again.'),
  });
});

// Use PORT from env (Railway sets it). Default 3336 locally (3335 often already in use from a previous run).
const PORT = Number(process.env.PORT) || 3336;
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log("Booking API listening on 0.0.0.0:" + PORT + " (env PORT=" + process.env.PORT + ")");
  console.log("  → In browser open: http://localhost:" + PORT + "/api/health");
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error("Port " + PORT + " is already in use. Stop the other app using it or set PORT=3337.");
  } else {
    console.error("Server error:", err.message);
  }
  process.exit(1);
});

