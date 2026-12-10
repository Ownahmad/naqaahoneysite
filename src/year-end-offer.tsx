import { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { text, useI18n } from '@/i18n';
import './year-end-offer.css';

/** The year-end offer ends at midnight Amman time (UTC+3) as 2027 starts. After that the tag hides itself. */
export const OFFER_END = Date.parse('2027-01-01T00:00:00+03:00');
export const offerRunning = (now = Date.now()) => now < OFFER_END;

function useCountdown(end: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, end - now);
  return {
    done: left === 0,
    days: Math.floor(left / 86_400_000),
    hours: Math.floor(left / 3_600_000) % 24,
    minutes: Math.floor(left / 60_000) % 60,
    seconds: Math.floor(left / 1000) % 60,
  };
}

const Unit = ({ value, label }: { value: number; label: string }) => (
  <span className="cd-unit"><b>{String(value).padStart(2, '0')}</b><small>{label}</small></span>
);

/** The offer as a paper price tag from the shop: the deal in words, the days left in red and the clock, then
 *  "order now", which opens the kilo picker (src/kilo-gift.tsx). */
export function YearEndOffer({ onOrder }: { onOrder: () => void }) {
  const { t } = useI18n();
  const left = useCountdown(OFFER_END);
  if (left.done) return null;
  return (
    <div className="year-offer" role="group" aria-label={t(text('عرض نهاية السنة: مع كل كيلو عسل هدية عكبر، لحد نهاية السنة', 'Year-end offer: a free propolis with every kilo of honey, until the end of the year'))}>
      <span className="year-offer-head">
        <small>{t(text('عرض نهاية السنة', 'Year-end offer'))}</small>
        <strong>{t(text('مع كل كيلو عسل هدية عكبر', 'A free propolis with every kilo of honey'))}</strong>
      </span>
      <span className="year-offer-clock" aria-hidden="true">
        <span className="cd-days"><b>{left.days}</b>{t(text('يوم', 'days'))}</span>
        <span className="cd-time">
          <Unit value={left.hours} label={t(text('ساعة', 'hr'))} /><i>:</i>
          <Unit value={left.minutes} label={t(text('دقيقة', 'min'))} /><i>:</i>
          <Unit value={left.seconds} label={t(text('ثانية', 'sec'))} />
        </span>
      </span>
      <button type="button" className="year-offer-order focus-ring" onClick={onOrder}><Gift size={20} aria-hidden="true" />{t(text('اطلب الآن', 'Order now'))}</button>
    </div>
  );
}
