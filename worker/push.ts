// Phone notifications (Web Push) for the dashboard, with no outside service:
// - VAPID keys are generated on first use and stored in the database (settings.vapid).
// - Each message is encrypted per RFC 8291 (aes128gcm), so only the subscribed browser can read it.
import { type Env, b64u, unb64u, setting } from './util';

const enc = new TextEncoder();
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

type Vapid = { publicKey: string; privateJwk: JsonWebKey };
export async function vapidKeys(db: D1Database): Promise<Vapid> {
  const saved = await setting(db, 'vapid');
  if (saved) return JSON.parse(saved);
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const v = {
    publicKey: b64u((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer),
    privateJwk: (await crypto.subtle.exportKey('jwk', kp.privateKey)) as JsonWebKey,
  };
  // INSERT OR IGNORE: if two requests race on first use, one wins and both read it back.
  await db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('vapid', ?)").bind(JSON.stringify(v)).run();
  return JSON.parse((await setting(db, 'vapid'))!);
}

async function vapidAuth(v: Vapid, endpoint: string, subject: string) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.publicKey}`;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

type Sub = { endpoint: string; p256dh: string; auth: string };
async function encryptPayload(sub: Sub, t: string) {
  const uaPublic = unb64u(sub.p256dh), authSecret = unb64u(sub.auth);
  const as = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', as.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as SubtleCryptoDeriveKeyAlgorithm, as.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(t), new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublic.length]), asPublic, ct);
}

/** Only the known push services (Google, Mozilla, Apple, Microsoft). */
export function pushHostOk(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname);
  } catch { return false; }
}

async function sendOne(v: Vapid, sub: Sub, payload: unknown, origin: string) {
  const subject = origin.startsWith('https://') ? origin : 'https://honeynaqaa.com';
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { authorization: await vapidAuth(v, sub.endpoint, subject), ttl: '86400', urgency: 'high', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' },
    body: await encryptPayload(sub, JSON.stringify(payload)),
  });
  return r.status;
}

/** Sends to every subscribed device (or one); drops subscriptions the service says are gone. */
export async function pushAll(env: Env, payload: { title: string; body: string; tag: string; url: string }, origin: string, only?: string | null) {
  const rows = (only
    ? await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE endpoint = ?').bind(only).all<Sub>()
    : await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs').all<Sub>()).results;
  if (!rows.length) return { sent: 0, total: 0 };
  const v = await vapidKeys(env.DB);
  let sent = 0;
  await Promise.all(rows.map(async s => {
    try {
      const st = await sendOne(v, s, payload, origin);
      if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run();
      else if (st >= 200 && st < 300) sent++;
    } catch { /* one bad device must not stop the others */ }
  }));
  return { sent, total: rows.length };
}
