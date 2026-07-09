import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { CompanyStatus } from '../../types';

interface ProtectedRouteProps {
  children: ReactNode;
  requireStatus?: CompanyStatus;
}

function statusRedirect(status: CompanyStatus | null): string | null {
  if (status === 'pending') return '/pending';
  if (status === 'rejected') return '/rejected';
  if (status === 'approved') return null;
  return '/login';
}

export default function ProtectedRoute({ children, requireStatus }: ProtectedRouteProps) {
  const { session, company, companyStatus, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm font-semibold text-slate-500">Loading...</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!company) {
    return <Navigate to="/register/complete" replace />;
  }

  if (requireStatus) {
    if (companyStatus !== requireStatus) {
      const redirect = statusRedirect(companyStatus);
      if (redirect) return <Navigate to={redirect} replace />;
    }
    return <>{children}</>;
  }

  const redirect = statusRedirect(companyStatus);
  if (redirect) return <Navigate to={redirect} replace />;

  return <>{children}</>;
}
