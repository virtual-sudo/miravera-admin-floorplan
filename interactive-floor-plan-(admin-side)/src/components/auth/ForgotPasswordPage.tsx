import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { resetPassword } from '../../utils/companyAuth';
import { getAuthErrorMessage, isLikelyEmailFormat, normalizeEmail } from '../../utils/authErrors';
import { AuthError as SupabaseAuthError } from '@supabase/supabase-js';
import AuthLayout, { AuthButton, AuthError, AuthField } from './AuthLayout';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const sanitizedEmail = normalizeEmail(email);
    if (!isLikelyEmailFormat(sanitizedEmail)) {
      setError('Please enter a valid company email address.');
      return;
    }
    const now = Date.now();
    if (cooldownUntil && now < cooldownUntil) {
      setError('Too many reset attempts. Please wait a moment before trying again.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(sanitizedEmail);
      setSent(true);
    } catch (err) {
      if (err instanceof SupabaseAuthError && err.code === 'over_request_rate_limit') {
        setCooldownUntil(Date.now() + 30_000);
        setError('Too many reset attempts. Please wait 30 seconds and try again.');
      } else {
        setError(getAuthErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Forgot Password" subtitle="We'll send a reset link to your email">
      {sent ? (
        <div className="text-center space-y-4">
          <p className="text-sm text-cream-muted">
            If an account exists for <strong className="text-cream">{email}</strong>, a password reset link has been sent.
          </p>
          <Link to="/login" className="text-sm text-cream hover:text-cream/80 font-medium underline-offset-4 hover:underline transition-colors">
            Back to login
          </Link>
        </div>
      ) : (
        <>
          <AuthError message={error} />
          <form onSubmit={handleSubmit} className="space-y-4">
            <AuthField
              label="Company Email"
              id="email"
              type="email"
              value={email}
              onChange={setEmail}
              required
              autoComplete="email"
            />
            <AuthButton type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </AuthButton>
          </form>
          <p className="text-center text-sm text-cream-muted mt-4">
            <Link to="/login" className="text-cream hover:text-cream/80 font-medium underline-offset-4 hover:underline transition-colors">
              Back to login
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
