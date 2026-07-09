import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { getPostAuthPath } from './utils/authRouting';
import App from './App';
import LoginPage from './components/auth/LoginPage';
import RegisterPage from './components/auth/RegisterPage';
import ForgotPasswordPage from './components/auth/ForgotPasswordPage';
import PendingApprovalPage from './components/auth/PendingApprovalPage';
import RejectedPage from './components/auth/RejectedPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AuthCallbackPage from './components/auth/AuthCallbackPage';
import OAuthCompletePage from './components/auth/OAuthCompletePage';

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { session, company, companyStatus, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm font-semibold text-slate-500">Loading...</div>
      </div>
    );
  }

  if (session) {
    return <Navigate to={getPostAuthPath(true, Boolean(company), companyStatus)} replace />;
  }

  return <>{children}</>;
}

function OAuthCompleteRoute({ children }: { children: ReactNode }) {
  const { session, company, companyStatus, loading } = useAuth();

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

  return <>{children}</>;
}

export default function AuthRouter() {
  return (
    <Routes>
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route
        path="/register/complete"
        element={
          <OAuthCompleteRoute>
            <OAuthCompletePage />
          </OAuthCompleteRoute>
        }
      />
      <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
      <Route path="/register" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
      <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotPasswordPage /></PublicOnlyRoute>} />
      <Route
        path="/pending"
        element={
          <ProtectedRoute requireStatus="pending">
            <PendingApprovalPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/rejected"
        element={
          <ProtectedRoute requireStatus="rejected">
            <RejectedPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/"
        element={
          <ProtectedRoute requireStatus="approved">
            <App />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
