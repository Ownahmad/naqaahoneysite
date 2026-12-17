// Small interactive buttons shared by the store and the dashboard: hold to confirm, slide to confirm, copy with
// a short "copied" state, and a bouncy switch. Each one works with the keyboard and respects reduced motion (CSS).
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronsLeft, ChevronsRight, Copy } from 'lucide-react';
import './button-effects.css';

/** A short tap of the phone's vibration motor, where the phone supports it (Android; iPhones ignore it). */
export const buzz = (pattern: number | number[] = 12) => { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } };

/** Shakes an element side to side (a wrong code or password), with a short double buzz. */
export function shakeElement(element: Element | null) {
  buzz([20, 50, 20]);
  if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  element.animate([0, -6, 6, -6, 6, -3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-in-out' });
}

/** Press and keep holding: the button fills up, and the action runs only when it is full. */
export function HoldToConfirm({ onConfirm, children, holdMs = 900, className = '', disabled, label, hint }: { onConfirm: () => void; children: ReactNode; holdMs?: number; className?: string; disabled?: boolean; label?: string; hint?: string }) {
  const [holding, setHolding] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const hintTimer = useRef<number | undefined>(undefined);
  const done = useRef(false);
  const stop = () => {
    window.clearTimeout(timer.current);
    // Let go before it filled: say how it works instead of doing nothing silently.
    if (holding && !done.current && hint) { setShowHint(true); window.clearTimeout(hintTimer.current); hintTimer.current = window.setTimeout(() => setShowHint(false), 1600); }
    setHolding(false);
  };
  const start = () => {
    if (disabled) return;
    done.current = false; setShowHint(false);
    setHolding(true);
    timer.current = window.setTimeout(() => { done.current = true; setHolding(false); buzz(30); onConfirm(); }, holdMs);
  };
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(hintTimer.current); }, []);
  const key = (event: KeyboardEvent) => { if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) { event.preventDefault(); start(); } };
  const keyUp = (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') stop(); };
  return (
    <button type="button" aria-label={label} disabled={disabled} className={`hold-confirm ${holding ? 'is-holding' : ''} ${className}`} style={{ '--hold-ms': `${holdMs}ms` } as CSSProperties}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onKeyDown={key} onKeyUp={keyUp} onContextMenu={event => event.preventDefault()}>
      <span className="hold-fill" aria-hidden="true" />
      <span className="hold-label">{children}</span>
      {showHint && <span className="hold-hint" role="status">{hint}</span>}
    </button>
  );
}

/** Drag the knob to the far end to confirm. Follows reading direction; Enter on the knob also confirms. */
export function SlideToConfirm({ onConfirm, label, dir }: { onConfirm: () => void; label: string; dir: 'rtl' | 'ltr' }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; max: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [done, setDone] = useState(false);
  const sign = dir === 'rtl' ? -1 : 1;
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    const t = track.current!, knob = event.currentTarget;
    drag.current = { x: event.clientX, max: t.clientWidth - knob.offsetWidth - 8 };
    knob.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (!drag.current) return;
    setOffset(Math.max(0, Math.min(drag.current.max, (event.clientX - drag.current.x) * sign)));
  };
  const up = () => {
    if (!drag.current) return;
    const full = offset >= drag.current.max - 4;
    drag.current = null;
    if (full) { setDone(true); buzz(30); window.setTimeout(onConfirm, 250); } else setOffset(0);
  };
  return (
    <div ref={track} className={`slide-confirm ${done ? 'is-done' : ''}`} dir={dir}>
      <span className="slide-label" style={{ opacity: Math.max(0, 1 - offset / 120) }}>{label}</span>
      <button type="button" className="slide-knob focus-ring" aria-label={label} style={{ transform: `translateX(${offset * sign}px)`, transition: drag.current ? 'none' : undefined }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={event => { if (event.key === 'Enter') { setDone(true); onConfirm(); } }}>
        {done ? <Check size={20} /> : dir === 'rtl' ? <ChevronsLeft size={20} /> : <ChevronsRight size={20} />}
      </button>
    </div>
  );
}

/** Copies text; for a moment the button says it worked, then goes back. */
export function CopyButton({ text, label, copiedLabel, className = '' }: { text: string; label: string; copiedLabel: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch {
      const area = Object.assign(document.createElement('textarea'), { value: text });
      document.body.append(area); area.select(); document.execCommand('copy'); area.remove();
    }
    buzz(); setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <button type="button" onClick={copy} className={`copy-button focus-ring ${copied ? 'is-copied' : ''} ${className}`}>
      <span key={String(copied)} className="copy-swap">{copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}{copied ? copiedLabel : label}</span>
      <span className="sr-only" role="status">{copied ? copiedLabel : ''}</span>
    </button>
  );
}

/** An on/off switch whose knob slides over with a small bounce. */
export function BouncySwitch({ on, onToggle, label, disabled }: { on: boolean; onToggle: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => { buzz(8); onToggle(); }} className={`bouncy-switch focus-ring ${on ? 'is-on' : ''}`}>
      <span className="bouncy-knob" />
    </button>
  );
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 03. Counts smoothly from the old number to the new one. A new value mid-count starts from where the count is now. */
export function useTweenedNumber(value: number, ms = 450) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value || reducedMotion()) { current.current = value; setShown(value); return; }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms), eased = 1 - Math.pow(1 - p, 3);
      current.current = from + (value - from) * eased;
      setShown(current.current);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

/** 02. A gold pill that measures the selected button in a row and glides to it. Put the ref on the row and the pill inside it. */
export function usePill<T extends HTMLElement>(active: string, ...changes: unknown[]) {
  const row = useRef<T>(null);
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const box = row.current;
    if (!box) return;
    const measure = () => {
      const el = box.querySelector<HTMLElement>(active);
      if (el) setPill({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    const watch = new ResizeObserver(measure); watch.observe(box);
    return () => watch.disconnect();
  }, [active, ...changes]);
  return [row, pill && <span className="tab-pill" aria-hidden="true" style={{ width: pill.w, height: pill.h, transform: `translate(${pill.x}px, ${pill.y}px)` }} />] as const;
}

/**
 * 14. A sheet that closes the way it came, a little faster than it opened: it stays on screen while the closing
 * animation plays, then goes. Uses a timer, not animationend, so reduced motion (no animation at all) still removes it.
 * Opening again while it is closing turns it around.
 */
export function useLeave(open: boolean, ms = 200) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => setMounted(false), reducedMotion() ? 0 : ms);
    return () => window.clearTimeout(timer);
  }, [open, ms]);
  return { mounted: open || mounted, leaving: !open && mounted };
}

/** 05. Magnetic button: leans toward the mouse a little, then springs back. Mouse only, off for reduced motion. */
export function useMagnetic<T extends HTMLElement>(strength = .3, max = 10) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches || reducedMotion()) return;
    const move = (event: globalThis.PointerEvent) => {
      const box = el.getBoundingClientRect();
      const clamp = (n: number) => Math.max(-max, Math.min(max, n));
      el.style.setProperty('--mag-x', clamp((event.clientX - box.left - box.width / 2) * strength) + 'px');
      el.style.setProperty('--mag-y', clamp((event.clientY - box.top - box.height / 2) * strength) + 'px');
    };
    const leave = () => { el.style.setProperty('--mag-x', '0px'); el.style.setProperty('--mag-y', '0px'); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [strength, max]);
  return ref;
}
