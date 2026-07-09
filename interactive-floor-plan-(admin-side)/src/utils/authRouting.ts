import { CompanyStatus } from '../types';

export function getPostAuthPath(
  hasSession: boolean,
  hasCompany: boolean,
  companyStatus: CompanyStatus | null,
): string {
  if (!hasSession) return '/login';
  if (!hasCompany) return '/register/complete';
  if (companyStatus === 'approved') return '/';
  if (companyStatus === 'pending') return '/pending';
  if (companyStatus === 'rejected') return '/rejected';
  return '/login';
}
