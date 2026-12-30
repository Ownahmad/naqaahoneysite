import { useEffect, useState } from 'react';
import { Check, Gift, ShoppingCart, X } from 'lucide-react';
import { text, useI18n } from '@/i18n';
import { products, productThumbnail, sizePrice } from './products';
import { useLeave } from './button-effects';
import './kilo-gift.css';

/**
 * Year-end offer, "order now": the shopper makes up one kilo of honey (one kilo jar or two halves), picks the
 * honey for each jar, and with one big button puts it in the cart with
 * the free propolis. Then a short confirmation with checkout or keep shopping. The cart counts the gift by weight.
 */
type Size = 'kilo' | 'half';
const SHAPES: { key: string; label: ReturnType<typeof text>; sizes: Size[] }[] = [
  { key: 'one', label: text('كيلو واحد', 'One kilo'), sizes: ['kilo'] },
  { key: 'halves', label: text('نصّين', 'Two halves'), sizes: ['half', 'half'] },
];
const SIZE_LABEL: Record<Size, ReturnType<typeof text>> = { kilo: text('كيلو', '1 kg'), half: text('نص كيلو', '500 g') };
const honeys = products.filter(product => product.category === 'honey');
const fits = (id: string, size: Size) => !!honeys.find(h => h.id === id)?.quantities.some(q => q.key === size);
const price = (id: string, size: Size) => {
  const product = honeys.find(h => h.id === id);
  const quantity = product?.quantities.find(q => q.key === size);
  return product && quantity ? sizePrice(product, quantity) : 0;
};

export function KiloGift({ open, close, addLines, checkout, openCart, startWith }: {
  open: boolean; close: () => void; addLines: (lines: { productId: string; quantityKey: string }[]) => void;
  checkout: () => void; openCart: () => void; startWith?: string;
}) {
  const { t, money, dir } = useI18n();
  const [shape, setShape] = useState(SHAPES[0]);
  const [picks, setPicks] = useState<(string | null)[]>([null]);
  const [active, setActive] = useState(0);
  const [done, setDone] = useState(false);
  // Closes the way it came in, a little faster.
  const { mounted, leaving } = useLeave(open);

  useEffect(() => {
    if (!open) return;
    setDone(false); setShape(SHAPES[0]); setPicks([startWith && fits(startWith, 'kilo') ? startWith : null]); setActive(0);
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mounted) return null;
  const chooseShape = (next: typeof SHAPES[number]) => {
    setShape(next);
    // keep what was already chosen where the honey comes in the new size
    setPicks(next.sizes.map((size, i) => (picks[i] && fits(picks[i]!, size) ? picks[i] : null)));
    setActive(0);
  };
  const pick = (id: string) => {
    const next = picks.map((p, i) => (i === active ? id : p));
    setPicks(next);
    const empty = next.findIndex(p => !p);
    if (empty >= 0) setActive(empty);
  };
  const ready = picks.every(Boolean);
  const total = shape.sizes.reduce((sum, size, i) => sum + (picks[i] ? price(picks[i]!, size) : 0), 0);
  const confirm = () => {
    if (!ready) return;
    addLines(shape.sizes.map((size, i) => ({ productId: picks[i]!, quantityKey: size })));
    setDone(true);
  };
  const name = (id: string) => t(honeys.find(h => h.id === id)!.name);

  return (
    <div className={`kg-backdrop ${leaving ? 'is-leaving' : ''}`} onClick={close} inert={leaving}>
      <div dir={dir} role="dialog" aria-modal="true" aria-labelledby="kg-title" className="kg-sheet" onClick={event => event.stopPropagation()}>
        <button type="button" className="kg-close focus-ring" onClick={close} aria-label={t(text('إغلاق', 'Close'))}><X size={20} /></button>

        {done ? (
          <div className="kg-done">
            <span className="kg-done-icon" aria-hidden="true"><Check size={34} strokeWidth={3} /></span>
            <h2 id="kg-title">{t(text('تمّ! الكيلو صار بالسلة', 'Done! Your kilo is in the cart'))}</h2>
            <p className="kg-done-gift"><Gift size={20} aria-hidden="true" />{t(text('والعكبر هدية معه', 'with a free propolis'))}</p>
            <ul className="kg-done-list">{shape.sizes.map((size, i) => <li key={i}>{name(picks[i]!)} · {t(SIZE_LABEL[size])}</li>)}</ul>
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

            <p className="kg-step">{t(text('١. كيف بدك الكيلو؟', '1. How would you like your kilo?'))}</p>
            <div className="kg-shapes" role="radiogroup">
              {SHAPES.map(option => (
                <button key={option.key} type="button" role="radio" aria-checked={option.key === shape.key} className={`kg-shape focus-ring${option.key === shape.key ? ' is-on' : ''}`} onClick={() => chooseShape(option)}>
                  <span className="kg-jars" aria-hidden="true">{option.sizes.map((size, i) => <i key={i} className={`kg-jar kg-jar-${size}`} />)}</span>
                  {t(option.label)}
                </button>
              ))}
            </div>

            <p className="kg-step">{t(text('٢. اختار العسل', '2. Choose the honey'))} <span className="kg-step-size">{t(text('الأسعار لـ', 'Prices for'))} {t(SIZE_LABEL[shape.sizes[active]])}</span></p>
            {shape.sizes.length > 1 && <div className="kg-slots">
              {shape.sizes.map((size, i) => (
                <button key={i} type="button" className={`kg-slot focus-ring${i === active ? ' is-active' : ''}${picks[i] ? ' is-filled' : ''}`} onClick={() => setActive(i)}>
                  {picks[i] ? <img src={productThumbnail(picks[i]!)} alt="" /> : <span className="kg-slot-empty" aria-hidden="true">+</span>}
                  <span className="kg-slot-size">{t(SIZE_LABEL[size])}</span>
                  <span className="kg-slot-name">{picks[i] ? name(picks[i]!) : t(text('اختار', 'Pick'))}</span>
                  {picks[i] && <b className="kg-slot-price">{money(price(picks[i]!, size))}</b>}
                </button>
              ))}
            </div>}
            <div className="kg-honeys">
              {honeys.map(honey => {
                const ok = fits(honey.id, shape.sizes[active]);
                return (
                  <button key={honey.id} type="button" disabled={!ok} className={`kg-honey focus-ring${picks[active] === honey.id ? ' is-on' : ''}`} onClick={() => pick(honey.id)}>
                    <img src={productThumbnail(honey.id)} alt={t(honey.name)} loading="lazy" />
                    <span>{t(honey.name).replace(/^عسل\s+/, '')}</span>
                    {ok && <b className="kg-honey-price">{money(price(honey.id, shape.sizes[active]))}</b>}
                  </button>
                );
              })}
            </div>

            <div className="kg-foot">
              <span className="kg-total"><span>{t(text('المجموع', 'Total'))} <small>{t(text('بدون التوصيل', 'before delivery'))}</small></span> <b>{money(total)}</b></span>
              <button type="button" className="kg-cta kg-gift focus-ring" disabled={!ready} onClick={confirm}>
                <Gift size={22} aria-hidden="true" />{t(text('احصل على الهدية', 'Get the gift'))}
              </button>
              {!ready && <small className="kg-hint">{shape.sizes.length > 1 ? t(text('اختار عسل لكل نص', 'Pick a honey for each half')) : t(text('اختار العسل', 'Choose the honey'))}</small>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
