// Sign-in for both sides:
// - Dashboard: one password (ADMIN_PASSWORD secret in Cloudflare), then a signed 30-day cookie.
//   The signing key derives from the password, so changing it signs every device out.
// - Customers: phone + password (PBKDF2-SHA256, per-account salt) or Google. The session is a random token
//   in an HttpOnly cookie; the database only stores its hash.
import { type Env, b64u, unb64u, hmac, same, sha256 } from './util';

/* ---------------- Dashboard ---------------- */
export const ADMIN_COOKIE = 'nq_admin';
const ADMIN_DAYS = 30;
const adminKey = (env: Env) => 'naqaa-admin:' + env.ADMIN_PASSWORD;

export async function adminCookie(env: Env) {
  const exp = Date.now() + ADMIN_DAYS * 86400000;
  const token = exp + '.' + (await hmac(adminKey(env), String(exp)));
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${ADMIN_DAYS * 86400}`;
}
export const clearAdminCookie = () => `${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

const cookieValue = (request: Request, name: string) => {
  const c = (request.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith(name + '='));
  return c ? c.slice(name.length + 1) : null;
};

export async function isAdmin(request: Request, env: Env) {
  if (!env.ADMIN_PASSWORD) return false;
  const raw = cookieValue(request, ADMIN_COOKIE);
  if (!raw) return false;
  const [exp, sig] = raw.split('.');
  if (!exp || !sig || sig.length > 100 || !/^\d{13}$/.test(exp) || !(Number(exp) > Date.now())) return false;
  return same(sig, await hmac(adminKey(env), exp));
}

/* ---------------- Customers ---------------- */
export const USER_COOKIE = 'nq_user';
const USER_DAYS = 90;
// 15,000 rounds keeps sign-in inside the free plan's CPU budget; with the per-number attempt limit,
// online guessing is not practical. Old hashes upgrade on the next sign-in if this changes (needsRehash).
const ITER = 15000;
const enc = new TextEncoder();

async function pbkdf2(pw: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
export async function hashPassword(pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64u(salt)}$${await pbkdf2(pw, salt, ITER)}`;
}
export async function checkPassword(pw: string, stored: string | null) {
  const [alg, iter, salt, hash] = String(stored || '').split('$');
  if (alg !== 'pbkdf2' || !salt || !hash) return false;
  const n = Math.min(Number(iter) || 0, 200000);
  if (n < 1000) return false;
  return same(await pbkdf2(pw, unb64u(salt), n), hash);
}
export const needsRehash = (stored: string) => String(stored || '').split('$')[1] !== String(ITER);
// Same work when the number has no account, so timing does not reveal which numbers are registered.
const DUMMY = 'pbkdf2$' + ITER + '$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
export const burnTime = (pw: string) => checkPassword(pw, DUMMY);

const tokenHash = (t: string) => sha256('nq-user:' + t);

export async function startSession(env: Env, customerId: number) {
  const raw = b64u(crypto.getRandomValues(new Uint8Array(32))), now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await tokenHash(raw), customerId, now, now + USER_DAYS * 86400000).run();
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run();
  return `${USER_COOKIE}=${raw}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${USER_DAYS * 86400}`;
}
export const clearUserCookie = () => `${USER_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
export async function endSession(request: Request, env: Env) {
  const t = cookieValue(request, USER_COOKIE);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await tokenHash(t)).run();
}

export type Customer = { id: number; phone: string | null; name: string | null; pass_hash: string | null; google_sub: string | null; email: string | null };
export async function currentCustomer(request: Request, env: Env): Promise<Customer | null> {
  const t = cookieValue(request, USER_COOKIE);
  if (!t || t.length > 80) return null;
  return env.DB.prepare('SELECT c.* FROM sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await tokenHash(t), Date.now()).first<Customer>();
}
export const publicCustomer = (c: Partial<Customer>) => ({ name: c.name || '', phone: c.phone || '', email: c.email || '', hasPassword: !!c.pass_hash, google: !!c.google_sub });

/* ---------------- Google sign-in ---------------- */
type Jwk = { kid: string; kty: string; n: string; e: string };
let keys: Jwk[] | null = null, keysAt = 0;
async function googleKeys(force = false) {
  if (!force && keys && Date.now() - keysAt < 3600000) return keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  keys = ((await r.json()) as { keys?: Jwk[] }).keys || [];
  keysAt = Date.now();
  return keys;
}
const utf8 = (s: string) => new TextDecoder().decode(unb64u(s));

/** Verifies a Google ID token's signature, issuer, audience and expiry. */
export async function verifyGoogle(credential: unknown, clientId?: string) {
  try {
    const [h, p, s] = String(credential).split('.');
    if (!h || !p || !s || !clientId) return null;
    const head = JSON.parse(utf8(h)), body = JSON.parse(utf8(p));
    if (head.alg !== 'RS256') return null;
    let jwk = (await googleKeys()).find(k => k.kid === head.kid);
    if (!jwk) jwk = (await googleKeys(true)).find(k => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(s), enc.encode(h + '.' + p)))) return null;
    if (!['accounts.google.com', 'https://accounts.google.com'].includes(body.iss)) return null;
    if (body.aud !== clientId || !(body.exp * 1000 > Date.now()) || !body.sub) return null;
    return body as { sub: string; name?: string; email?: string; email_verified?: boolean };
  } catch { return null; }
}
