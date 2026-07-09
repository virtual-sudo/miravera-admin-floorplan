import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from '../utils/supabase';
import { Company, CompanyStatus } from '../types';
import { fetchCompanyForUser, signOutCompany } from '../utils/companyAuth';
import { CompanyHierarchy, fetchCompanyHierarchy } from '../utils/companyHierarchy';
import { isStaleAuthError, validateAuthSession } from '../utils/sessionValidation';

interface AuthContextValue {
  session: Session | null;
  company: Company | null;
  hierarchy: CompanyHierarchy | null;
  loading: boolean;
  companyId: string | null;
  companyStatus: CompanyStatus | null;
  refreshCompany: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function clearInvalidSession(
  setSession: (s: Session | null) => void,
  setCompany: (c: Company | null) => void,
  setHierarchy: (h: CompanyHierarchy | null) => void,
) {
  await signOutCompany();
  setSession(null);
  setCompany(null);
  setHierarchy(null);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [hierarchy, setHierarchy] = useState<CompanyHierarchy | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCompanyData = useCallback(async (userId: string) => {
    const companyRow = await fetchCompanyForUser(userId);
    setCompany(companyRow);

    if (companyRow?.status === 'approved') {
      const hierarchyData = await fetchCompanyHierarchy(companyRow.id);
      setHierarchy(hierarchyData);
    } else {
      setHierarchy(null);
    }
  }, []);

  const signOut = useCallback(async () => {
    await signOutCompany();
    setCompany(null);
    setHierarchy(null);
    setSession(null);
  }, []);

  const refreshCompany = useCallback(async () => {
    const validated = await validateAuthSession();
    if (!validated) {
      await clearInvalidSession(setSession, setCompany, setHierarchy);
      return;
    }

    const { data: { session: currentSession } } = await supabase.auth.getSession();
    setSession(currentSession);
    await loadCompanyData(validated.userId);
  }, [loadCompanyData]);

  const bootstrapSession = useCallback(async () => {
    const { data: { session: localSession } } = await supabase.auth.getSession();
    if (!localSession) {
      setSession(null);
      setCompany(null);
      setHierarchy(null);
      return;
    }

    const validated = await validateAuthSession();
    if (!validated) {
      await clearInvalidSession(setSession, setCompany, setHierarchy);
      return;
    }

    const { data: { session: currentSession } } = await supabase.auth.getSession();
    setSession(currentSession);
    await loadCompanyData(validated.userId);
  }, [loadCompanyData]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        await bootstrapSession();
      } catch (err) {
        console.error('Failed to bootstrap auth:', err);
        if (isStaleAuthError(err)) {
          await clearInvalidSession(setSession, setCompany, setHierarchy);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!nextSession?.user?.id) {
        setSession(null);
        setCompany(null);
        setHierarchy(null);
        setLoading(false);
        return;
      }

      try {
        const validated = await validateAuthSession();
        if (!validated) {
          await clearInvalidSession(setSession, setCompany, setHierarchy);
          return;
        }
        setSession(nextSession);
        await loadCompanyData(validated.userId);
      } catch (err) {
        console.error('Failed to load company on auth change:', err);
        if (isStaleAuthError(err)) {
          await clearInvalidSession(setSession, setCompany, setHierarchy);
        } else {
          setCompany(null);
          setHierarchy(null);
        }
      } finally {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [bootstrapSession, loadCompanyData]);

  const value = useMemo<AuthContextValue>(() => ({
    session,
    company,
    hierarchy,
    loading,
    companyId: company?.id ?? null,
    companyStatus: company?.status ?? null,
    refreshCompany,
    signOut,
  }), [session, company, hierarchy, loading, refreshCompany, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
