import { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeft, Check } from 'lucide-react';
import { api, type OrderItem, type OrderStatus, statusLabel } from '@/api';
import { CopyButton } from '@/button-effects';
import { text, useI18n } from '@/i18n';

type Tracked = { number: number; status: OrderStatus; mode: 'delivery' | 'pickup'; createdAt: number; updatedAt: number; pickupDay: string | null; pickupTime: string | null; city: string | null; total: number; items: OrderItem[] };
const STEPS: OrderStatus[] = ['new', 'preparing', 'out', 'done'];

/** /order/:code — the customer follows their order. Refreshes on its own every 10 seconds, and at once when they come back to the page. */
export default function OrderStatusPage({ code }: { code: string }) {
  const { t, dir, money, language } = useI18n();
  const [order, setOrder] = useState<Tracked | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => api<Tracked>('/orders/' + encodeURIComponent(code)).then(res => {
      if (!live) return;
      if (res.ok) { setOrder(res); setError(''); } else setError(res.error);
    });
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 10000);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [code]);
  const Back = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const current = order ? STEPS.indexOf(order.status) : -1;
  const outLabel = order?.mode === 'pickup' ? text('جاهز للاستلام', 'Ready for pickup') : text('بالطريق إليك', 'On the way');
  const fee = order ? Math.round((order.total - order.items.reduce((sum, item) => sum + item.price * item.qty, 0)) * 100) / 100 : 0; // the total includes delivery
  return (
    <main dir={dir} className="storefront-light nq-page">
      <div className="nq-page-inner">
        <a href="/" className="nq-link focus-ring nq-back"><Back size={18} aria-hidden="true" />{t(text('رجوع للمتجر', 'Back to the shop'))}</a>
        <div className="nq-panel">
          {error ? <p className="nq-error" role="alert">{error}</p> : !order ? <p className="nq-muted">{t(text('جاري التحميل…', 'Loading…'))}</p> : <>
            <h1 className="nq-page-title">{t(text('طلب رقم', 'Order'))} #{order.number}</h1>
            <p className="nq-muted">{new Date(order.createdAt).toLocaleString(language === 'ar' ? 'ar-JO' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {order.mode === 'delivery' ? `${t(text('توصيل', 'Delivery'))}${order.city ? ': ' + order.city : ''}` : [t(text('استلام من المحل', 'Pickup')), [order.pickupDay, order.pickupTime].filter(Boolean).join('، ')].filter(Boolean).join(': ')}</p>
            {order.status === 'cancelled' ? <p className="nq-status is-cancelled nq-big-status">{t(statusLabel.cancelled)}</p> : (
              <ol className="nq-steps">
                {STEPS.map((step, index) => (
                  <li key={step} className={index < current ? 'is-done' : index === current ? 'is-done is-current' : ''} aria-current={index === current ? 'step' : undefined}>
                    <span className="nq-step-dot">{index <= current ? <Check size={14} aria-hidden="true" /> : index + 1}</span>
                    <span>{t(step === 'out' ? outLabel : statusLabel[step])}</span>
                  </li>
                ))}
              </ol>
            )}
            <div className="nq-summary">
              {order.items.map(item => <div key={item.id + item.key} className="nq-row"><span>{item.name} <span className="nq-muted">({item.size}) × {item.qty}</span></span><span>{money(item.price * item.qty)}</span></div>)}
              {fee > 0 && <div className="nq-row"><span>{t(text('التوصيل', 'Delivery'))}</span><span>{money(fee)}</span></div>}
              <div className="nq-row nq-total"><span>{t(text('المجموع', 'Total'))}</span><strong>{money(order.total)}</strong></div>
            </div>
            <CopyButton className="nq-copy-wide" text={window.location.href} label={t(text('انسخ رابط المتابعة', 'Copy tracking link'))} copiedLabel={t(text('تم نسخ الرابط', 'Link copied'))} />
            <p className="nq-muted">{t(text('الصفحة بتتحدّث لحالها.', 'This page updates on its own.'))}</p>
          </>}
        </div>
      </div>
    </main>
  );
}
