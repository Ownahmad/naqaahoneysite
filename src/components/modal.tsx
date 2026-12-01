import { type ReactNode, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '@/i18n';

/** Centered dialog (bottom sheet on phones) for sign-in, checkout and the customer's account. */
export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { dir, t, s } = useI18n();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLElement>('input, select, button[data-autofocus]')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [onClose]);
  return (
    <div dir={dir} className="nq-modal" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="nq-modal-backdrop" onClick={onClose} aria-label={t(s.close)} tabIndex={-1} />
      <div ref={panel} className={`nq-modal-panel${wide ? ' is-wide' : ''}`}>
        <div className="nq-modal-head">
          <h2>{title}</h2>
          <button type="button" className="nq-icon-button focus-ring" onClick={onClose} aria-label={t(s.close)}><X size={20} /></button>
        </div>
        <div className="nq-modal-body">{children}</div>
      </div>
    </div>
  );
}
