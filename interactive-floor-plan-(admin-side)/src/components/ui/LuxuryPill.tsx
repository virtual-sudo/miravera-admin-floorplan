import type { HTMLAttributes, ReactNode } from 'react';

interface LuxuryPillProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
}

export function LuxuryPill({ children, className = '', ...props }: LuxuryPillProps) {
  return (
    <div
      className={[
        'inline-flex items-center gap-1 rounded-full border border-ink-border bg-ink-elevated/90 p-1 backdrop-blur-sm',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}

interface LuxuryPillItemProps extends HTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: ReactNode;
  className?: string;
}

export function LuxuryPillItem({
  active = false,
  children,
  className = '',
  ...props
}: LuxuryPillItemProps) {
  return (
    <button
      type="button"
      className={[
        'rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/30',
        active
          ? 'bg-cream text-ink'
          : 'text-cream-muted hover:bg-cream/10 hover:text-cream',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}
