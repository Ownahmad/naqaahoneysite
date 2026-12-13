// Shared helpers for the API: JSON replies, input cleaning, hashing, signing and rate limits.
export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  GOOGLE_CLIENT_ID?: string;
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
export const fail = (status: number, message: string) => json({ ok: false, error: message }, status);

export const CITIES = ['عمّان', 'الزرقاء الجديدة', 'الزرقاء', 'إربد', 'السلط', 'المفرق', 'جرش', 'عجلون', 'مأدبا', 'الكرك', 'الطفيلة', 'معان', 'العقبة'];
export const STATUSES = ['new', 'preparing', 'out', 'done', 'cancelled'] as const;
export const PICKUP_SLOTS = ['الصبح (٩–١٢)', 'الظهر (١٢–٣)', 'العصر (٣–٦)', 'المسا (٦–١٠)'];

/** Plain text: no control or bidi-override characters, tidy spaces, length cap. */
export function clean(v: unknown, max: number): string {
  return String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

/** Jordanian mobile number; accepts Arabic digits, +962 and 00962, returns 07XXXXXXXX. */
export function jordanPhone(v: unknown): string | null {
  let d = String(v ?? '')
    .replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/\D/g, '');
  if (d.startsWith('00962')) d = '0' + d.slice(5);
  else if (d.startsWith('962')) d = '0' + d.slice(3);
  else if (d.length === 9 && d.startsWith('7')) d = '0' + d;
  return /^07[789]\d{7}$/.test(d) ? d : null;
}

/** Today's date in Jordan (UTC+3). */
export const jordanToday = (now = Date.now()) => new Date(now + 3 * 3600 * 1000).toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

const enc = new TextEncoder();
export const b64u = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s: string) => {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
};
export const sha256 = async (t: string) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(t)));
export async function hmac(key: string, t: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(t)));
}
/** Constant-time compare, so timing does not leak a secret. */
export function same(a: string, b: string) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
export function randomCode(len = 10) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, b => abc[b % abc.length]).join('');
}

/** JSON object body only, with a size cap checked before reading. */
export async function readJson(request: Request, limit = 20000): Promise<Record<string, any> | null> {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return null;
  if (Number(request.headers.get('content-length') || 0) > limit) return null;
  const t = await request.text();
  if (t.length > limit) return null;
  try {
    const v = JSON.parse(t);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}

/**
 * Writes a security event to the Cloudflare logs (Workers > Logs): failed or blocked sign-ins, rate limits,
 * cross-site requests. Only a short hash of the address and the country go in, never passwords or phone numbers.
 */
export async function suspicious(request: Request, event: string, extra: Record<string, unknown> = {}) {
  const ip = (await sha256('naqaa-log:' + ipOf(request))).slice(0, 12);
  const country = (request as Request & { cf?: { country?: string } }).cf?.country ?? '?';
  console.warn(JSON.stringify({ security: event, path: new URL(request.url).pathname, ip, country, ...extra }));
}

/** Counts an attempt; false once `max` is reached inside the window. */
export async function hit(db: D1Database, k: string, max: number, windowMs: number) {
  const now = Date.now();
  // Now and then, clear out windows that ended, so the table stays small.
  if (Math.random() < 0.02) await db.prepare('DELETE FROM attempts WHERE reset_at < ?').bind(now).run();
  // One statement counts and reads back together, so many requests sent at the same moment
  // can't all slip in before the count goes up. Once the limit is reached the count stops growing.
  const row = await db.prepare(
    `INSERT INTO attempts (k, n, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT(k) DO UPDATE SET
       n = CASE WHEN attempts.reset_at <= ?3 THEN 1 WHEN attempts.n > ?4 THEN attempts.n ELSE attempts.n + 1 END,
       reset_at = CASE WHEN attempts.reset_at <= ?3 THEN ?2 ELSE attempts.reset_at END
     RETURNING n`,
  ).bind(k, now + windowMs, now, max).first<{ n: number }>();
  return !!row && row.n <= max;
}
export const isBlocked = async (db: D1Database, k: string, max: number) => {
  const row = await db.prepare('SELECT n, reset_at FROM attempts WHERE k = ?').bind(k).first<{ n: number; reset_at: number }>();
  return !!row && row.reset_at > Date.now() && row.n >= max;
};
export const clearHits = (db: D1Database, k: string) => db.prepare('DELETE FROM attempts WHERE k = ?').bind(k).run();
/** The caller's network. IPv6 is cut to its /64, since one home or phone line gets a whole /64 and could rotate through it. */
export const ipOf = (request: Request) => {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const a = head ? head.split(':') : [], b = ip.includes('::') && tail ? tail.split(':') : [];
  const full = [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map(p => p.replace(/^0+(?=.)/, '')).join(':') + '::/64';
};

export async function setting(db: D1Database, key: string, fallback: string | null = null) {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>();
  return row ? row.value : fallback;
}
