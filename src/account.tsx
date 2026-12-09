import { createContext, type FormEvent, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { LogOut, MapPin, Package, Trash2, User } from 'lucide-react';
import { api, type Address, type Customer, type OrderItem, type OrderStatus, type ShopConfig, statusLabel } from './api';
import { Modal } from '@/components/modal';
import { text, useI18n } from '@/i18n';
import { shakeElement } from './button-effects';

/* ---------------- Account state shared by the header, checkout and the account window ---------------- */

type AccountState = {
  customer: Customer | null;
  addresses: Address[];
  config: ShopConfig | null;
  ready: boolean;
  setSession: (customer: Customer | null, addresses?: Address[]) => void;
  setAddresses: (addresses: Address[]) => void;
  open: () => void;
};
const AccountContext = createContext<AccountState | null>(null);
export const useAccount = () => {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount must be used inside AccountProvider');
  return value;
};

export function AccountProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [ready, setReady] = useState(false);
  const [dialog, setDialog] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([api<{ customer: Customer | null; addresses?: Address[] }>('/account/me'), api<ShopConfig>('/config')]).then(([me, cfg]) => {
      if (!live) return;
      if (me.ok) { setCustomer(me.customer); setAddresses(me.addresses ?? []); }
      if (cfg.ok) setConfig({ accepting: cfg.accepting, googleClientId: cfg.googleClientId, cities: cfg.cities, pickupSlots: cfg.pickupSlots });
      setReady(true);
    });
    return () => { live = false; };
  }, []);
  const setSession = useCallback((next: Customer | null, nextAddresses: Address[] = []) => { setCustomer(next); setAddresses(nextAddresses); }, []);
  const close = useCallback(() => setDialog(false), []);
  return (
    <AccountContext.Provider value={{ customer, addresses, config, ready, setSession, setAddresses, open: () => setDialog(true) }}>
      {children}
      {dialog && <AccountDialog onClose={close} />}
    </AccountContext.Provider>
  );
}

/** Header button: "Sign in", or the customer's first name once signed in. */
export function AccountButton() {
  const { customer, open } = useAccount();
  const { t } = useI18n();
  const label = customer ? (customer.name.split(' ')[0] || t(text('حسابي', 'My account'))) : t(text('تسجيل الدخول', 'Sign in'));
  return (
    <button type="button" onClick={open} data-testid="button-account" aria-label={customer ? t(text('حسابي', 'My account')) : label}
      className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/10 bg-[#111] sm:h-10 sm:w-auto sm:px-3">
      <User size={18} className="text-[#f3cf82]" aria-hidden="true" />
      <span className="hidden max-w-24 truncate text-xs font-extrabold text-[#f3cf82] sm:inline">{label}</span>
    </button>
  );
}

/* ---------------- Google button ---------------- */

type GoogleId = {
  initialize: (options: { client_id: string; callback: (response: { credential: string }) => void; ux_mode?: string }) => void;
  renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
};
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

let gsiScript: Promise<void> | null = null;
const loadGoogle = () => gsiScript ??= new Promise<void>((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  script.onload = () => resolve();
  script.onerror = () => { gsiScript = null; reject(new Error('gsi')); };
  document.head.appendChild(script);
});

function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (credential: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { language } = useI18n();
  const callback = useRef(onCredential);
  callback.current = onCredential;
  useEffect(() => {
    let live = true;
    loadGoogle().then(() => {
      if (!live || !box.current || !window.google) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: response => callback.current(response.credential) });
      window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(box.current.offsetWidth || 320, 400), locale: language });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [clientId, language]);
  return <div ref={box} className="nq-google" />;
}

/* ---------------- The account window ---------------- */

function AccountDialog({ onClose }: { onClose: () => void }) {
  const { customer } = useAccount();
  const { t } = useI18n();
  return (
    <Modal title={customer ? t(text('حسابي', 'My account')) : t(text('حسابك في عسل النقاء', 'Your Pure Honey account'))} onClose={onClose}>
      {customer ? <AccountPanel onClose={onClose} /> : <SignIn onDone={onClose} />}
    </Modal>
  );
}

export function SignIn({ onDone, compact = false }: { onDone?: () => void; compact?: boolean }) {
  const { config, setSession } = useAccount();
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError('');
    const body = { name: form.get('name'), phone: form.get('phone'), password: form.get('password') };
    const res = await api<{ customer: Customer; addresses: Address[] }>(mode === 'login' ? '/account/login' : '/account/register', { body });
    setBusy(false);
    if (!res.ok) { setError(res.error); shakeElement(formRef.current); return; }
    setSession(res.customer, res.addresses);
    onDone?.();
  };
  const google = async (credential: string) => {
    setBusy(true); setError('');
    const res = await api<{ customer: Customer; addresses: Address[] }>('/account/google', { body: { credential } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setSession(res.customer, res.addresses);
    onDone?.();
  };
  return (
    <div className="nq-stack">
      {!compact && <p className="nq-muted">{t(text('سجّل دخول عشان نحفظ اسمك ورقمك وعنوانك، وتتابع طلباتك. الطلب بدون حساب برضه متاح.', 'Sign in to save your details and addresses and follow your orders. You can also order without an account.'))}</p>}
      <div className="nq-segment" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(''); }}>{t(text('دخول', 'Sign in'))}</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError(''); }}>{t(text('حساب جديد', 'Create account'))}</button>
      </div>
      <form ref={formRef} className="nq-stack" onSubmit={submit}>
        {mode === 'register' && <label className="nq-field"><span>{t(text('الاسم', 'Name'))}</span><input name="name" autoComplete="name" required minLength={2} maxLength={60} /></label>}
        <label className="nq-field"><span>{t(text('رقم الموبايل', 'Mobile number'))}</span><input name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="07XXXXXXXX" required /></label>
        <label className="nq-field"><span>{t(text('كلمة السر', 'Password'))}</span><input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} maxLength={100} /></label>
        {error && <p className="nq-error" role="alert">{error}</p>}
        <button type="submit" className="nq-primary focus-ring" disabled={busy}>{busy ? t(text('لحظة…', 'One moment…')) : mode === 'login' ? t(text('دخول', 'Sign in')) : t(text('إنشاء الحساب', 'Create account'))}</button>
      </form>
      {config?.googleClientId && <>
        <div className="nq-or"><span>{t(text('أو', 'or'))}</span></div>
        <GoogleButton clientId={config.googleClientId} onCredential={google} />
      </>}
    </div>
  );
}

type MyOrder = { number: number; code: string; createdAt: number; status: OrderStatus; mode: 'delivery' | 'pickup'; total: number; items: OrderItem[] };

function AccountPanel({ onClose }: { onClose: () => void }) {
  const { customer, addresses, setSession, setAddresses } = useAccount();
  const { t, money, language } = useI18n();
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const [editing, setEditing] = useState(!customer?.phone);
  const [error, setError] = useState('');
  useEffect(() => { api<{ orders: MyOrder[] }>('/account/orders').then(res => setOrders(res.ok ? res.orders : [])); }, []);
  if (!customer) return null;
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const res = await api<{ customer: Customer }>('/account/me', { method: 'PUT', body: { name: form.get('name'), phone: form.get('phone') } });
    if (!res.ok) return setError(res.error);
    setSession(res.customer, addresses); setEditing(false); setError('');
  };
  const removeAddress = async (id: number) => {
    const res = await api<{ addresses: Address[] }>('/account/addresses/' + id, { method: 'DELETE' });
    if (res.ok) setAddresses(res.addresses);
  };
  const logout = async () => { await api('/account/logout', { method: 'POST', body: {} }); setSession(null); onClose(); };
  const date = (ms: number) => new Date(ms).toLocaleDateString(language === 'ar' ? 'ar-JO' : 'en-GB', { day: 'numeric', month: 'short' });
  return (
    <div className="nq-stack">
      {editing ? (
        <form className="nq-stack nq-card" onSubmit={save}>
          <label className="nq-field"><span>{t(text('الاسم', 'Name'))}</span><input name="name" defaultValue={customer.name} required minLength={2} maxLength={60} /></label>
          <label className="nq-field"><span>{t(text('رقم الموبايل', 'Mobile number'))}</span><input name="phone" type="tel" dir="ltr" defaultValue={customer.phone} placeholder="07XXXXXXXX" required /></label>
          {error && <p className="nq-error" role="alert">{error}</p>}
          <button type="submit" className="nq-primary focus-ring">{t(text('حفظ', 'Save'))}</button>
        </form>
      ) : (
        <div className="nq-card nq-row">
          <div><strong>{customer.name}</strong><div className="nq-muted" dir="ltr">{customer.phone || customer.email}</div></div>
          <button type="button" className="nq-link focus-ring" onClick={() => setEditing(true)}>{t(text('تعديل', 'Edit'))}</button>
        </div>
      )}

      <h3 className="nq-subtitle"><Package size={18} aria-hidden="true" />{t(text('طلباتي', 'My orders'))}</h3>
      {orders === null ? <p className="nq-muted">{t(text('جاري التحميل…', 'Loading…'))}</p> : orders.length === 0 ? <p className="nq-muted">{t(text('ما في طلبات لسا.', 'No orders yet.'))}</p> : (
        <ul className="nq-list">
          {orders.map(order => (
            <li key={order.code}>
              <a className="nq-order-row focus-ring" href={`/order/${order.code}`}>
                <span><strong>#{order.number}</strong> · {date(order.createdAt)}<span className="nq-muted"> · {order.items.reduce((n, i) => n + i.qty, 0)} {t(text('قطعة', 'items'))}</span></span>
                <span className={`nq-status is-${order.status}`}>{t(statusLabel[order.status])}</span>
                <strong>{money(order.total)}</strong>
              </a>
            </li>
          ))}
        </ul>
      )}

      {addresses.length > 0 && <>
        <h3 className="nq-subtitle"><MapPin size={18} aria-hidden="true" />{t(text('عناويني', 'My addresses'))}</h3>
        <ul className="nq-list">
          {addresses.map(address => (
            <li key={address.id} className="nq-card nq-row">
              <span>{address.label && <strong>{address.label}: </strong>}{address.city}، {address.address}</span>
              <button type="button" className="nq-icon-button focus-ring" onClick={() => removeAddress(address.id)} aria-label={t(text('حذف العنوان', 'Delete address'))}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      </>}

      <button type="button" className="nq-secondary focus-ring" onClick={logout}><LogOut size={16} aria-hidden="true" />{t(text('تسجيل الخروج', 'Sign out'))}</button>
    </div>
  );
}
