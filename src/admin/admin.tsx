import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, LogOut, MapPin, MessageCircle, Phone, RefreshCw, Store, Truck, User } from 'lucide-react';
import { api, type OrderItem, type OrderStatus } from '@/api';
import { BouncySwitch, HoldToConfirm, shakeElement } from '../button-effects';
import './admin.css';

type AdminOrder = {
  id: number; number: number; code: string; createdAt: number; updatedAt: number; status: OrderStatus; mode: 'delivery' | 'pickup';
  name: string; phone: string; city: string | null; address: string | null; location: string | null;
  pickupDay: string | null; pickupTime: string | null; note: string | null; items: OrderItem[]; total: number; account: boolean;
};
type Listing = { orders: AdminOrder[]; counts: Partial<Record<OrderStatus, number>>; today: { orders: number; total: number }; accepting: boolean };
type Tab = 'active' | OrderStatus | 'all';

const TABS: { key: Tab; label: string }[] = [
  { key: 'active', label: 'الحالية' },
  { key: 'new', label: 'جديدة' },
  { key: 'preparing', label: 'قيد التجهيز' },
  { key: 'out', label: 'بالطريق / جاهزة' },
  { key: 'done', label: 'تمّت' },
  { key: 'cancelled', label: 'ملغية' },
  { key: 'all', label: 'الكل' },
];
const STATUS_AR: Record<OrderStatus, string> = { new: 'جديد', preparing: 'قيد التجهيز', out: 'بالطريق / جاهز', done: 'تم', cancelled: 'ملغي' };
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; delivery: string; pickup: string }>> = {
  new: { to: 'preparing', delivery: 'ابدأ التجهيز', pickup: 'ابدأ التجهيز' },
  preparing: { to: 'out', delivery: 'طلع للتوصيل', pickup: 'جاهز للاستلام' },
  out: { to: 'done', delivery: 'تم التسليم', pickup: 'تم الاستلام' },
};
const jd = (n: number) => `${Number(n.toFixed(2))} د.أ`;
const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'هلّق';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  return new Date(ms).toLocaleDateString('ar-JO', { day: 'numeric', month: 'short' });
};
const intlPhone = (p: string) => '962' + p.replace(/^0/, '');

function beep() {
  try {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = 880; gain.gain.setValueAtTime(0.25, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.6);
  } catch { /* sound is a bonus */ }
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => {
    document.title = 'لوحة عسل النقاء';
    // Makes the dashboard installable as its own app ("Add to Home Screen"), which iPhone needs for notifications.
    const tags: [string, Record<string, string>][] = [
      ['link', { rel: 'manifest', href: '/admin.webmanifest' }],
      ['link', { rel: 'apple-touch-icon', href: '/admin-apple-touch-icon.png' }],
      ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
      ['meta', { name: 'mobile-web-app-capable', content: 'yes' }],
      ['meta', { name: 'apple-mobile-web-app-title', content: 'لوحة النقاء' }],
      ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'default' }],
    ];
    for (const [tag, attrs] of tags) {
      const el = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      el.setAttribute('data-admin', '');
      document.head.appendChild(el);
    }
    api('/admin/me').then(res => setAuthed(res.ok));
    return () => document.head.querySelectorAll('[data-admin]').forEach(el => el.remove());
  }, []);
  if (authed === null) return <div className="nqa"><p className="nqa-center">جاري التحميل…</p></div>;
  return authed ? <Dashboard onLogout={() => setAuthed(false)} /> : <Login onDone={() => setAuthed(true)} />;
}

function Login({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError('');
    const res = await api('/admin/login', { body: { password: new FormData(event.currentTarget).get('password') } });
    setBusy(false);
    if (res.ok) onDone(); else { setError(res.error); shakeElement(formRef.current); }
  };
  return (
    <div className="nqa" dir="rtl">
      <form ref={formRef} className="nqa-login" onSubmit={submit}>
        <img src="/images/brand-logo.webp" alt="" width="72" height="72" />
        <h1>لوحة تحكم عسل النقاء</h1>
        <label><span>كلمة السر</span><input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
        {error && <p className="nqa-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'لحظة…' : 'دخول'}</button>
      </form>
    </div>
  );
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('active');
  const [data, setData] = useState<Listing | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const lastMax = useRef(0);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const push = usePush();

  const load = useCallback(async () => {
    const res = await api<Listing>('/admin/orders?status=' + tab);
    if (!res.ok) {
      if (res.error.includes('سجّل دخول')) onLogout();
      return setError(res.error);
    }
    setError('');
    setData(res);
    const max = Math.max(0, ...res.orders.map(o => o.id));
    if (lastMax.current && max > lastMax.current) {
      beep();
      setFresh(new Set(res.orders.filter(o => o.id > lastMax.current).map(o => o.id)));
    }
    lastMax.current = Math.max(lastMax.current, max);
  }, [tab, onLogout]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 20000);
    const onMessage = (event: MessageEvent) => { if (event.data?.type === 'refresh') load(); };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => { window.clearInterval(timer); navigator.serviceWorker?.removeEventListener('message', onMessage); };
  }, [load]);

  useEffect(() => {
    const n = data?.counts.new ?? 0;
    document.title = n ? `(${n}) لوحة عسل النقاء` : 'لوحة عسل النقاء';
  }, [data]);

  const setStatus = async (order: AdminOrder, status: OrderStatus) => {
    setBusyId(order.id);
    const res = await api('/admin/orders/' + order.id, { method: 'PATCH', body: { status } });
    setBusyId(null);
    if (!res.ok) return setError(res.error);
    load();
  };
  const toggleAccepting = async () => {
    if (!data) return;
    const next = !data.accepting;
    if (!next && !window.confirm('توقيف الطلب أونلاين؟ الزباين رح يشوفوا رسالة إنهم يطلبوا على واتساب.')) return;
    const res = await api<{ accepting: boolean }>('/admin/settings', { method: 'PUT', body: { accepting: next } });
    if (res.ok) setData({ ...data, accepting: res.accepting });
  };
  const logout = async () => { await api('/admin/logout', { method: 'POST', body: {} }); onLogout(); };
  const active = (data?.counts.new ?? 0) + (data?.counts.preparing ?? 0) + (data?.counts.out ?? 0);
  const countOf = (key: Tab) => key === 'active' ? active : key === 'all' ? Object.values(data?.counts ?? {}).reduce((a, b) => a + (b ?? 0), 0) : data?.counts[key] ?? 0;

  return (
    <div className="nqa" dir="rtl">
      <header className="nqa-top">
        <div className="nqa-brand"><img src="/images/brand-logo.webp" alt="" width="40" height="40" /><strong>لوحة عسل النقاء</strong></div>
        <div className="nqa-actions">
          <button type="button" onClick={load} aria-label="تحديث"><RefreshCw size={18} /></button>
          <PushToggle push={push} />
          <button type="button" onClick={logout} aria-label="خروج"><LogOut size={18} /></button>
        </div>
      </header>

      <section className="nqa-stats">
        <div><span>طلبات اليوم</span><strong>{data?.today.orders ?? '–'}</strong></div>
        <div><span>مبيعات اليوم</span><strong>{data ? jd(data.today.total) : '–'}</strong></div>
        <div><span>بانتظارك</span><strong>{data?.counts.new ?? 0}</strong></div>
        <div className={`nqa-accepting${data?.accepting ? ' is-on' : ''}`}>
          <span>الطلب أونلاين</span>
          <div className="nqa-accepting-row"><strong>{data?.accepting ? 'شغّال' : 'موقّف'}</strong><BouncySwitch on={!!data?.accepting} onToggle={toggleAccepting} label="الطلب أونلاين" disabled={!data} /></div>
        </div>
      </section>

      <PushCard push={push} />

      <nav className="nqa-tabs" aria-label="حالة الطلبات">
        {TABS.map(item => <button key={item.key} type="button" aria-pressed={tab === item.key} onClick={() => setTab(item.key)}>{item.label}<span>{countOf(item.key)}</span></button>)}
      </nav>

      {error && <p className="nqa-error" role="alert">{error}</p>}
      {!data ? <p className="nqa-center">جاري التحميل…</p> : data.orders.length === 0 ? <p className="nqa-center nqa-empty">ما في طلبات هون.</p> : (
        <div className="nqa-orders">
          {data.orders.map(order => {
            const next = NEXT[order.status];
            const count = order.items.reduce((n, i) => n + i.qty, 0);
            const fee = Math.round((order.total - order.items.reduce((sum, item) => sum + item.price * item.qty, 0)) * 100) / 100; // the total includes delivery
            return (
              <article key={order.id} className={`nqa-order is-${order.status}${fresh.has(order.id) ? ' is-fresh' : ''}`}>
                <div className="nqa-order-head">
                  <div><strong>#{order.number}</strong><span className="nqa-muted"> · {ago(order.createdAt)}</span></div>
                  <span className={`nqa-badge is-${order.status}`}>{STATUS_AR[order.status]}</span>
                </div>
                <div className="nqa-who">
                  <span><User size={15} aria-hidden="true" />{order.name}{order.account && <em>حساب</em>}</span>
                  <a href={`tel:${order.phone}`} dir="ltr"><Phone size={15} aria-hidden="true" />{order.phone}</a>
                  <a href={`https://wa.me/${intlPhone(order.phone)}?text=${encodeURIComponent(`مرحبا ${order.name}، معك عسل النقاء بخصوص طلبك رقم #${order.number}.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={15} aria-hidden="true" />واتساب</a>
                </div>
                <div className="nqa-where">
                  {order.mode === 'delivery' ? <>
                    <span className="nqa-mode"><Truck size={15} aria-hidden="true" />توصيل</span>
                    <span>{[order.city, order.address].filter(Boolean).join('، ') || 'ما كتب عنوان'}</span>
                    {order.location && <a href={order.location} target="_blank" rel="noreferrer"><MapPin size={15} aria-hidden="true" />الموقع</a>}
                  </> : <>
                    <span className="nqa-mode"><Store size={15} aria-hidden="true" />استلام</span>
                    <span>{[order.pickupDay, order.pickupTime].filter(Boolean).join('، ') || 'ما حدد يوم'}</span>
                  </>}
                </div>
                <ul className="nqa-items">
                  {order.items.map(item => <li key={item.id + item.key}><span>{item.name} <small>({item.size})</small></span><span>× {item.qty}</span><span>{jd(item.price * item.qty)}</span></li>)}
                </ul>
                {order.note && <p className="nqa-note">ملاحظة: {order.note}</p>}
                <div className="nqa-order-foot">
                  <strong>{jd(order.total)} <small className="nqa-muted">({count} قطعة{fee > 0 ? `، منها توصيل ${jd(fee)}` : ''})</small></strong>
                  <div className="nqa-buttons">
                    {next && <button type="button" className="nqa-next" disabled={busyId === order.id} onClick={() => setStatus(order, next.to)}>{busyId === order.id && <span className="btn-spinner" aria-hidden="true" />}{order.mode === 'pickup' ? next.pickup : next.delivery}</button>}
                    {order.status !== 'cancelled' && order.status !== 'done' && <HoldToConfirm className="nqa-cancel" disabled={busyId === order.id} onConfirm={() => setStatus(order, 'cancelled')}>اضغط مطوّل للإلغاء</HoldToConfirm>}
                    {(order.status === 'cancelled' || order.status === 'done') && <button type="button" className="nqa-cancel" disabled={busyId === order.id} onClick={() => setStatus(order, 'new')}>رجّعه جديد</button>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* Phone notifications for new orders, through a small service worker scoped to /admin.
   iPhone only allows them once the dashboard is added to the Home Screen and opened from there. */
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function usePush() {
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const [on, setOn] = useState<boolean | null>(supported ? null : false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' })
      .then(reg => reg.pushManager.getSubscription())
      .then(sub => setOn(!!sub))
      .catch(() => setOn(false));
  }, [supported]);
  const toggle = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' });
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await api('/admin/push/subscribe', { method: 'DELETE', body: { endpoint: existing.endpoint } });
        await existing.unsubscribe();
        setOn(false);
        return;
      }
      if ((await Notification.requestPermission()) !== 'granted') { window.alert('لازم تسمح بالإشعارات من إعدادات المتصفح.'); return; }
      const key = await api<{ publicKey: string }>('/admin/push/key');
      if (!key.ok) { window.alert(key.error); return; }
      const raw = Uint8Array.from(atob(key.publicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((key.publicKey.length + 3) % 4)), c => c.charCodeAt(0));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
      const res = await api('/admin/push/subscribe', { body: { ...sub.toJSON(), label: navigator.userAgent.slice(0, 60) } });
      if (!res.ok) { window.alert(res.error); return; }
      setOn(true);
      await api('/admin/push/test', { body: { endpoint: sub.endpoint } });
    } catch {
      window.alert('ما قدرنا نفعّل الإشعارات على هالجهاز. تأكد إن الإشعارات مسموحة للمتصفح من إعدادات التلفون وجرّب مرة ثانية.');
    } finally { setBusy(false); }
  };
  return { supported, on, busy, toggle };
}

/** Header icon: only once notifications are on (lets you turn them off). */
function PushToggle({ push }: { push: ReturnType<typeof usePush> }) {
  if (!push.supported || !push.on) return null;
  return (
    <button type="button" onClick={push.toggle} disabled={push.busy} aria-pressed="true" aria-label="إيقاف الإشعارات" className="is-on">
      <Bell size={18} /><span>الإشعارات شغّالة</span>
    </button>
  );
}

/** Card under the stats until this device gets notifications: the button, or how to get there on iPhone. */
function PushCard({ push }: { push: ReturnType<typeof usePush> }) {
  if (push.on !== false) return null;
  if (!push.supported) {
    return (
      <section className="nqa-push">
        <BellOff size={26} aria-hidden="true" />
        {isIos() && !isStandalone() ? (
          <div>
            <strong>عشان توصلك إشعارات الطلبات على الآيفون:</strong>
            <ol>
              <li>افتح هالصفحة من <b>Safari</b>.</li>
              <li>اكبس زر المشاركة <b>⬆︎</b> تحت.</li>
              <li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b> ثم «إضافة».</li>
              <li>افتح <b>«لوحة النقاء»</b> من الشاشة الرئيسية، وادخل، ورح يطلعلك زر تفعيل الإشعارات.</li>
            </ol>
          </div>
        ) : (
          <div>
            <strong>هالمتصفح ما بيدعم الإشعارات.</strong>
            <p>افتح اللوحة من <b>Chrome</b> على أندرويد، أو أضفها للشاشة الرئيسية على الآيفون (iOS 16.4 أو أحدث).</p>
          </div>
        )}
      </section>
    );
  }
  return (
    <section className="nqa-push">
      <BellOff size={26} aria-hidden="true" />
      <div>
        <strong>الإشعارات مطفية على هالجهاز</strong>
        <p>فعّلها عشان يوصلك إشعار مع كل طلب جديد، حتى لو اللوحة مسكّرة.</p>
      </div>
      <button type="button" onClick={push.toggle} disabled={push.busy}>{push.busy ? 'لحظة…' : 'فعّل الإشعارات'}</button>
    </section>
  );
}
