import { AuthError } from '@supabase/supabase-js';

export function normalizeEmail(email: string): string {
  if (!email) return '';

  // Remove zero-width and BOM characters that sometimes sneak in from copy/paste.
  let value = email.replace(/[\u200B-\u200D\uFEFF]/g, '');

  // Normalize common “smart” quotes to plain quotes.
  value = value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");

  // Trim whitespace and strip wrapping quotes around the whole email.
  value = value.trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1).trim();
  }

  return value.toLowerCase();
}

export function isLikelyEmailFormat(email: string): boolean {
  const value = normalizeEmail(email);
  // Simple, conservative check: one @, non-empty parts, basic TLD.
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  return emailPattern.test(value);
}

export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    // Some Supabase invalid email errors use generic codes but specific messages.
    const rawMessage = (error.message || '').toLowerCase();
    if (rawMessage.includes('email address') && rawMessage.includes('invalid')) {
      return 'Please enter a valid email address.';
    }

    switch (error.code) {
      case 'invalid_credentials':
        return 'Incorrect email or password. Please try again.';
      case 'validation_failed':
        return 'Please check your inputs and try again.';
      case 'email_not_confirmed':
        return 'Please confirm your email before signing in. Check your inbox for the confirmation link.';
      case 'user_banned':
        return 'This account has been suspended. Contact support for assistance.';
      case 'over_request_rate_limit':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'unexpected_failure':
        return 'Unexpected authentication error. Please try again in a moment.';
      case 'signup_disabled':
        return 'New registrations are currently disabled.';
      case 'user_already_exists':
        return 'An account with this email already exists. Try signing in instead.';
      case 'weak_password':
        return 'Password is too weak. Use at least 8 characters.';
      default:
        return error.message || 'Authentication failed';
    }
  }

  if (error instanceof Error) {
    const rawMessage = error.message.toLowerCase();
    if (rawMessage.includes('status of 401') || rawMessage.includes('unauthorized')) {
      return 'Your session is not authorized for this operation. Please sign in again.';
    }
    if (rawMessage.includes('status of 422') || rawMessage.includes('unprocessable')) {
      return 'Supabase rejected one or more signup fields. Please verify your details and try again.';
    }
    if (rawMessage.includes('email address') && rawMessage.includes('invalid')) {
      return 'Please enter a valid email address.';
    }
    return error.message;
  }

  return 'An unexpected error occurred';
}
