import { useEffect, useRef, useState } from 'react';
import { text, useI18n } from '@/i18n';
import { productPath, products } from './products';
import { HoneyShelf } from './honey-shelf';
import { crawler } from './lib/crawler';
import type { Carousel } from './honey-carousel3d';
import './honey-stage.css';

/**
 * The top of the home page: the shop's honey jars in real 3D on a turntable (src/honey-carousel3d.ts), the front
 * honey's name large behind it and its kilo price underneath. Tapping the jar or its name scrolls down to that honey's
 * card in the products and highlights it (handled in App.tsx). Falls back to the flat shelf without WebGL.
 */
const ITEMS = [
  { id: 'sidr', scale: 1 }, { id: 'jarjeer', scale: 1 }, { id: 'marar', scale: 1 }, { id: 'kina', scale: 1 }, { id: 'black-seed', scale: 1 },
  { id: 'spring', scale: 1 }, { id: 'white', scale: 1 }, { id: 'citrus', scale: 1 }, { id: 'coriander-parsley', scale: 0.9 }, { id: 'nuts', scale: 0.9 },
];
const product = (id: string) => products.find(entry => entry.id === id)!;
export const showProduct = (id: string) => window.dispatchEvent(new CustomEvent('naqaa:show-product', { detail: id }));

const Chevron = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export function HoneyStage() {
  const { t, money } = useI18n();
  const stage = useRef<HTMLDivElement>(null);
  const carousel = useRef<Carousel | null>(null);
  const [front, setFront] = useState(0);
  const [flat, setFlat] = useState(crawler);

  useEffect(() => {
    let cancelled = false;
    const element = stage.current;
    if (!element) return;
    // Start after the first paint so the title and the offer never wait for three.js.
    const id = window.setTimeout(() => {
      import('./honey-carousel3d')
        .then(({ mountCarousel }) => mountCarousel(element, ITEMS, setFront, index => showProduct(ITEMS[index].id)))
        .then(result => { if (cancelled) result?.destroy(); else if (result) carousel.current = result; else setFlat(true); })
        .catch(() => { if (!cancelled) setFlat(true); });
    }, 60);
    return () => { cancelled = true; window.clearTimeout(id); carousel.current?.destroy(); carousel.current = null; };
  }, []);

  // Tell the backdrop behind the hero which honey is in front, and which way the jars turned (src/honey-backdrop.tsx).
  const lastFront = useRef(front);
  useEffect(() => {
    const count = ITEMS.length, step = (front - lastFront.current + count) % count;
    lastFront.current = front;
    const detail = { id: flat ? null : ITEMS[front].id, dir: step === 0 ? 1 : step <= count / 2 ? 1 : -1 };
    window.dispatchEvent(new CustomEvent('naqaa:front', { detail }));
  }, [front, flat]);

  // Without 3D there is no turntable to wait for: let the opening screen (public/splash.js) finish.
  useEffect(() => { if (flat) window.dispatchEvent(new Event('naqaa:jar-ready')); }, [flat]);

  if (flat) return <HoneyShelf />;
  const item = product(ITEMS[front].id);
  const name = t(item.name);
  const shortName = name.replace(/^عسل\s+/, '').replace(/\s*Honey$/, '');
  const open = () => showProduct(ITEMS[carousel.current?.front() ?? front].id);

  return (
    <div className="honey-stage">
      <span key={shortName} className="hst-word" aria-hidden="true">{shortName}</span>
      <div ref={stage} className="hst-canvas">
        <img className="hst-poster" src="/images/sidr-poster.webp" alt="" aria-hidden="true" />
      </div>
      {/* Arrows sit left and right as they point: the left one brings the jar on the left to the front. */}
      <div className="hst-caption" dir="ltr" aria-live="polite">
        <button type="button" className="hst-arrow focus-ring" aria-label={t(text('السابق', 'Previous'))} onClick={() => carousel.current?.next(-1)}><Chevron d="M15 5l-7 7 7 7" /></button>
        <a href={productPath(item.id)} className="hst-name focus-ring" onClick={event => { event.preventDefault(); open(); }}>
          <strong>{name}</strong>
          <small>{money(item.price)} {t(text('للكيلو', 'per kg'))}</small>
        </a>
        <button type="button" className="hst-arrow focus-ring" aria-label={t(text('التالي', 'Next'))} onClick={() => carousel.current?.next(1)}><Chevron d="M9 5l7 7-7 7" /></button>
      </div>
    </div>
  );
}
