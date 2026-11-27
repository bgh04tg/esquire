import { ReactNode, useEffect } from 'react';
import { CHAIN_BY_ID, ChainId } from '../engine/constants';

export function Btn({
  children,
  onClick,
  variant = 'primary',
  disabled,
  className = '',
  title,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'soft' | 'danger';
  disabled?: boolean;
  className?: string;
  title?: string;
  type?: 'button' | 'submit';
}) {
  const v = {
    primary: 'bg-gold-400 text-ink-950 hover:bg-gold-300 font-semibold shadow-[0_6px_20px_-8px_rgba(234,198,107,.6)]',
    soft: 'bg-ink-700 text-slate-100 hover:bg-ink-600',
    ghost: 'bg-transparent text-slate-300 hover:bg-ink-800 border border-ink-600',
    danger: 'bg-rose-500/90 text-white hover:bg-rose-500',
  }[variant];
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 rounded-xl px-4 text-sm transition disabled:opacity-40 ${v} ${className}`}
    >
      {children}
    </button>
  );
}

export function ChainChip({ chain, size = 'md', dim }: { chain: ChainId; size?: 'sm' | 'md'; dim?: boolean }) {
  const c = CHAIN_BY_ID[chain];
  const s = size === 'sm' ? 'h-5 w-5 text-[10px]' : 'h-7 w-7 text-xs';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-bold text-white ${s} ${dim ? 'opacity-35' : ''}`}
      style={{ background: c.color }}
      aria-hidden
    >
      {c.initial}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose?: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open || !onClose) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className={`sheet-up sm:pop-in safe-bottom max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-ink-700 bg-ink-900 shadow-2xl sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} scroll-thin`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-ink-700 bg-ink-900/95 px-5 py-4 backdrop-blur">
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="h-9 w-9 rounded-lg text-xl text-slate-400 hover:bg-ink-800" aria-label="닫기">
              ×
            </button>
          )}
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function Stepper({
  value,
  min = 0,
  max,
  onChange,
  step = 1,
  label,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (n: number) => void;
  step?: number;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <button
        className="h-10 w-10 rounded-lg bg-ink-700 text-lg font-bold hover:bg-ink-600 disabled:opacity-30"
        disabled={value - step < min}
        onClick={() => onChange(value - step)}
        aria-label={`${label} 줄이기`}
      >
        −
      </button>
      <span className="w-8 text-center font-semibold tabular-nums">{value}</span>
      <button
        className="h-10 w-10 rounded-lg bg-ink-700 text-lg font-bold hover:bg-ink-600 disabled:opacity-30"
        disabled={value + step > max}
        onClick={() => onChange(value + step)}
        aria-label={`${label} 늘리기`}
      >
        +
      </button>
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${small ? 'text-base' : 'text-2xl'}`}>
      <svg viewBox="0 0 32 32" className={small ? 'h-6 w-6' : 'h-9 w-9'} aria-hidden>
        <rect x="3" y="14" width="7" height="15" rx="1.5" fill="#d4a843" />
        <rect x="12.5" y="5" width="7" height="24" rx="1.5" fill="#eac66b" />
        <rect x="22" y="10" width="7" height="19" rx="1.5" fill="#d4a843" />
        <rect x="14.5" y="8" width="3" height="3" fill="#0c1324" />
        <rect x="14.5" y="14" width="3" height="3" fill="#0c1324" />
      </svg>
      <span>
        에스콰이어
        {!small && <span className="ml-2 align-middle text-xs font-normal tracking-[0.3em] text-gold-400">ESQUIRE</span>}
      </span>
    </span>
  );
}
