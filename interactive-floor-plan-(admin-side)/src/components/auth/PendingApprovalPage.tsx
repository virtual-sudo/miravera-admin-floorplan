import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { subscribeToCompanyStatus } from '../../utils/supabaseRealtime';
import AuthLayout, { AuthButton } from './AuthLayout';

export default function PendingApprovalPage() {
  const navigate = useNavigate();
  const { company, companyId, refreshCompany, signOut } = useAuth();

  useEffect(() => {
    if (!companyId) return;

    const subscription = subscribeToCompanyStatus(companyId, async (payload) => {
      const status = payload.new?.status;
      if (status === 'approved' || status === 'rejected') {
        await refreshCompany();
        navigate(status === 'approved' ? '/' : '/rejected', { replace: true });
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [companyId, navigate, refreshCompany]);

  return (
    <AuthLayout title="Pending Approval" subtitle="Your registration is being reviewed">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full border border-amber-400/30 bg-amber-950/30 text-amber-300">
          <Clock className="w-7 h-7" />
        </div>
        <p className="text-sm text-cream-muted">
          Thank you, <strong className="text-cream">{company?.company_name ?? 'your company'}</strong>. VSPH is reviewing your
          registration. You will receive an email when your registration is approved or rejected.
        </p>
        <p className="text-xs text-cream-muted/70">
          This page will update automatically when your status changes. This usually takes 1–2 business days.
        </p>
        <AuthButton onClick={() => signOut()}>Sign Out</AuthButton>
      </div>
    </AuthLayout>
  );
}
