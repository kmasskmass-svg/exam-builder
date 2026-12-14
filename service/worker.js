/**
 * خدمة الروابط الثابتة لبنوك الأسئلة — مُعِدّ الاختبارات
 * تعمل على Cloudflare Workers مع قاعدة بيانات D1 مربوطة باسم DB.
 *
 *   GET    /                 فحص الخدمة
 *   GET    /b/:id            قراءة بنك (للطلاب)
 *   POST   /b                نشر بنك جديد  ← يعيد {id, key}
 *   PUT    /b/:id            تحديث بنك     (Authorization: Bearer key)
 *   DELETE /b/:id            حذف بنك       (Authorization: Bearer key)
 *
 * المفتاح لا يُحفظ في القاعدة، بل بصمته (SHA-256) فقط.
 */
const MAX_BYTES = 1500000;          // أقصى حجم للبنك الواحد (نحو 1.5 م.ب)
const ID_LEN = 8, KEY_LEN = 32;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
let ready = false;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400'
};
const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', ...extra } });

function randomString(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const b of bytes) s += ALPHA[b % ALPHA.length];
  return s;
}
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function ensureTable(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS banks (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)').run();
  ready = true;
}
async function readBody(req) {
  const len = +(req.headers.get('Content-Length') || 0);
  if (len > MAX_BYTES) return { error: 'too_large' };
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BYTES) return { error: 'too_large' };
  // تحقق خفيف دون تحليل كامل، توفيرًا لوقت المعالجة
  if (!text.startsWith('{') || !text.includes('"q":[')) return { error: 'invalid' };
  return { text };
}
async function authorized(db, id, req) {
  const auth = req.headers.get('Authorization') || '';
  const key = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!key) return { status: 401 };
  const row = await db.prepare('SELECT key_hash FROM banks WHERE id = ?').bind(id).first();
  if (!row) return { status: 404 };
  if (row.key_hash !== await sha256(key)) return { status: 403 };
  return { ok: true };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (!env.DB) return json({ error: 'no_database', message: 'اربط قاعدة D1 بالعامل باسم DB' }, 500);
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    try {
      await ensureTable(env.DB);
      if (parts.length === 0) return json({ ok: true, service: 'qgen-banks' });
      if (parts[0] !== 'b') return json({ error: 'not_found' }, 404);
      const id = parts[1] || '';
      if (id && !/^[A-Za-z0-9]{6,16}$/.test(id)) return json({ error: 'bad_id' }, 400);

      if (req.method === 'GET' && id) {
        const row = await env.DB.prepare('SELECT data, updated FROM banks WHERE id = ?').bind(id).first();
        if (!row) return json({ error: 'not_found' }, 404);
        return new Response(row.data, { headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=30', 'Last-Modified': new Date(row.updated).toUTCString() } });
      }
      if (req.method === 'POST' && !id) {
        const b = await readBody(req);
        if (b.error) return json({ error: b.error }, b.error === 'too_large' ? 413 : 400);
        let newId = randomString(ID_LEN);
        for (let i = 0; i < 4 && await env.DB.prepare('SELECT 1 FROM banks WHERE id = ?').bind(newId).first(); i++) newId = randomString(ID_LEN);
        const key = randomString(KEY_LEN), now = Date.now();
        await env.DB.prepare('INSERT INTO banks (id, key_hash, data, created, updated) VALUES (?, ?, ?, ?, ?)').bind(newId, await sha256(key), b.text, now, now).run();
        return json({ id: newId, key, updated: now }, 201);
      }
      if (req.method === 'PUT' && id) {
        const a = await authorized(env.DB, id, req);
        if (!a.ok) return json({ error: a.status === 404 ? 'not_found' : 'forbidden' }, a.status);
        const b = await readBody(req);
        if (b.error) return json({ error: b.error }, b.error === 'too_large' ? 413 : 400);
        const now = Date.now();
        await env.DB.prepare('UPDATE banks SET data = ?, updated = ? WHERE id = ?').bind(b.text, now, id).run();
        return json({ id, updated: now });
      }
      if (req.method === 'DELETE' && id) {
        const a = await authorized(env.DB, id, req);
        if (!a.ok) return json({ error: a.status === 404 ? 'not_found' : 'forbidden' }, a.status);
        await env.DB.prepare('DELETE FROM banks WHERE id = ?').bind(id).run();
        return json({ id, deleted: true });
      }
      return json({ error: 'method_not_allowed' }, 405);
    } catch (e) {
      const msg = String(e && e.message || e);
      if (/limit/i.test(msg)) return json({ error: 'quota', message: msg }, 429);
      return json({ error: 'server', message: msg }, 500);
    }
  }
};
