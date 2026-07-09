import { supabase } from './supabase';

export function isStaleAuthError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /user from sub claim in jwt does not exist|invalid jwt|session not found|user not found/i.test(
    message,
  );
}

/**
 * Confirms the JWT maps to a real auth.users row. Signs out if the user was deleted server-side.
 */
export async function validateAuthSession(): Promise<{ userId: string; email: string | undefined } | null> {
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error) {
    if (isStaleAuthError(error)) {
      await supabase.auth.signOut();
      return null;
    }
    throw error;
  }

  if (!user?.id) {
    await supabase.auth.signOut();
    return null;
  }

  return { userId: user.id, email: user.email };
}
