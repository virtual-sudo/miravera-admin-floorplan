import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'ghost' | 'outline';

interface LuxuryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * Make common HTML props explicit so TS doesn't lose them across
   * the UI wrapper types.
   */
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
  onClick?: (...args: any[]) => void;

  /**
   * `key` is special in React, but some TS setups still validate it
   * as a normal prop for custom components.
   */
  key?: string | number;

  variant?: Variant;
  children: ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-cream text-ink hover:bg-cream/90 border border-cream/20',
  ghost:
    'bg-transparent text-cream hover:bg-cream/10 border border-transparent',
  outline:
    'bg-transparent text-cream border border-ink-border hover:bg-cream/8 hover:border-cream/30',
};

export function LuxuryButton({
  variant = 'primary',
  children,
  fullWidth = false,
  className = '',
  disabled,
  ...props
}: LuxuryButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5',
        'text-sm font-medium tracking-wide transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/40 focus-visible:ring-offset-2 focus-visible:ring-offset-ink',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variantClasses[variant],
        fullWidth ? 'w-full' : '',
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
