import { useEffect, useRef, useState } from 'react';
import { text, useI18n } from '@/i18n';
import './intro-splash.css';

// The 5-second brand intro (marketing/naqaa-intro-5s.mp4, web copy in public/videos/) played once per visit
// on the home page. It starts on a picture of this very page, so when it fades out the real page is underneath.
// Skipped for reduced motion and data saver, and dismissed at once if the browser refuses to autoplay.
const SEEN_KEY = 'naqaa-intro-seen';

function shouldShow() {
  if (typeof window === 'undefined' || window.location.pathname !== '/') return false;
  if (new URLSearchParams(window.location.search).has('intro')) return true; // ?intro forces it, for checking
  try { if (sessionStorage.getItem(SEEN_KEY)) return false; } catch { /* storage blocked: still show */ }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  return true;
}

export function IntroSplash() {
  const { t } = useI18n();
  const [state, setState] = useState<'off' | 'on' | 'leaving'>(() => (shouldShow() ? 'on' : 'off'));
  const video = useRef<HTMLVideoElement>(null);

  const leave = () => setState(s => (s === 'on' ? 'leaving' : s));

  useEffect(() => {
    if (state === 'off') return;
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
    document.documentElement.classList.add('intro-splash-open');
    if (state === 'leaving') {
      const id = window.setTimeout(() => setState('off'), 550);
      return () => window.clearTimeout(id);
    }
    video.current?.play().catch(leave);
    const safety = window.setTimeout(leave, 9000);
    return () => window.clearTimeout(safety);
  }, [state]);

  useEffect(() => {
    if (state === 'off') document.documentElement.classList.remove('intro-splash-open');
  }, [state]);

  if (state === 'off') return null;
  return (
    <div className={`intro-splash${state === 'leaving' ? ' is-leaving' : ''}`} role="presentation">
      <video
        ref={video}
        className="intro-splash-video"
        src="/videos/naqaa-intro.mp4"
        muted
        playsInline
        autoPlay
        preload="auto"
        onEnded={leave}
        onError={leave}
        aria-hidden="true"
      />
      <button type="button" className="intro-splash-skip focus-ring" onClick={leave}>
        {t(text('تخطّي', 'Skip'))}
      </button>
    </div>
  );
}
