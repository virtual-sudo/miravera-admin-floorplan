import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { isInternalAdmin } from './utils/activeCompany';
import App from './App';
import AuthRouter from './AuthRouter';

function InternalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<App />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function AppRouter() {
  if (isInternalAdmin()) {
    return <InternalRoutes />;
  }
  return <AuthRouter />;
}
