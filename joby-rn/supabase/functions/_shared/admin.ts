/**
 * Quién llama, verificado por Supabase Auth del proyecto que indica `env`.
 * `env` sale siempre del código o de los secretos, nunca del pedido.
 * El administrador se decide con los secretos ADMIN_EMAILS y ADMIN_USER_IDS, no con client_profiles.role.
 */
export type User = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
};
export type Env = { url: string; key: string };

/** null si pide sin cuenta. */
export async function currentUser(req: Request, { url, key }: Env): Promise<User | null> {
  const authorization = req.headers.get('authorization');
  if (!authorization) return null;
  const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: authorization } });
  return res.ok ? ((await res.json()) as User) : null;
}

const secretList = (name: string): string[] =>
  (Deno.env.get(name) ?? '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);

export async function requireAdmin(req: Request, env: Env): Promise<{ user: User } | { status: number; error: string }> {
  const user = await currentUser(req, env);
  if (!user) return { status: 401, error: 'Iniciá sesión de nuevo.' };
  const byEmail = Boolean(user.email_confirmed_at) && secretList('ADMIN_EMAILS').includes((user.email ?? '').toLowerCase());
  return byEmail || secretList('ADMIN_USER_IDS').includes(user.id.toLowerCase())
    ? { user }
    : { status: 403, error: 'Tu cuenta no tiene permiso de administrador.' };
}
