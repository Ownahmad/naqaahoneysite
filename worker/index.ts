// Naqaa Honey Worker: serves the built site from ./dist and answers /api/* (orders, customer accounts, dashboard).
// Every /api request goes through one guard first: same-site check for writes (CSRF), body size cap,
// a generic message for unexpected errors (details go to the Cloudflare logs only) and security headers.
import { orderLine, deliveryFee, BUNDLE_KEY } from '../src/products';
import {
  type Env, json, fail, clean, jordanPhone, jordanToday, addDays, CITIES, STATUSES, PICKUP_SLOTS,
  readJson, sha256, randomCode, setting, hit, isBlocked, clearHits, ipOf, same, suspicious,
} from './util';
import {
  isAdmin, adminCookie, clearAdminCookie, hashPassword, checkPassword, needsRehash, burnTime,
  startSession, endSession, clearUserCookie, currentCustomer, publicCustomer, verifyGoogle, type Customer,
} from './auth';
import { vapidKeys, pushAll, pushHostOk } from './push';

const MAX_BODY = 64 * 1024;
const SAFE = ['GET', 'HEAD'];
const PHONE_HELP = 'رقم التلفون لازم يكون رقم موبايل أردني، مثل 0791234567.';
type Ctx = { request: Request; env: Env; ctx: ExecutionContext; url: URL; params: string[] };
type Handler = (c: Ctx) => Promise<Response> | Response;

/* ---------------- Public: config, orders, tracking ---------------- */

async function config({ env }: Ctx) {
  return json({
    ok: true,
    accepting: (await setting(env.DB, 'accepting', '1')) === '1',
    googleClientId: env.GOOGLE_CLIENT_ID || '',
    cities: CITIES,
    pickupSlots: PICKUP_SLOTS,
  });
}

type Line = { id: string; key: string; name: string; size: string; qty: number; price: number };

async function saveAddress(env: Env, customerId: number, a: { label: string; city: string; address: string }) {
  const dup = await env.DB.prepare('SELECT id FROM addresses WHERE customer_id = ? AND city = ? AND address = ?').bind(customerId, a.city, a.address).first();
  if (dup) return;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM addresses WHERE customer_id = ?').bind(customerId).first<{ n: number }>();
  if ((n?.n ?? 0) >= 5) return;
  await env.DB.prepare('INSERT INTO addresses (customer_id, label, city, address, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(customerId, a.label || null, a.city, a.address, Date.now()).run();
}

async function createOrder({ request, env, ctx, url }: Ctx) {
  const b = await readJson(request);
  if (!b) return fail(400, 'الطلب ما وصل مضبوط، جرّب مرة ثانية.');
  if (b.website) { await suspicious(request, 'order-bot-trap'); return json({ ok: true, number: 0, code: '' }, 201); } // bot trap: the field is hidden from people
  if ((await setting(env.DB, 'accepting', '1')) !== '1') return fail(503, 'الطلب أونلاين موقّف هلّق. تواصل معنا على واتساب.');

  const mode = b.mode === 'pickup' || b.mode === 'delivery' ? b.mode : null;
  if (!mode) return fail(400, 'اختار توصيل أو استلام من المحل.');
  const name = clean(b.name, 60);
  if (name.length < 2) return fail(400, 'اكتب اسمك.');
  const phone = jordanPhone(b.phone);
  if (!phone) return fail(400, PHONE_HELP);

  let city: string | null = null, address: string | null = null, location: string | null = null, pickupDay: string | null = null, pickupTime: string | null = null;
  if (mode === 'delivery') {
    // Only the name and phone are required; the shop calls about anything left out.
    city = CITIES.includes(b.city) ? b.city : null;
    address = clean(b.address, 300) || null;
    const loc = clean(b.location, 120);
    if (/^https:\/\/maps\.google\.com\/\?q=-?\d{1,3}\.\d+,-?\d{1,3}\.\d+$/.test(loc)) location = loc;
  } else {
    const today = jordanToday();
    pickupDay = b.pickupDay ? String(b.pickupDay) : null;
    if (pickupDay && (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDay) || pickupDay < today || pickupDay > addDays(today, 30))) return fail(400, 'اختار يوم الاستلام، من اليوم لشهر لقدّام.');
    if (b.pickupTime) {
      pickupTime = PICKUP_SLOTS.includes(b.pickupTime) ? b.pickupTime : null;
      if (!pickupTime) return fail(400, 'وقت الاستلام مش مضبوط.');
    }
  }
  const note = clean(b.note, 300) || null;

  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 60) return fail(400, 'السلة فاضية.');
  const seen = new Set<string>(), items: Line[] = [];
  for (const it of b.items) {
    const id = String(it?.id ?? ''), key = String(it?.key ?? ''), qty = Math.floor(Number(it?.qty));
    // Name, size and price come from our catalog, never from the browser.
    const line = orderLine(id, key);
    if (!line || seen.has(id + '|' + key)) return fail(400, 'في منتج بالسلة مش موجود بالمحل. حدّث الصفحة وجرّب.');
    if (!(qty >= 1 && qty <= 99)) return fail(400, 'الكمية من كل منتج لازم تكون بين ١ و٩٩. للكميات الكبيرة احكينا على واتساب.');
    seen.add(id + '|' + key);
    items.push({ id, key, name: line.name.ar, size: key === BUNDLE_KEY ? 'بكج' : line.size.ar, qty, price: line.unitPrice });
  }
  // The total includes delivery; what is above the items' sum is the delivery fee (that is how the pages show it).
  const goods = items.reduce((s, i) => s + i.price * i.qty, 0);
  const fee = mode === 'delivery' ? deliveryFee(city, items.map(i => i.id), goods) : 0;
  const total = Math.round((goods + fee) * 100) / 100;

  // Limits per number and per network, so nobody can flood the dashboard.
  const now = Date.now(), since = now - 10 * 60000;
  const ipHash = await sha256('naqaa-ip:' + ipOf(request) + ':' + jordanToday(now));
  const recent = await env.DB.prepare(
    'SELECT (SELECT COUNT(*) FROM orders WHERE phone = ?1 AND created_at > ?3) AS byPhone, (SELECT COUNT(*) FROM orders WHERE ip_hash = ?2 AND created_at > ?3) AS byIp',
  ).bind(phone, ipHash, since).first<{ byPhone: number; byIp: number }>();
  // The counts above can't stop many orders sent at the same moment, so the network also takes a
  // counted slot first (one atomic step), and the phone number can't be used to get around it.
  if (!(await hit(env.DB, 'ord:' + ipHash, 20, 10 * 60000))) {
    await suspicious(request, 'order-rate-limit-burst');
    return fail(429, 'وصلنا كذا طلب منك هلّق. استنى شوي وجرّب.');
  }
  if (recent && (recent.byPhone >= 3 || recent.byIp >= 20)) await suspicious(request, 'order-rate-limit', recent);
  if (recent && (recent.byPhone >= 3 || recent.byIp >= 20)) return fail(429, 'وصلنا كذا طلب منك هلّق. استنى شوي وجرّب.');

  // Signed-in customer: link the order, fill a missing name/phone (Google accounts), save the address if asked.
  const me = await currentCustomer(request, env);
  if (me) {
    const fixName = me.name ? null : name;
    let fixPhone: string | null = null;
    if (!me.phone && !(await env.DB.prepare('SELECT id FROM customers WHERE phone = ?').bind(phone).first())) fixPhone = phone;
    if (fixName || fixPhone) {
      await env.DB.prepare('UPDATE customers SET name = COALESCE(?, name), phone = COALESCE(?, phone), updated_at = ? WHERE id = ?').bind(fixName, fixPhone, now, me.id).run();
    }
    if (mode === 'delivery' && b.saveAddress && city && address) await saveAddress(env, me.id, { label: clean(b.addressLabel, 30), city, address });
  }

  const code = randomCode();
  const res = await env.DB.prepare(
    "INSERT INTO orders (code, created_at, updated_at, status, mode, name, phone, city, address, location, pickup_day, pickup_time, note, items, total, ip_hash, customer_id) VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(code, now, now, mode, name, phone, city, address, location, pickupDay, pickupTime, note, JSON.stringify(items), total, ipHash, me?.id ?? null).run();
  const number = Number(res.meta.last_row_id) + 1000;

  const count = items.reduce((n, i) => n + i.qty, 0);
  ctx.waitUntil(pushAll(env, {
    title: `طلب جديد #${number}`,
    body: `${name}، ${[mode === 'delivery' ? 'توصيل' : 'استلام', ...(mode === 'delivery' ? [city] : [pickupDay, pickupTime])].filter(Boolean).join('، ')}، ${count} قطعة، ${total} د.أ`,
    tag: 'order-' + number,
    url: '/admin',
  }, url.origin).catch(() => undefined));
  return json({ ok: true, number, code, total }, 201);
}

async function trackOrder({ env, params }: Ctx) {
  const code = params[0];
  if (!/^[a-z0-9]{6,16}$/.test(code)) return fail(404, 'ما لقينا الطلب.');
  const o = await env.DB.prepare('SELECT id, status, mode, created_at, updated_at, pickup_day, pickup_time, city, items, total FROM orders WHERE code = ?')
    .bind(code).first<Record<string, any>>();
  if (!o) return fail(404, 'ما لقينا الطلب.');
  // No name, phone or address here: anyone holding the link can open it.
  return json({
    ok: true, number: o.id + 1000, status: o.status, mode: o.mode, createdAt: o.created_at, updatedAt: o.updated_at,
    pickupDay: o.pickup_day, pickupTime: o.pickup_time, city: o.city, total: o.total,
    items: (JSON.parse(o.items) as Line[]).map(({ id, key, name, size, qty, price }) => ({ id, key, name, size, qty, price })),
  });
}

/* ---------------- Customer accounts ---------------- */

const addressesOf = async (env: Env, id: number) =>
  (await env.DB.prepare('SELECT id, label, city, address FROM addresses WHERE customer_id = ? ORDER BY id DESC').bind(id).all()).results;

async function me({ request, env }: Ctx) {
  const c = await currentCustomer(request, env);
  if (!c) return json({ ok: true, customer: null });
  return json({ ok: true, customer: publicCustomer(c), addresses: await addressesOf(env, c.id) });
}

async function updateMe({ request, env }: Ctx) {
  const c = await currentCustomer(request, env);
  if (!c) return fail(401, 'سجّل دخول أول.');
  const b = await readJson(request, 2000);
  const name = clean(b?.name, 60), phone = jordanPhone(b?.phone);
  if (name.length < 2) return fail(400, 'اكتب اسمك.');
  if (!phone) return fail(400, PHONE_HELP);
  // Changing the number is limited, so nobody can use the "number taken" answer to check who shops here.
  if (phone !== c.phone && !(await hit(env.DB, 'phonechg:' + c.id, 5, 3600000))) {
    await suspicious(request, 'phone-change-rate-limit');
    return fail(429, 'غيّرت الرقم كذا مرة. جرّب بعد ساعة.');
  }
  if (phone !== c.phone && (await env.DB.prepare('SELECT id FROM customers WHERE phone = ? AND id != ?').bind(phone, c.id).first())) return fail(409, 'هالرقم مستخدم بحساب ثاني.');
  await env.DB.prepare('UPDATE customers SET name = ?, phone = ?, updated_at = ? WHERE id = ?').bind(name, phone, Date.now(), c.id).run();
  return json({ ok: true, customer: publicCustomer({ ...c, name, phone }) });
}

async function register({ request, env }: Ctx) {
  const b = await readJson(request, 2000);
  if (!b) return fail(400, 'الطلب ما وصل مضبوط.');
  if (!(await hit(env.DB, 'reg:' + (await sha256('nq-reg:' + ipOf(request))), 6, 3600000))) return (await suspicious(request, 'register-rate-limit'), fail(429, 'حسابات كثير من هالجهاز. جرّب بعد ساعة.'));
  const name = clean(b.name, 60), phone = jordanPhone(b.phone), pw = String(b.password || '');
  if (name.length < 2) return fail(400, 'اكتب اسمك.');
  if (!phone) return fail(400, PHONE_HELP);
  if (pw.length < 6 || pw.length > 100) return fail(400, 'كلمة السر لازم تكون ٦ حروف أو أرقام على الأقل.');
  if (await env.DB.prepare('SELECT id FROM customers WHERE phone = ?').bind(phone).first()) return fail(409, 'هالرقم إله حساب. سجّل دخول بدل ما تعمل حساب جديد.');
  const now = Date.now();
  const r = await env.DB.prepare('INSERT INTO customers (phone, name, pass_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(phone, name, await hashPassword(pw), now, now).run();
  return json({ ok: true, customer: publicCustomer({ name, phone, pass_hash: 'x' }), addresses: [] }, 201, { 'set-cookie': await startSession(env, Number(r.meta.last_row_id)) });
}

async function login({ request, env }: Ctx) {
  const b = await readJson(request, 2000);
  const phone = jordanPhone(b?.phone), pw = String(b?.password || '').slice(0, 100);
  if (!phone || !pw) return fail(400, 'اكتب رقمك وكلمة السر.');
  // The network's limit is checked first (30 tries in 15 minutes), so a blocked network stops here.
  // Then 8 wrong tries on one number from one network lock that pair for 15 minutes; this way a stranger
  // can't lock the real owner out by typing their number. 40 tries on a number from everywhere lock it
  // for an hour, to stop guessing spread across many networks.
  const net = ipOf(request);
  if (!(await hit(env.DB, 'custip:' + (await sha256('nq-login-ip:' + net)), 30, 15 * 60000)))
    return (await suspicious(request, 'login-locked'), fail(429, 'محاولات كثير. استنى ربع ساعة وجرّب.'));
  const k = 'cust:' + (await sha256('nq-login:' + phone + '|' + net)), kAll = 'custall:' + (await sha256('nq-login:' + phone));
  if (!(await hit(env.DB, k, 8, 15 * 60000)) || !(await hit(env.DB, kAll, 40, 60 * 60000)))
    return (await suspicious(request, 'login-locked'), fail(429, 'محاولات كثير. استنى ربع ساعة وجرّب.'));
  const c = await env.DB.prepare('SELECT * FROM customers WHERE phone = ?').bind(phone).first<Customer>();
  if (!c || !c.pass_hash) { await burnTime(pw); return fail(401, 'الرقم أو كلمة السر غلط.'); }
  if (!(await checkPassword(pw, c.pass_hash))) { await suspicious(request, 'login-wrong-password'); return fail(401, 'الرقم أو كلمة السر غلط.'); }
  await clearHits(env.DB, k);
  await clearHits(env.DB, kAll);
  if (needsRehash(c.pass_hash)) await env.DB.prepare('UPDATE customers SET pass_hash = ? WHERE id = ?').bind(await hashPassword(pw), c.id).run();
  return json({ ok: true, customer: publicCustomer(c), addresses: await addressesOf(env, c.id) }, 200, { 'set-cookie': await startSession(env, c.id) });
}

async function google({ request, env }: Ctx) {
  if (!env.GOOGLE_CLIENT_ID) return fail(503, 'الدخول بجوجل مش مفعّل.');
  const b = await readJson(request, 6000);
  const g = await verifyGoogle(b?.credential, env.GOOGLE_CLIENT_ID);
  if (!g) { await suspicious(request, 'google-token-rejected'); return fail(401, 'ما قدرنا نتأكد من حساب جوجل. جرّب مرة ثانية.'); }
  const now = Date.now(), email = g.email_verified ? clean(g.email, 120) : null;
  let c = await env.DB.prepare('SELECT * FROM customers WHERE google_sub = ?').bind(g.sub).first<Customer>();
  if (!c) {
    const r = await env.DB.prepare('INSERT INTO customers (name, google_sub, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(clean(g.name, 60) || null, g.sub, email, now, now).run();
    c = await env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(r.meta.last_row_id).first<Customer>();
  }
  return json({ ok: true, customer: publicCustomer(c!), addresses: await addressesOf(env, c!.id) }, 200, { 'set-cookie': await startSession(env, c!.id) });
}

async function logout({ request, env }: Ctx) {
  await endSession(request, env);
  return json({ ok: true }, 200, { 'set-cookie': clearUserCookie() });
}

async function myOrders({ request, env }: Ctx) {
  const c = await currentCustomer(request, env);
  if (!c) return fail(401, 'سجّل دخول أول.');
  const rows = (await env.DB.prepare('SELECT id, code, created_at, status, mode, city, pickup_day, pickup_time, items, total FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 30')
    .bind(c.id).all<Record<string, any>>()).results;
  return json({
    ok: true,
    orders: rows.map(o => ({
      number: o.id + 1000, code: o.code, createdAt: o.created_at, status: o.status, mode: o.mode, city: o.city,
      pickupDay: o.pickup_day, pickupTime: o.pickup_time, total: o.total,
      items: (JSON.parse(o.items) as Line[]).map(({ id, key, name, size, qty, price }) => ({ id, key, name, size, qty, price })),
    })),
  });
}

async function deleteAddress({ request, env, params }: Ctx) {
  const c = await currentCustomer(request, env);
  if (!c) return fail(401, 'سجّل دخول أول.');
  await env.DB.prepare('DELETE FROM addresses WHERE id = ? AND customer_id = ?').bind(Number(params[0]), c.id).run();
  return json({ ok: true, addresses: await addressesOf(env, c.id) });
}

/* ---------------- Dashboard ---------------- */

async function adminLogin({ request, env }: Ctx) {
  if (!env.ADMIN_PASSWORD) return fail(503, 'كلمة سر اللوحة مش مضبوطة بإعدادات كلاودفلير (ADMIN_PASSWORD).');
  // 8 wrong tries from one network lock it for 15 minutes; 300 from everywhere lock the dashboard for an hour
  // (high enough that a few people can't lock the owner out on purpose, low enough to stop large-scale guessing).
  const k = 'admin:' + (await sha256('nq-admin:' + ipOf(request))), kAll = 'admin:all';
  // Each try takes its counted slot before the password is compared (one atomic step), so many tries
  // sent at the same moment can't get more guesses than the limit.
  if (!(await hit(env.DB, k, 8, 15 * 60000))) return (await suspicious(request, 'admin-login-locked'), fail(429, 'محاولات كثير. استنى ربع ساعة وجرّب.'));
  if (await isBlocked(env.DB, kAll, 300)) return (await suspicious(request, 'admin-login-locked-all'), fail(429, 'الدخول للوحة مسكّر ساعة بسبب محاولات كثير.'));
  const b = await readJson(request, 2000);
  if (b && typeof b.password === 'string' && b.password.length <= 200 && same(b.password, env.ADMIN_PASSWORD)) {
    await clearHits(env.DB, k);
    return json({ ok: true }, 200, { 'set-cookie': await adminCookie(env) });
  }
  await hit(env.DB, kAll, 1000, 60 * 60000);
  await suspicious(request, 'admin-login-wrong-password');
  return fail(401, 'كلمة السر غلط.');
}

const shapeOrder = (r: Record<string, any>) => ({
  id: r.id, number: r.id + 1000, code: r.code, createdAt: r.created_at, updatedAt: r.updated_at, status: r.status,
  mode: r.mode, name: r.name, phone: r.phone, city: r.city, address: r.address, location: r.location,
  pickupDay: r.pickup_day, pickupTime: r.pickup_time, note: r.note, items: JSON.parse(r.items), total: r.total, account: !!r.customer_id,
});

async function adminOrders({ env, url }: Ctx) {
  const status = url.searchParams.get('status') || 'active';
  let stmt;
  if ((STATUSES as readonly string[]).includes(status)) stmt = env.DB.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 200').bind(status);
  else if (status === 'all') stmt = env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200');
  else stmt = env.DB.prepare("SELECT * FROM orders WHERE status IN ('new', 'preparing', 'out') ORDER BY created_at DESC LIMIT 200");
  const today = Date.parse(jordanToday() + 'T00:00:00+03:00');
  const [rows, counts, sales] = await Promise.all([
    stmt.all<Record<string, any>>(),
    env.DB.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all<{ status: string; n: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS sum FROM orders WHERE created_at >= ? AND status != 'cancelled'").bind(today).first<{ n: number; sum: number }>(),
  ]);
  return json({
    ok: true,
    orders: rows.results.map(shapeOrder),
    counts: Object.fromEntries(counts.results.map(c => [c.status, c.n])),
    today: { orders: sales?.n ?? 0, total: Math.round((sales?.sum ?? 0) * 100) / 100 },
    accepting: (await setting(env.DB, 'accepting', '1')) === '1',
  });
}

async function adminSetStatus({ request, env, params }: Ctx) {
  const id = Number(params[0]);
  const b = await readJson(request, 500);
  if (!Number.isInteger(id) || id < 1) return fail(404, 'ما لقينا الطلب.');
  if (!b || !(STATUSES as readonly string[]).includes(b.status)) return fail(400, 'حالة مش معروفة.');
  const r = await env.DB.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').bind(b.status, Date.now(), id).run();
  if (!r.meta.changes) return fail(404, 'ما لقينا الطلب.');
  return json({ ok: true });
}

async function adminSettings({ request, env }: Ctx) {
  const b = await readJson(request, 500);
  if (typeof b?.accepting !== 'boolean') return fail(400, 'إعداد مش معروف.');
  await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('accepting', ?)").bind(b.accepting ? '1' : '0').run();
  return json({ ok: true, accepting: b.accepting });
}

async function pushSubscribe({ request, env }: Ctx) {
  const b = await readJson(request, 4000);
  const endpoint = String(b?.endpoint || ''), p256dh = String(b?.keys?.p256dh || ''), auth = String(b?.keys?.auth || '');
  const b64 = /^[A-Za-z0-9_-]+={0,2}$/;
  if (!pushHostOk(endpoint) || endpoint.length > 1000) return fail(400, 'خدمة الإشعارات بهالجهاز مش مدعومة.');
  if (!b64.test(p256dh) || p256dh.length < 80 || p256dh.length > 100 || !b64.test(auth) || auth.length < 16 || auth.length > 32) return fail(400, 'مفاتيح الإشعار مش مضبوطة.');
  await env.DB.prepare('INSERT INTO push_subs (endpoint, p256dh, auth, label, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label')
    .bind(endpoint, p256dh, auth, clean(b?.label, 60) || null, Date.now()).run();
  return json({ ok: true });
}
async function pushUnsubscribe({ request, env }: Ctx) {
  const b = await readJson(request, 2000);
  if (!b?.endpoint) return fail(400, 'ما في جهاز.');
  await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(String(b.endpoint)).run();
  return json({ ok: true });
}
async function pushTest({ request, env, url }: Ctx) {
  const b = await readJson(request, 2000);
  const r = await pushAll(env, { title: 'إشعارات عسل النقاء شغّالة ✅', body: 'هيك رح يوصلك كل طلب جديد، حتى لو اللوحة مسكّرة.', tag: 'naqaa-test', url: '/admin' }, url.origin, b?.endpoint || null);
  return json({ ok: r.sent > 0, ...r }, r.sent > 0 ? 200 : 502);
}

/* ---------------- Router ---------------- */

const routes: [string, RegExp, Handler, 'admin'?][] = [
  ['GET', /^\/api\/config$/, config],
  ['POST', /^\/api\/orders$/, createOrder],
  ['GET', /^\/api\/orders\/([a-z0-9]+)$/, trackOrder],
  ['GET', /^\/api\/account\/me$/, me],
  ['PUT', /^\/api\/account\/me$/, updateMe],
  ['POST', /^\/api\/account\/register$/, register],
  ['POST', /^\/api\/account\/login$/, login],
  ['POST', /^\/api\/account\/google$/, google],
  ['POST', /^\/api\/account\/logout$/, logout],
  ['GET', /^\/api\/account\/orders$/, myOrders],
  ['DELETE', /^\/api\/account\/addresses\/(\d+)$/, deleteAddress],
  ['POST', /^\/api\/admin\/login$/, adminLogin],
  ['POST', /^\/api\/admin\/logout$/, () => json({ ok: true }, 200, { 'set-cookie': clearAdminCookie() })],
  ['GET', /^\/api\/admin\/me$/, () => json({ ok: true }), 'admin'],
  ['GET', /^\/api\/admin\/orders$/, adminOrders, 'admin'],
  ['PATCH', /^\/api\/admin\/orders\/(\d+)$/, adminSetStatus, 'admin'],
  ['PUT', /^\/api\/admin\/settings$/, adminSettings, 'admin'],
  ['GET', /^\/api\/admin\/push\/key$/, async ({ env }) => json({ ok: true, publicKey: (await vapidKeys(env.DB)).publicKey }), 'admin'],
  ['POST', /^\/api\/admin\/push\/subscribe$/, pushSubscribe, 'admin'],
  ['DELETE', /^\/api\/admin\/push\/subscribe$/, pushUnsubscribe, 'admin'],
  ['POST', /^\/api\/admin\/push\/test$/, pushTest, 'admin'],
];

async function api(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const method = request.method;
  if (!SAFE.includes(method)) {
    // No CORS: the site talks to the API from its own domain only.
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return (await suspicious(request, 'cross-site-write', { origin }), fail(403, 'الطلب لازم يكون من موقع عسل النقاء نفسه.'));
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none') return (await suspicious(request, 'cross-site-write', { site }), fail(403, 'الطلب لازم يكون من موقع عسل النقاء نفسه.'));
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return fail(413, 'الطلب كبير كثير.');
  }
  const path = url.pathname.replace(/\/+$/, '');
  let pathFound = false;
  for (const [m, re, handler, guard] of routes) {
    const match = re.exec(path);
    if (!match) continue;
    pathFound = true;
    if (m !== method) continue;
    if (guard === 'admin' && !(await isAdmin(request, env))) {
      // /api/admin/me is how the dashboard asks "am I signed in?", so a 401 there is normal, not suspicious.
      if (path !== '/api/admin/me') await suspicious(request, 'admin-route-without-login');
      return fail(401, 'سجّل دخول أول.');
    }
    return handler({ request, env, ctx, url, params: match.slice(1) });
  }
  return fail(pathFound ? 405 : 404, 'هالطلب مش موجود.');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      // /admin and /order/<code> are drawn by the app, so they get its page with a normal 200.
      if (/^\/(admin\/?|order\/[a-z0-9]{6,16}\/?)$/.test(url.pathname)) return env.ASSETS.fetch(new Request(new URL('/', url), request));
      return env.ASSETS.fetch(request);
    }
    let res: Response;
    try {
      res = await api(request, env, ctx, url);
    } catch (e) {
      console.error('api error', url.pathname, (e as Error)?.stack || e);
      res = fail(500, 'صار خطأ بالسيرفر. جرّب كمان شوي.');
    }
    const out = new Response(res.body, res);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('x-frame-options', 'DENY');
    out.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
    out.headers.set('cross-origin-resource-policy', 'same-origin');
    out.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
    return out;
  },
} satisfies ExportedHandler<Env>;
