import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { BRAND_THEME, type HoneyTheme, THEMES, particleArt } from './honey-backdrop-art';
import { BACKDROP_PREVIEW } from './honey-backdrop-preview';
import './honey-backdrop.css';

/**
 * The scene behind the whole top of the home page. It follows the honey at the front of the 3D turntable
 * (HoneyStage sends `naqaa:front`): the hero takes on that honey's colours and its scene (a generated photo inspired
 * by the honey's poster: citrus grove, sidr trees and honeycomb, arugula flowers, marar thistles) slides in from the
 * side the jars turn towards, with a slow push-in and mouse depth. Plain DOM on the compositor: no extra WebGL.
 * Reduced motion: a plain crossfade.
 */
export type FrontDetail = { id: string | null; dir: number };
type Scene = { id: string | null; key: number; dir: number; out: boolean };

const PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const h = (x: number) => { const s = Math.sin(x * 12.9898 + i * 78.233) * 43758.5453; return s - Math.floor(s); };
  return { left: h(1) * 100, delay: -h(2) * 14, dur: 10 + h(3) * 8, size: 9 + h(4) * 10, drift: (h(5) - 0.5) * 160, spin: (h(6) - 0.5) * 720 };
});

const ORDER = Object.keys(THEMES); // same order as the turntable
const PHONE = '(max-width: 899px)';
const backdropUrl = (id: string) => `/images/backdrops/${id}${window.matchMedia(PHONE).matches ? '-m' : '-1600'}.webp`;
const warmed = new Set<string>([ORDER[0]]); // the first one is preloaded in index.html
/** Fetch the next honeys' pictures ahead of time, so the scene is already there when the turntable reaches them. */
function warm(id: string | null, ahead = 2) {
  const at = id ? ORDER.indexOf(id) : -1;
  if (at < 0) return;
  for (let step = 1; step <= ahead; step++) {
    const next = ORDER[(at + step) % ORDER.length];
    if (!THEMES[next]?.image || warmed.has(next)) continue;
    warmed.add(next);
    const img = new Image();
    img.decoding = 'async';
    img.src = backdropUrl(next);
  }
}

function SceneView({ scene }: { scene: Scene }) {
  const [loaded, setLoaded] = useState(false);
  const theme: HoneyTheme = (scene.id && THEMES[scene.id]) || BRAND_THEME;
  const style = { '--dir': scene.dir || 1, '--glow': theme.glow, '--deep': theme.deep } as CSSProperties;
  // While the turntable spins through every honey, only the small preview shows: the full picture is fetched once a
  // honey stays in front (or at once if it is already here), so the spin never clogs a slow line.
  const [settled, setSettled] = useState(scene.key === 0 || (!!scene.id && warmed.has(scene.id)));
  useEffect(() => {
    if (settled) return;
    const timer = window.setTimeout(() => { if (scene.id) warmed.add(scene.id); setSettled(true); }, 320);
    return () => window.clearTimeout(timer);
  }, [settled, scene.id]);
  const base = scene.id ? `/images/backdrops/${scene.id}` : '';
  return (
    <div className={`hb-scene ${scene.out ? 'is-out' : 'is-in'}${theme.image ? ' has-image' : ''}`} style={style}>
      <div className="hb-tint" />
      {theme.image
        ? <div className={`hb-layer hb-scene-photo${loaded ? ' is-loaded' : ''}`} style={{ '--depth': 0.6 } as CSSProperties}>
            {/* a tiny blurred copy shows at once; the real picture fades in over it when it has arrived */}
            <picture aria-hidden="true">
              <source media={PHONE} srcSet={BACKDROP_PREVIEW[scene.id!]?.m} />
              <img className="hb-bg hb-pv" src={BACKDROP_PREVIEW[scene.id!]?.d} alt="" />
            </picture>
            {settled && <picture>
              <source media={PHONE} srcSet={`${base}-m.webp`} />
              <img className="hb-bg hb-real" src={`${base}-1600.webp`} alt="" decoding="async" fetchPriority="high" ref={img => { if (img?.complete && img.naturalWidth) setLoaded(true); }} onLoad={() => setLoaded(true)} />
            </picture>}
          </div>
        : theme.photo && <div className="hb-layer hb-far" style={{ '--depth': 0.35 } as CSSProperties}><img className="hb-photo" src={theme.photo} alt="" decoding="async" /></div>}
      <div className="hb-particles" aria-hidden="true">
        {PARTICLES.map((p, i) => (
          <span key={i} className="hb-p" style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, '--dx': `${p.drift}px`, '--rot': `${p.spin}deg` } as CSSProperties}>
            <svg viewBox="0 0 20 20" dangerouslySetInnerHTML={{ __html: particleArt(theme.particle, theme.pcol[i % theme.pcol.length]) }} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function HoneyBackdrop() {
  const root = useRef<HTMLDivElement>(null);
  // Start on the honey the turntable starts on, so its picture (preloaded in index.html) shows before three.js is ready.
  const [scenes, setScenes] = useState<Scene[]>([{ id: ORDER[0], key: 0, dir: 1, out: false }]);
  const keyRef = useRef(1);

  // Follow the turntable; wait a beat so a fast swipe through several jars changes the scene once.
  useEffect(() => {
    let timer = 0, warmTimer = 0;
    const onFront = (event: Event) => {
      const { id, dir } = (event as CustomEvent<FrontDetail>).detail;
      window.clearTimeout(timer);
      window.clearTimeout(warmTimer);
      warmTimer = window.setTimeout(() => warm(id), 700);
      timer = window.setTimeout(() => setScenes(list => {
        const current = list[list.length - 1];
        if (current && current.id === id && !current.out) return list;
        return [...list.filter(s => !s.out).map(s => ({ ...s, out: true, dir: dir || 1 })), { id, key: keyRef.current++, dir: dir || 1, out: false }];
      }), 140);
    };
    window.addEventListener('naqaa:front', onFront);
    return () => { window.removeEventListener('naqaa:front', onFront); window.clearTimeout(timer); window.clearTimeout(warmTimer); };
  }, []);

  // Drop scenes once they have faded out.
  useEffect(() => {
    if (!scenes.some(s => s.out)) return;
    const id = window.setTimeout(() => setScenes(list => list.filter(s => !s.out)), 800);
    return () => window.clearTimeout(id);
  }, [scenes]);

  // Place the plants around the turntable, wherever the layout puts it.
  useEffect(() => {
    const element = root.current, hero = element?.parentElement;
    if (!element || !hero) return;
    const place = () => {
      const stage = hero.querySelector('.honey-stage');
      const h = hero.getBoundingClientRect();
      const s = stage?.getBoundingClientRect() ?? new DOMRect(0, h.height * 0.2, h.width, h.height * 0.4);
      const top = stage ? s.top - h.top : s.top, left = stage ? s.left - h.left : s.left;
      element.style.setProperty('--st', `${Math.round(top)}px`);
      element.style.setProperty('--sh', `${Math.round(s.height)}px`);
      element.style.setProperty('--sl', `${Math.round(left)}px`);
      element.style.setProperty('--sw', `${Math.round(s.width)}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(hero);
    const stage = hero.querySelector('.honey-stage');
    if (stage) observer.observe(stage);
    // Gentle depth on a mouse: nearer layers move further.
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = hero.getBoundingClientRect();
        element.style.setProperty('--px', ((event.clientX - r.left) / r.width * 2 - 1).toFixed(3));
        element.style.setProperty('--py', ((event.clientY - r.top) / r.height * 2 - 1).toFixed(3));
      });
    };
    hero.addEventListener('pointermove', onMove);
    return () => { observer.disconnect(); hero.removeEventListener('pointermove', onMove); cancelAnimationFrame(frame); };
  }, []);

  return (
    <div ref={root} className="honey-backdrop" aria-hidden="true">
      {scenes.map(scene => <SceneView key={scene.key} scene={scene} />)}
      <div className="hb-scrim" />
    </div>
  );
}
