import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Company } from '../types';
import { getActiveCompanyId } from '../utils/activeCompany';
import { fetchCompanyById, fetchCompanyHierarchy, CompanyHierarchy } from '../utils/companyHierarchy';

interface AppContextValue {
  company: Company | null;
  hierarchy: CompanyHierarchy | null;
  loading: boolean;
  companyId: string | null;
  companyStatus: Company['status'] | null;
  refreshCompany: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [company, setCompany] = useState<Company | null>(null);
  const [hierarchy, setHierarchy] = useState<CompanyHierarchy | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCompanyData = useCallback(async () => {
    const companyId = getActiveCompanyId();
    const companyRow = await fetchCompanyById(companyId);
    setCompany(companyRow);

    if (companyRow?.status === 'approved') {
      const hierarchyData = await fetchCompanyHierarchy(companyId);
      setHierarchy(hierarchyData);
    } else {
      setHierarchy(null);
    }
  }, []);

  const refreshCompany = useCallback(async () => {
    await loadCompanyData();
  }, [loadCompanyData]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        await loadCompanyData();
      } catch (err) {
        console.error('Failed to load company:', err);
        if (mounted) {
          setCompany(null);
          setHierarchy(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    init();
    return () => {
      mounted = false;
    };
  }, [loadCompanyData]);

  const value = useMemo<AppContextValue>(() => ({
    company,
    hierarchy,
    loading,
    companyId: company?.id ?? (loading ? null : getActiveCompanyId()),
    companyStatus: company?.status ?? null,
    refreshCompany,
  }), [company, hierarchy, loading, refreshCompany]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
