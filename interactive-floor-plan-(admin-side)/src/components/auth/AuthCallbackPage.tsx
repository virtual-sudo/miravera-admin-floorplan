import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../utils/supabase';
import { fetchCompanyForUser } from '../../utils/companyAuth';
import { getPostAuthPath } from '../../utils/authRouting';

export default function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;

    async function handleCallback() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!mounted) return;

      if (!session?.user?.id) {
        navigate('/login', { replace: true });
        return;
      }

      const company = await fetchCompanyForUser(session.user.id);
      if (!mounted) return;

      navigate(
        getPostAuthPath(true, Boolean(company), company?.status ?? null),
        { replace: true },
      );
    }

    void handleCallback();

    return () => {
      mounted = false;
    };
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-sm font-semibold text-slate-500">Completing sign-in...</div>
    </div>
  );
}
