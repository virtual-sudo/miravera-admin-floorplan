import { forwardRef, type InputHTMLAttributes } from 'react';

interface LuxuryInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const LuxuryInput = forwardRef<HTMLInputElement, LuxuryInputProps>(
  function LuxuryInput({ label, error, className = '', id, ...props }, ref) {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-cream-muted"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={[
            'w-full rounded-xl border border-ink-border bg-ink px-4 py-2.5',
            'text-cream placeholder:text-cream-muted/60',
            'transition-colors duration-200',
            'focus:border-cream/30 focus:outline-none focus:ring-2 focus:ring-cream/20',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error ? 'border-red-400/50' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...props}
        />
        {error && <p className="text-sm text-red-400/90">{error}</p>}
      </div>
    );
  },
);
