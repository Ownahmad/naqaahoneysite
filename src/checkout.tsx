import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, LocateFixed, MessageCircle, Store, Truck } from 'lucide-react';
import { BouncySwitch, buzz, CopyButton } from './button-effects';
import { api } from './api';
import { SignIn, useAccount } from './account';
import { Modal } from '@/components/modal';
import { text, useI18n } from '@/i18n';
import { deliveryFee, deliveryRule, FREE_DELIVERY_CITY, orderLine } from './products';

export type CartLine = { id: string; productId: string; quantityKey: string; count: number };

const jordanToday = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

type Placed = { number: number; code: string; total: number; summary: string };

/**
 * Checkout: the customer leaves their details and the order goes straight to the dashboard.
 * Afterwards they can track it, and optionally send a copy to the shop on WhatsApp.
 */
export function Checkout({ cart, newZarqa, setNewZarqa, onClose, onPlaced, whatsappHref }: { cart: CartLine[]; newZarqa: boolean; setNewZarqa: (on: boolean) => void; onClose: () => void; onPlaced: () => void; whatsappHref: (message: string) => string }) {
  const { customer, addresses, config } = useAccount();
  const { t, money, dir } = useI18n();
  const [mode, setMode] = useState<'delivery' | 'pickup'>('delivery');
  // A yes to «هل أنت في الزرقاء الجديدة؟» in the cart picks a saved address there, or a new one with that city already chosen.
  const [addressId, setAddressId] = useState<number | 'new'>((newZarqa ? addresses.find(a => a.city === FREE_DELIVERY_CITY) : addresses[0])?.id ?? 'new');
  const [city, setCity] = useState(newZarqa ? FREE_DELIVERY_CITY : '');
  const [location, setLocation] = useState('');
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [showSignIn, setShowSignIn] = useState(false);
  const [sent, setSent] = useState(false); // shows the check on the button for a moment before the thank-you screen
  const [shakes, setShakes] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const [saveAddress, setSaveAddress] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);
  const today = jordanToday();
  const fail = (message: string) => { setError(message); setShakes(n => n + 1); buzz([20, 50, 20]); };

  // The button stays grey until the required fields are filled, and says which ones are left.
  const checkMissing = () => {
    const form = formRef.current;
    if (!form) return;
    const names = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[required]')]
      .filter(field => !field.checkValidity())
      .map(field => field.closest('label')?.querySelector('span')?.textContent?.trim() || '')
      .filter(Boolean);
    setMissing([...new Set(names)]);
  };
  useEffect(checkMissing, [mode, addressId, customer]);

  const lines = useMemo(() => cart.map(item => ({ item, line: orderLine(item.productId, item.quantityKey)! })).filter(entry => entry.line), [cart]);
  const toCity = addressId === 'new' ? city : addresses.find(a => a.id === addressId)?.city;
  const goods = lines.reduce((sum, { item, line }) => sum + line.unitPrice * item.count, 0);
  const ids = cart.map(item => item.productId);
  const usualFee = deliveryFee(null, ids, goods);
  const fee = mode === 'delivery' ? deliveryFee(toCity, ids, goods) : 0;
  const total = goods + fee;

  const locate = () => {
    if (!navigator.geolocation) return setError(t(text('المتصفح ما بيدعم تحديد الموقع.', 'Your browser cannot share a location.')));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => { setLocation(`https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`); setLocating(false); },
      () => { setLocating(false); setError(t(text('ما قدرنا نحدد موقعك. اكتب العنوان بالتفصيل.', 'We could not get your location. Please describe the address.'))); },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (missing.length) { event.currentTarget.reportValidity(); setShakes(n => n + 1); buzz([20, 50, 20]); return; }
    const form = new FormData(event.currentTarget);
    const saved = mode === 'delivery' && addressId !== 'new' ? addresses.find(a => a.id === addressId) : undefined;
    const body = {
      mode,
      name: form.get('name'),
      phone: form.get('phone'),
      city: saved ? saved.city : form.get('city'),
      address: saved ? saved.address : form.get('address'),
      location,
      saveAddress: !saved && !!customer && saveAddress,
      addressLabel: form.get('addressLabel'),
      pickupDay: form.get('pickupDay'),
      note: form.get('note'),
      website: form.get('website'),
      items: cart.map(item => ({ id: item.productId, key: item.quantityKey, qty: item.count })),
    };
    setBusy(true); setError('');
    const res = await api<{ number: number; code: string; total: number }>('/orders', { body });
    setBusy(false);
    if (!res.ok) return fail(res.error);
    setSent(true); buzz(25);
    await new Promise(resolve => window.setTimeout(resolve, 650));
    const where = mode === 'delivery' ? ['توصيل', [body.city, body.address].filter(Boolean).join('، ')].filter(Boolean).join(': ') : ['استلام من المحل', body.pickupDay].filter(Boolean).join(': ');
    const summary = [
      `السلام عليكم، هذا طلبي من موقع عسل النقاء رقم #${res.number}`,
      '',
      ...lines.map(({ item, line }) => `- ${line.name.ar} (${line.size.ar}) × ${item.count}`),
      '',
      ...(mode === 'delivery' ? [`التوصيل: ${fee ? `${fee} د.أ` : 'مجاني'}`] : []),
      `المجموع: ${res.total} د.أ`,
      `${body.name} — ${body.phone}`,
      where,
      ...(mode === 'delivery' && location ? [`الموقع: ${location}`] : []),
      '',
      `متابعة الطلب: ${window.location.origin}/order/${res.code}`,
    ].join('\n');
    setPlaced({ number: res.number, code: res.code, total: res.total, summary });
    onPlaced();
  };

  if (placed) {
    return (
      <Modal title={t(text('تم استلام طلبك', 'Order received'))} onClose={onClose}>
        <div className="nq-stack nq-done">
          <CheckCircle2 size={56} className="nq-done-icon" aria-hidden="true" />
          <p className="nq-done-number">{t(text('رقم الطلب', 'Order number'))} <strong>#{placed.number}</strong></p>
          <p className="nq-muted">{t(text('وصلنا طلبك وبنتواصل معك قريبًا لتأكيده. الدفع عند الاستلام.', 'We have your order and will contact you shortly to confirm it. Payment on delivery or pickup.'))}</p>
          <a className="nq-primary focus-ring" href={`/order/${placed.code}`}>{t(text('تابع حالة الطلب', 'Track your order'))}</a>
          <CopyButton className="nq-copy-wide" text={`${window.location.origin}/order/${placed.code}`} label={t(text('انسخ رابط المتابعة', 'Copy tracking link'))} copiedLabel={t(text('تم نسخ الرابط', 'Link copied'))} />
          <a className="nq-whatsapp focus-ring" href={whatsappHref(placed.summary)}><MessageCircle size={18} aria-hidden="true" />{t(text('ابعت نسخة من الطلب على واتساب', 'Send a copy on WhatsApp'))}</a>
          <button type="button" className="nq-link focus-ring" onClick={onClose}>{t(text('رجوع للمتجر', 'Back to the shop'))}</button>
        </div>
      </Modal>
    );
  }

  if (config && !config.accepting) {
    return (
      <Modal title={t(text('إتمام الطلب', 'Checkout'))} onClose={onClose}>
        <div className="nq-stack">
          <p>{t(text('الطلب أونلاين موقّف مؤقتًا. اطلب منا مباشرة على واتساب.', 'Online ordering is paused for now. Please order with us on WhatsApp.'))}</p>
          <a className="nq-whatsapp focus-ring" href={whatsappHref(lines.map(({ item, line }) => `- ${line.name.ar} (${line.size.ar}) × ${item.count}`).join('\n'))}><MessageCircle size={18} aria-hidden="true" />{t(text('اطلب على واتساب', 'Order on WhatsApp'))}</a>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t(text('إتمام الطلب', 'Checkout'))} onClose={onClose} wide>
      <form ref={formRef} className="nq-stack" onSubmit={submit} onInput={checkMissing} onChange={checkMissing} dir={dir} noValidate>
        {!customer && (
          <div className="nq-card nq-signin-hint">
            {showSignIn ? <SignIn compact onDone={() => setShowSignIn(false)} /> : <>
              <span>{t(text('عندك حساب؟ سجّل دخول عشان نعبّي بياناتك ونحفظ طلبك.', 'Have an account? Sign in to fill your details and keep the order.'))}</span>
              <button type="button" className="nq-link focus-ring" onClick={() => setShowSignIn(true)}>{t(text('تسجيل الدخول', 'Sign in'))}</button>
            </>}
          </div>
        )}

        <div className="nq-choice" role="radiogroup" aria-label={t(text('طريقة الاستلام', 'How to receive it'))}>
          <button type="button" role="radio" aria-checked={mode === 'delivery'} onClick={() => setMode('delivery')}><Truck size={20} aria-hidden="true" /><span>{t(text('توصيل', 'Delivery'))}</span></button>
          <button type="button" role="radio" aria-checked={mode === 'pickup'} onClick={() => setMode('pickup')}><Store size={20} aria-hidden="true" /><span>{t(text('استلام من المحل', 'Pick up at the shop'))}</span></button>
        </div>

        <div className="nq-grid-2">
          <label className="nq-field"><span>{t(text('الاسم', 'Name'))}</span><input key={'n' + (customer?.name ?? '')} name="name" autoComplete="name" defaultValue={customer?.name ?? ''} required minLength={2} maxLength={60} /></label>
          <label className="nq-field"><span>{t(text('رقم الموبايل', 'Mobile number'))}</span><input key={'p' + (customer?.phone ?? '')} name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="07XXXXXXXX" defaultValue={customer?.phone ?? ''} required /></label>
        </div>

        {mode === 'delivery' ? <>
          {addresses.length > 0 && (
            <fieldset className="nq-addresses">
              <legend>{t(text('العنوان', 'Address'))}</legend>
              {addresses.map(address => (
                <label key={address.id} className="nq-radio"><input type="radio" name="savedAddress" checked={addressId === address.id} onChange={() => setAddressId(address.id)} /><span>{address.label && <strong>{address.label}: </strong>}{address.city}، {address.address}</span></label>
              ))}
              <label className="nq-radio"><input type="radio" name="savedAddress" checked={addressId === 'new'} onChange={() => setAddressId('new')} /><span>{t(text('عنوان جديد', 'New address'))}</span></label>
            </fieldset>
          )}
          {addressId === 'new' && <>
            <label className="nq-field"><span>{t(text('المدينة (اختياري)', 'City (optional)'))}</span>
              <select name="city" value={city} onChange={event => { setCity(event.target.value); setNewZarqa(event.target.value === FREE_DELIVERY_CITY); }}>
                <option value="">{t(text('اختار المدينة', 'Choose a city'))}</option>
                {(config?.cities ?? []).map(city => <option key={city} value={city}>{city === 'الزرقاء' ? t(text('الزرقاء (باقي المناطق)', 'الزرقاء (other areas)')) : city}</option>)}
              </select>
            </label>
            <label className="nq-field"><span>{t(text('العنوان بالتفصيل (اختياري)', 'Full address (optional)'))}</span><textarea name="address" rows={2} maxLength={300} placeholder={t(text('المنطقة، الشارع، رقم البناية، علامة مميزة', 'Area, street, building number, a landmark'))} /></label>
            {customer && <div className="nq-grid-2 nq-save-address">
              <div className="nq-check"><BouncySwitch on={saveAddress} onToggle={() => setSaveAddress(v => !v)} label={t(text('احفظ العنوان بحسابي', 'Save this address'))} /><span>{t(text('احفظ العنوان بحسابي', 'Save this address'))}</span></div>
              <input name="addressLabel" maxLength={30} placeholder={t(text('اسم العنوان (البيت، الشغل)', 'Label (home, work)'))} aria-label={t(text('اسم العنوان', 'Address label'))} />
            </div>}
          </>}
          <button type="button" className="nq-secondary focus-ring" onClick={locate} disabled={locating}>
            <LocateFixed size={16} aria-hidden="true" />
            {location ? t(text('تم تحديد موقعك ✓', 'Location added ✓')) : locating ? t(text('جاري تحديد الموقع…', 'Getting your location…')) : t(text('أضف موقعي على الخريطة (اختياري)', 'Add my map location (optional)'))}
          </button>
        </> : (
          <label className="nq-field"><span>{t(text('يوم الاستلام (اختياري)', 'Pickup day (optional)'))}</span><input name="pickupDay" type="date" min={today} max={addDays(today, 30)} defaultValue={today} /></label>
        )}

        <label className="nq-field"><span>{t(text('ملاحظة (اختياري)', 'Note (optional)'))}</span><textarea name="note" rows={2} maxLength={300} /></label>
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="nq-trap" />

        <div className="nq-summary">
          {lines.map(({ item, line }) => <div key={item.id} className="nq-row"><span>{t(line.name)} <span className="nq-muted">({t(line.size)}) × {item.count}</span></span><span>{money(line.unitPrice * item.count)}</span></div>)}
          {mode === 'delivery' && <div className="nq-row"><span>{t(usualFee > fee ? text('توصيل مجاني', 'Free delivery') : text('التوصيل', 'Delivery'))}</span><span>{usualFee > fee ? <strong className="ship-free"><s>{money(usualFee)}</s> <span>{money(0)}</span></strong> : fee ? money(fee) : t(text('مجاني', 'Free'))}</span></div>}
          <div className="nq-row nq-total"><span>{t(text('المجموع', 'Total'))}</span><strong>{money(total)}</strong></div>
          <p className="nq-muted">{mode === 'delivery'
            ? <>{t(text('الدفع عند الاستلام.', 'Cash on delivery.'))}{fee > 0 && <> {t(deliveryRule)}</>}</>
            : t(text('الدفع بالمحل عند الاستلام.', 'Pay at the shop when you pick it up.'))}</p>
        </div>

        {error && <p key={shakes} className="nq-error shake" role="alert">{error}</p>}
        <button key={'b' + shakes} type="submit" aria-disabled={missing.length > 0 || undefined} className={`nq-primary focus-ring ${sent ? 'btn-done' : ''} ${shakes ? 'shake' : ''}`} disabled={busy || sent || lines.length === 0}>
          {sent ? <>{t(text('وصل طلبك', 'Order sent'))} <Check size={20} className="btn-check" aria-hidden="true" /></>
            : busy ? <><span className="btn-spinner" aria-hidden="true" />{t(text('جاري إرسال الطلب…', 'Sending your order…'))}</>
            : t(text('أكّد الطلب', 'Place order'))}
        </button>
        {missing.length > 0 && !busy && <p className="btn-why" aria-live="polite">{t(text('عبّي أول: ', 'Still needed: '))}{missing.join('، ')}</p>}
      </form>
    </Modal>
  );
}
