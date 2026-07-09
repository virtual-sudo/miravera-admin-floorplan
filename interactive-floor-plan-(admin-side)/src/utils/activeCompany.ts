/** Single-project mode: resolves the active company ID (swap for session-based lookup when multi-tenant is enabled). */
export function isInternalAdmin(): boolean {
  return import.meta.env.VITE_INTERNAL_ADMIN === 'true';
}

export function getActiveCompanyId(): string {
  const id = import.meta.env.VITE_DEFAULT_COMPANY_ID?.trim();
  if (!id) {
    throw new Error(
      'Missing VITE_DEFAULT_COMPANY_ID. Run supabase/seed_default_tenant.sql and add the UUID to .env',
    );
  }
  return id;
}
