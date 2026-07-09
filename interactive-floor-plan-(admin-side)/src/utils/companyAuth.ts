import { supabase } from './supabase';
import type { Session } from '@supabase/supabase-js';
import { Company } from '../types';
import { seedCompanyHierarchy } from './companyHierarchy';
import { isStaleAuthError, validateAuthSession } from './sessionValidation';

export type OAuthProvider = 'google';

const AUTH_CALLBACK_URL = `${window.location.origin}/auth/callback`;

export interface RegisterInput {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  password: string;
}

export interface OAuthRegisterInput {
  companyName: string;
  contactName: string;
  phone: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function insertCompanyForUser(
  userId: string,
  email: string,
  companyName: string,
  contactName: string,
  phone: string,
): Promise<Company> {
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .insert({
      auth_user_id: userId,
      company_name: companyName,
      email,
      contact_name: contactName,
      phone,
      status: 'pending',
    })
    .select()
    .single();

  if (companyError) throw companyError;

  await seedCompanyHierarchy(company.id);

  return company as Company;
}

async function waitForCompanyRow(userId: string, attempts = 6): Promise<Company | null> {
  for (let i = 0; i < attempts; i += 1) {
    const company = await fetchCompanyForUser(userId);
    if (company) return company;
    await sleep(250);
  }
  return null;
}

export async function registerCompany(input: RegisterInput): Promise<{ company: Company | null; session: Session | null }> {
  if (!input.companyName.trim() || !input.contactName.trim()) {
    throw new Error('Company and contact names are required.');
  }
  if (input.phone.trim().length < 7) {
    throw new Error('Please provide a valid phone number.');
  }
  if (input.password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }

  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      data: {
        company_name: input.companyName.trim(),
        contact_name: input.contactName.trim(),
        phone: input.phone.trim(),
      },
    },
  });

  if (authError) throw authError;
  const userId = authData.user?.id;
  if (!userId) throw new Error('Registration failed — no user returned');

  if (!authData.session) {
    // When email confirmations are enabled, the client has no session yet.
    // A DB trigger must create the company row from auth.users metadata.
    return { company: null, session: null };
  }

  const existingCompany = await waitForCompanyRow(userId);
  if (existingCompany) {
    return { company: existingCompany, session: authData.session };
  }

  // Fallback for environments where the auth.users trigger has not been applied yet.
  const company = await insertCompanyForUser(
    userId,
    input.email.trim().toLowerCase(),
    input.companyName,
    input.contactName,
    input.phone,
  );

  return { company, session: authData.session };
}

export async function completeOAuthCompanyRegistration(
  input: OAuthRegisterInput,
): Promise<Company> {
  const validated = await validateAuthSession();
  if (!validated) {
    throw new Error('Your session expired. Please sign in again.');
  }

  const { userId, email } = validated;
  if (!email) {
    throw new Error('Your sign-in provider did not share an email. Use email registration instead.');
  }

  const existing = await fetchCompanyForUser(userId);
  if (existing) {
    await seedCompanyHierarchy(existing.id);
    return existing;
  }

  try {
    return await insertCompanyForUser(
      userId,
      email,
      input.companyName,
      input.contactName,
      input.phone,
    );
  } catch (err) {
    if (isStaleAuthError(err)) {
      await supabase.auth.signOut();
      throw new Error('Your session expired. Please sign in again.');
    }
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('companies_email_key') || message.includes('duplicate key')) {
      throw new Error(
        'This email is already registered. Delete the old company row in Supabase or sign in with the original account.',
      );
    }
    throw err;
  }
}

export async function signInWithOAuthProvider(provider: OAuthProvider) {
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: AUTH_CALLBACK_URL,
    },
  });
  if (error) throw error;
}

export async function signInCompany(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function signOutCompany() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw error;
}

export async function fetchCompanyForUser(userId: string): Promise<Company | null> {
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .eq('auth_user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data as Company | null;
}
