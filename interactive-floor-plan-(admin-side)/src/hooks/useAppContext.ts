import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppProvider';
import { isInternalAdmin } from '../utils/activeCompany';

/** Unified hook: internal mode uses AppProvider, otherwise AuthContext. */
export function useAppContext() {
  if (isInternalAdmin()) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useApp();
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const auth = useAuth();
  return {
    company: auth.company,
    hierarchy: auth.hierarchy,
    loading: auth.loading,
    companyId: auth.companyId,
    companyStatus: auth.companyStatus,
    refreshCompany: auth.refreshCompany,
    signOut: auth.signOut,
  };
}
