import { useEffect, useState, type CSSProperties } from 'react';
import { text, useI18n } from '@/i18n';
import { productPath, products } from './products';
import { offerRunning } from './year-end-offer';
import './honey-shelf.css';

/**
 * The top of the home page. On entry every honey passes by quickly, one after another, its name large behind the
 * jar; then all the jars land on two shop shelves, with the propolis tagged "free" (the year-end offer: a propolis
 * with every kilo). Each jar on the shelf opens its product page. About 2.3 s in all; skipped for reduced motion.
 */
const TOP = ['sidr', 'jarjeer', 'marar', 'kina', 'black-seed'];
const BOTTOM = ['spring', 'white', 'citrus', 'coriander-parsley', 'nuts'];
const PASS = [...TOP, ...BOTTOM];
const STEP_MS = 170;
const image = (id: string) => `/images/builder/${id}.webp`;
const product = (id: string) => products.find(entry => entry.id === id)!;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HoneyShelf() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'pass' | 'shelf'>(() => reducedMotion() ? 'shelf' : 'pass');
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (phase !== 'pass') return;
    const last = index === PASS.length - 1;
    const id = window.setTimeout(() => last ? setPhase('shelf') : setIndex(index + 1), last ? 320 : STEP_MS);
    return () => window.clearTimeout(id);
  }, [index, phase]);

  const shortName = (id: string) => t(product(id).name).replace(/^عسل\s+/, '').replace(/\s*Honey$/, '');
  const jar = (id: string, order: number) => (
    <a key={id} href={productPath(id)} className="hs-item focus-ring" style={{ '--d': order } as CSSProperties} aria-label={t(product(id).name)}>
      <img src={image(id)} alt="" decoding="async" />
    </a>
  );

  return (
    <div className={`honey-shelf is-${phase}`}>
      <div className="hs-pass" aria-hidden="true">
        <span key={`w${index}`} className="hs-word">{shortName(PASS[index])}</span>
        <img key={`j${index}`} className="hs-pass-jar" src={image(PASS[index])} alt="" />
      </div>
      <div className="hs-shelves">
        <div className="hs-row">{TOP.map((id, order) => jar(id, order))}</div>
        <div className="hs-row">
          {BOTTOM.map((id, order) => jar(id, TOP.length + order))}
          {offerRunning() && (
            <a href={productPath('propolis-powder')} className="hs-item hs-gift focus-ring" style={{ '--d': PASS.length } as CSSProperties} aria-label={t(text('عكبر هدية مع كل كيلو عسل', 'Free propolis with every kilo of honey'))}>
              <img src={image('propolis-powder')} alt="" decoding="async" />
              <span className="gift-tag" aria-hidden="true">{t(text('هدية', 'Free'))}</span>
            </a>
          )}
        </div>
      </div>
      {/* Preload every jar so the fast pass never waits on a picture. */}
      <span hidden>{PASS.map(id => <img key={id} src={image(id)} alt="" />)}</span>
    </div>
  );
}
