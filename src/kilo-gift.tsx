import { useEffect, useState } from 'react';
import { Check, Gift, ShoppingCart, X } from 'lucide-react';
import { text, useI18n } from '@/i18n';
import { products, productThumbnail } from './products';
import './kilo-gift.css';

/**
 * Year-end offer, "order now": the shopper picks the honey for a one-kilo jar, and with one big button puts it in the
 * cart with the free propolis. Then a short confirmation with checkout or keep shopping. The cart counts the gift by weight.
 */
const KILO = 'kilo';
const honeys = products.filter(product => product.category === 'honey' && product.quantities.some(q => q.key === KILO));

export function KiloGift({ open, close, addLines, checkout, openCart, startWith }: {
  open: boolean; close: () => void; addLines: (lines: { productId: string; quantityKey: string }[]) => void;
  checkout: () => void; openCart: () => void; startWith?: string;
}) {
  const { t, money, dir } = useI18n();
  const [pick, setPick] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDone(false); setPick(honeys.some(h => h.id === startWith) ? startWith! : null);
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  const chosen = honeys.find(h => h.id === pick);
  const confirm = () => {
    if (!chosen) return;
    addLines([{ productId: chosen.id, quantityKey: KILO }]);
    setDone(true);
  };

  return (
    <div className="kg-backdrop" onClick={close}>
      <div dir={dir} role="dialog" aria-modal="true" aria-labelledby="kg-title" className="kg-sheet" onClick={event => event.stopPropagation()}>
        <button type="button" className="kg-close focus-ring" onClick={close} aria-label={t(text('إغلاق', 'Close'))}><X size={20} /></button>

        {done && chosen ? (
          <div className="kg-done">
            <span className="kg-done-icon" aria-hidden="true"><Check size={34} strokeWidth={3} /></span>
            <h2 id="kg-title">{t(text('تمّ! الكيلو صار بالسلة', 'Done! Your kilo is in the cart'))}</h2>
            <p className="kg-done-gift"><Gift size={20} aria-hidden="true" />{t(text('والعكبر هدية معه', 'with a free propolis'))}</p>
            <ul className="kg-done-list"><li>{t(chosen.name)} · {t(text('كيلو', '1 kg'))}</li></ul>
            <button type="button" className="kg-cta focus-ring" onClick={() => { close(); checkout(); }}>{t(text('إتمام الطلب', 'Checkout'))}</button>
            <div className="kg-done-more">
              <button type="button" className="focus-ring" onClick={() => { close(); openCart(); }}><ShoppingCart size={16} aria-hidden="true" />{t(text('شوف السلة', 'View cart'))}</button>
              <button type="button" className="focus-ring" onClick={close}>{t(text('أكمل التسوّق', 'Keep shopping'))}</button>
            </div>
          </div>
        ) : (
          <>
            <div className="kg-head">
              <small>{t(text('عرض نهاية السنة', 'Year-end offer'))}</small>
              <h2 id="kg-title">{t(text('مع كل كيلو عسل هدية عكبر', 'A free propolis with every kilo of honey'))}</h2>
            </div>

            <p className="kg-step">{t(text('اختار العسل', 'Choose the honey'))} <span className="kg-step-size">{t(text('الأسعار لـ', 'Prices for'))} {t(text('كيلو', '1 kg'))}</span></p>
            <div className="kg-honeys" role="radiogroup">
              {honeys.map(honey => (
                <button key={honey.id} type="button" role="radio" aria-checked={pick === honey.id} className={`kg-honey focus-ring${pick === honey.id ? ' is-on' : ''}`} onClick={() => setPick(honey.id)}>
                  <img src={productThumbnail(honey.id)} alt={t(honey.name)} loading="lazy" />
                  <span>{t(honey.name).replace(/^عسل\s+/, '')}</span>
                  <b className="kg-honey-price">{money(honey.price)}</b>
                </button>
              ))}
            </div>

            <div className="kg-foot">
              <span className="kg-total">{t(text('المجموع', 'Total'))} <b>{money(chosen?.price ?? 0)}</b></span>
              <button type="button" className="kg-cta kg-gift focus-ring" disabled={!chosen} onClick={confirm}>
                <Gift size={22} aria-hidden="true" />{t(text('احصل على الهدية', 'Get the gift'))}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
