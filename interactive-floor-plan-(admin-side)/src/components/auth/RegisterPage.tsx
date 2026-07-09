import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { registerCompany } from '../../utils/companyAuth';
import { getAuthErrorMessage, isLikelyEmailFormat, normalizeEmail } from '../../utils/authErrors';
import { getPostAuthPath } from '../../utils/authRouting';
import { AuthError as SupabaseAuthError } from '@supabase/supabase-js';
import AuthLayout, { AuthButton, AuthError, AuthField } from './AuthLayout';
import { LuxuryButton } from '../ui/LuxuryButton';
import OAuthButtons, { AuthDivider } from './OAuthButtons';

export default function RegisterPage() {
  const { session, company, companyStatus, loading } = useAuth();
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);

  if (!loading && session) {
    return <Navigate to={getPostAuthPath(true, Boolean(company), companyStatus)} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    const sanitizedEmail = normalizeEmail(email);
    if (!isLikelyEmailFormat(sanitizedEmail)) {
      setError('Please enter a valid company email address.');
      return;
    }

    const now = Date.now();
    if (cooldownUntil && now < cooldownUntil) {
      setError('Too many attempts. Please wait a moment before trying again.');
      return;
    }

    setSubmitting(true);
    try {
      const { session } = await registerCompany({
        companyName,
        contactName,
        email: sanitizedEmail,
        phone,
        password,
      });
      setHasSession(Boolean(session));
      setSuccess(true);
    } catch (err) {
      if (err instanceof SupabaseAuthError && err.code === 'over_request_rate_limit') {
        setCooldownUntil(Date.now() + 30_000);
        setError('Too many registration attempts. Please wait 30 seconds and try again.');
      } else {
        setError(getAuthErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <AuthLayout title="Registration Submitted" subtitle="Your application is under review">
        <div className="text-center space-y-4">
          <p className="text-sm text-cream-muted">
            {hasSession
              ? 'Your company has been registered. Access will be granted after VSPH approval.'
              : 'Your company has been registered. Please check your email to confirm your account, then sign in to track your application status.'}
          </p>
          {hasSession ? (
            <Link to="/pending">
              <LuxuryButton fullWidth variant="primary">
                Continue
              </LuxuryButton>
            </Link>
          ) : (
            <Link to="/login">
              <LuxuryButton fullWidth variant="primary">
                Go to Sign In
              </LuxuryButton>
            </Link>
          )}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Register Company" subtitle="One login per company">
      <p className="text-xs text-cream-muted mb-4 p-3 bg-ink rounded-xl border border-ink-border">
        One login per company. Access is granted after VSPH approval.
      </p>
      <OAuthButtons />
      <AuthDivider />
      <AuthError message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField label="Company Name" id="companyName" value={companyName} onChange={setCompanyName} required />
        <AuthField label="Contact Name" id="contactName" value={contactName} onChange={setContactName} required />
        <AuthField label="Company Email" id="email" type="email" value={email} onChange={setEmail} required autoComplete="email" />
        <AuthField label="Phone" id="phone" type="tel" value={phone} onChange={setPhone} required />
        <AuthField label="Password" id="password" type="password" value={password} onChange={setPassword} required autoComplete="new-password" />
        <AuthField label="Confirm Password" id="confirmPassword" type="password" value={confirmPassword} onChange={setConfirmPassword} required autoComplete="new-password" />
        <AuthButton type="submit" disabled={submitting}>
          {submitting ? 'Registering...' : 'Register Company'}
        </AuthButton>
      </form>
      <p className="text-center text-sm text-cream-muted mt-4">
        Already registered?{' '}
        <Link to="/login" className="text-cream hover:text-cream/80 font-medium underline-offset-4 hover:underline transition-colors">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
