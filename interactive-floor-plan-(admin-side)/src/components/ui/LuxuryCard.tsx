import type { HTMLAttributes, ReactNode } from 'react';

interface LuxuryCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padding?: 'sm' | 'md' | 'lg';
  className?: string;
}

const paddingClasses = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export function LuxuryCard({
  children,
  padding = 'md',
  className = '',
  ...props
}: LuxuryCardProps) {
  return (
    <div
      className={[
        'rounded-2xl border border-ink-border bg-ink-elevated',
        paddingClasses[padding],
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
