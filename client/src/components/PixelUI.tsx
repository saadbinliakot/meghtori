import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface PanelProps {
  children: ReactNode;
  className?: string;
  dark?: boolean;
}

export function Panel({ children, className = '', dark = false }: PanelProps) {
  return (
    <div className={`${dark ? 'pixel-panel-dark' : 'pixel-panel'} ${className}`}>
      {children}
    </div>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'pink' | 'teal' | 'sun' | 'panel';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  pink: 'bg-pink text-night',
  teal: 'bg-teal text-night',
  sun: 'bg-sun text-night',
  panel: 'bg-panel text-ink border-edge',
};

export function Button({
  variant = 'pink',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`pixel-btn px-4 py-3 text-[11px] uppercase tracking-wider disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface BadgeProps {
  color?: 'teal' | 'sun' | 'lav' | 'green' | 'pink' | 'sky';
  children: ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<NonNullable<BadgeProps['color']>, string> = {
  teal: 'bg-teal text-night',
  sun: 'bg-sun text-night',
  lav: 'bg-lav text-night',
  green: 'bg-green text-night',
  pink: 'bg-pink text-night',
  sky: 'bg-sky text-night',
};

export function Badge({ color = 'teal', children, className = '' }: BadgeProps) {
  return (
    <span className={`pixel-badge inline-block px-2.5 py-1 text-[10px] uppercase ${BADGE_CLASSES[color]} ${className}`}>
      {children}
    </span>
  );
}
