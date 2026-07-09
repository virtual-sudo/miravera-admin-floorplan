import { XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import AuthLayout, { AuthButton } from './AuthLayout';

export default function RejectedPage() {
  const { company, signOut } = useAuth();

  return (
    <AuthLayout title="Registration Not Approved" subtitle="Your company application was not approved">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full border border-red-400/30 bg-red-950/30 text-red-300">
          <XCircle className="w-7 h-7" />
        </div>
        <p className="text-sm text-cream-muted">
          The registration for <strong className="text-cream">{company?.company_name ?? 'your company'}</strong> was not approved.
          Please contact VSPH for more information.
        </p>
        <AuthButton onClick={() => signOut()}>Sign Out</AuthButton>
      </div>
    </AuthLayout>
  );
}
