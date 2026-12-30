import { useEffect, useState } from 'react';
import { Check, ShoppingCart } from 'lucide-react';
import { text, useI18n } from '@/i18n';
import { buzz } from './button-effects';
import { productPath, products, sizePrice } from './products';
import './honeycomb.css';

const comb = products.find(product => product.id === 'honeycomb')!;

/** Honeycomb, right under the hero: the shop's own poster edge to edge, with its sizes and the cart button beside it. */
export function Honeycomb({ onAdd }: { onAdd: (productId: string, quantityKey: string) => void }) {
  const { t, s, money, dir } = useI18n();
  const [key, setKey] = useState(comb.quantities[0].key);
  // The button turns into a check for a moment, like on the product cards.
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(0), 1300);
    return () => window.clearTimeout(timer);
  }, [added]);

  return (
    <section id="honeycomb" dir={dir} aria-labelledby="comb-title" className="comb">
      <a href={productPath(comb.id)} className="comb-photo" tabIndex={-1} aria-hidden="true">
        <picture>
          <source media="(max-width: 767px)" srcSet="/images/honeycomb-m.webp" width="800" height="639" />
          <img src="/images/honeycomb-band.webp" width="1024" height="818" alt="" loading="lazy" decoding="async" />
        </picture>
      </a>
      <div className="comb-body">
        <h2 id="comb-title"><a href={productPath(comb.id)} className="focus-ring">{t(comb.name)}</a></h2>
        <p>{t(text('من الخلية إلى سفرتكم، بدون أي تدخّل.', 'From the hive to your table, just as the bees made it.'))}</p>
        <div className="comb-sizes" role="group" aria-label={`${t(s.selectQuantity)} ${t(comb.name)}`}>
          {comb.quantities.map(size => (
            <button key={size.key} type="button" aria-pressed={size.key === key} className="focus-ring" onClick={() => { if (size.key !== key) buzz(8); setKey(size.key); }}>
              <span dir="ltr">{t(size.label)}</span><strong>{money(sizePrice(comb, size))}</strong>
            </button>
          ))}
        </div>
        <button type="button" className={`honey-button comb-add focus-ring ${added ? 'btn-done' : ''}`} onClick={() => { onAdd(comb.id, key); setAdded(n => n + 1); buzz(); }}>
          {added ? <>{t(text('انضاف للسلة', 'Added'))} <Check size={18} className="btn-check" aria-hidden="true" /></> : <>{t(s.addCart)} <ShoppingCart size={18} aria-hidden="true" /></>}
        </button>
      </div>
    </section>
  );
}
