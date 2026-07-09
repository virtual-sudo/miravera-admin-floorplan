import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { completeOAuthCompanyRegistration } from '../../utils/companyAuth';
import { getAuthErrorMessage } from '../../utils/authErrors';
import { getPostAuthPath } from '../../utils/authRouting';
import { isStaleAuthError } from '../../utils/sessionValidation';
import AuthLayout, { AuthButton, AuthError, AuthField } from './AuthLayout';

export default function OAuthCompletePage() {
  const navigate = useNavigate();
  const { session, company, companyStatus, loading, refreshCompany, signOut } = useAuth();
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm font-semibold text-slate-500">Loading...</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (company) {
    return <Navigate to={getPostAuthPath(true, true, companyStatus)} replace />;
  }

  const userEmail = session.user.email ?? '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await completeOAuthCompanyRegistration({ companyName, contactName, phone });
      await refreshCompany();
      navigate('/pending', { replace: true });
    } catch (err) {
      const message = getAuthErrorMessage(err);
      if (isStaleAuthError(err) || message.includes('session expired')) {
        await signOut();
        navigate('/login', { replace: true });
        return;
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Complete Registration"
      subtitle="Finish your company profile after signing in"
    >
      <p className="text-xs text-slate-500 mb-4 p-3 bg-slate-50 rounded-lg border border-slate-100">
        Signed in as <strong>{userEmail}</strong>. One company per account. Access is granted after VSPH approval.
      </p>
      <AuthError message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField label="Company Name" id="companyName" value={companyName} onChange={setCompanyName} required />
        <AuthField label="Contact Name" id="contactName" value={contactName} onChange={setContactName} required />
        <AuthField label="Phone" id="phone" type="tel" value={phone} onChange={setPhone} required />
        <AuthButton type="submit" disabled={submitting}>
          {submitting ? 'Submitting...' : 'Submit for Approval'}
        </AuthButton>
      </form>
    </AuthLayout>
  );
}
