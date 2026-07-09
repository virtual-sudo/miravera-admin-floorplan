import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { signInCompany, fetchCompanyForUser } from '../../utils/companyAuth';
import { getPostAuthPath } from '../../utils/authRouting';
import { getAuthErrorMessage, isLikelyEmailFormat, normalizeEmail } from '../../utils/authErrors';
import { isStaleAuthError } from '../../utils/sessionValidation';
import { AuthError as SupabaseAuthError } from '@supabase/supabase-js';
import AuthLayout, { AuthButton, AuthError, AuthField } from './AuthLayout';
import OAuthButtons, { AuthDivider } from './OAuthButtons';

export default function LoginPage() {
  const navigate = useNavigate();
  const { session, company, companyStatus, loading, refreshCompany } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);

  if (!loading && session) {
    return <Navigate to={getPostAuthPath(true, Boolean(company), companyStatus)} replace />;
  }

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
      setError('Too many sign-in attempts. Please wait a moment before trying again.');
      return;
    }
    setSubmitting(true);
    try {
      const { user } = await signInCompany(sanitizedEmail, password);
      if (!user?.id) throw new Error('Login failed');

      const company = await fetchCompanyForUser(user.id);
      await refreshCompany();
      navigate(getPostAuthPath(true, Boolean(company), company?.status ?? null));
    } catch (err) {
      if (isStaleAuthError(err)) {
        setError('Your session expired. Please sign in again.');
      } else {
        if (err instanceof SupabaseAuthError && err.code === 'over_request_rate_limit') {
          setCooldownUntil(Date.now() + 30_000);
          setError('Too many sign-in attempts. Please wait 30 seconds and try again.');
        } else {
          setError(getAuthErrorMessage(err));
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Company Login" subtitle="Sign in with email or Google">
      <OAuthButtons />
      <AuthDivider />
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
        <AuthField
          label="Password"
          id="password"
          type="password"
          value={password}
          onChange={setPassword}
          required
          autoComplete="current-password"
        />
        <div className="text-right">
          <Link to="/forgot-password" className="text-xs text-cream-muted hover:text-cream transition-colors">
            Forgot password?
          </Link>
        </div>
        <AuthButton type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </AuthButton>
      </form>
      <p className="text-center text-sm text-cream-muted mt-4">
        No account?{' '}
        <Link to="/register" className="text-cream hover:text-cream/80 font-medium underline-offset-4 hover:underline transition-colors">
          Register your company
        </Link>
      </p>
    </AuthLayout>
  );
}
