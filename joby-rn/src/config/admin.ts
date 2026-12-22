/**
 * IDs de usuario Supabase (auth.users.id) con rol admin, separados por coma (opcional).
 * También podés usar role = 'admin' en client_profiles (ver migración 003).
 */
const raw = process.env.EXPO_PUBLIC_ADMIN_USER_IDS || '';
const rawAdminEmails = process.env.EXPO_PUBLIC_ADMIN_EMAILS || 'admin@joby.com';

export const ADMIN_USER_IDS: string[] = raw
  .split(',')
  .map((s: string) => s.trim())
  .filter(Boolean);

export const ADMIN_EMAILS: string[] = rawAdminEmails
  .split(',')
  .map((s: string) => s.trim().toLowerCase())
  .filter(Boolean);

export function isAdminUserId(userId: string | undefined | null): boolean {
  if (!userId) return false;
  return ADMIN_USER_IDS.includes(userId);
}

export function isAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}
