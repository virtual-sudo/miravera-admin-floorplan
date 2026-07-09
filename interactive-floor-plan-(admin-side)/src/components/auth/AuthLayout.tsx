import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import { Building } from 'lucide-react';
import { LuxuryCard } from '../ui/LuxuryCard';
import { LuxuryButton } from '../ui/LuxuryButton';
import { LuxuryInput } from '../ui/LuxuryInput';
import { fadeUp } from '../../motion/variants';

export default function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-screen bg-ink flex items-center justify-center p-4 overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 60% at 50% 0%, color-mix(in srgb, #fff5e3 8%, transparent), transparent)',
        }}
      />
      <div className="relative w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-ink-border bg-ink-elevated text-cream mb-4">
            <Building className="w-6 h-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cream-muted mb-2">
            Admin Portal
          </p>
          <h1 className="font-display text-4xl font-semibold text-cream tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-cream-muted mt-2">{subtitle}</p>
        </div>
        <m.div variants={fadeUp} initial="hidden" animate="visible">
          <LuxuryCard>{children}</LuxuryCard>
        </m.div>
        <p className="text-center text-xs text-cream-muted/60 mt-6">
          VSPH Interactive Floor Plan — Internal Management
        </p>
      </div>
    </div>
  );
}

export function AuthField({
  label,
  id,
  type = 'text',
  value,
  onChange,
  required,
  autoComplete,
}: {
  label: string;
  id: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <LuxuryInput
      label={label}
      id={id}
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      required={required}
      autoComplete={autoComplete}
    />
  );
}

export function AuthButton({
  children,
  type = 'button',
  disabled,
  onClick,
}: {
  children: ReactNode;
  type?: 'button' | 'submit';
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <LuxuryButton type={type} disabled={disabled} onClick={onClick} fullWidth variant="primary">
      {children}
    </LuxuryButton>
  );
}

export function AuthLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="text-sm text-cream hover:text-cream/80 font-medium underline-offset-4 hover:underline transition-colors"
    >
      {children}
    </Link>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="mb-4 p-3 bg-red-950/40 border border-red-400/30 rounded-xl text-sm text-red-300">
      {message}
    </div>
  );
}
