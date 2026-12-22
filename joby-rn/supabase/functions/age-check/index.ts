/**
 * Cuentas de menores de edad. Va en los DOS proyectos.
 *
 *   { action: 'declare_minor', kind: 'client' | 'worker' }  la persona, sobre su propia cuenta
 *   { action: 'list' }                                      administrador: clientes deshabilitados
 *   { action: 'set', userId, minor }                        administrador: deshabilitar o habilitar un cliente
 *
 * Deshabilitar es marcar la fila (012_minors.sql) y bloquear el ingreso. No se guarda la fecha de nacimiento.
 * Los trabajadores se administran desde `admin-workers`. Secreto, solo en clientes: ADMIN_EMAILS.
 *   supabase functions deploy age-check --project-ref <ref>
 */
import { currentUser, requireAdmin } from '../_shared/admin.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Supabase no tiene bloqueo sin fin: son 100 años. */
const FOREVER = '876000h';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Configuración del servidor incompleta.' }, 500);

  const call = async (path: string, method: string, body?: unknown, prefer = 'return=minimal') => {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path.split('?')[0]} ${res.status}`);
    return res;
  };
  /** Primero la marca y después el bloqueo: si algo falla se puede repetir sin problemas. */
  const setClient = async (id: string, minor: boolean) => {
    await call('/rest/v1/client_profiles?on_conflict=id', 'POST', { id, is_minor: minor }, 'resolution=merge-duplicates,return=minimal');
    await call(`/auth/v1/admin/users/${id}`, 'PUT', { ban_duration: minor ? FOREVER : 'none' });
  };

  const body = await req.json().catch(() => null);
  try {
    if (body?.action === 'declare_minor') {
      const user = await currentUser(req, { url, key });
      if (!user) return json({ error: 'Iniciá sesión de nuevo.' }, 401);
      if (body.kind === 'worker') {
        const change = { is_minor: true, processed_at: new Date().toISOString() };
        await call(`/rest/v1/workers?or=(id.eq.${user.id},uid.eq.${user.id})`, 'PATCH', change);
        await call(`/auth/v1/admin/users/${user.id}`, 'PUT', { ban_duration: FOREVER });
      } else {
        await setClient(user.id, true);
      }
      return json({ ok: true });
    }

    const access = await requireAdmin(req, { url, key });
    if ('error' in access) return json({ error: access.error }, access.status);

    if (body?.action === 'list') {
      const res = await call('/rest/v1/client_profiles?select=id,display_name,email&is_minor=is.true', 'GET');
      return json({ data: await res.json() });
    }
    if (body?.action === 'set') {
      if (!UUID.test(body.userId ?? '') || typeof body.minor !== 'boolean') return json({ error: 'Datos inválidos.' }, 400);
      if (body.userId === access.user.id) return json({ error: 'No podés deshabilitar tu propia cuenta.' }, 400);
      await setClient(body.userId, body.minor);
      return json({ ok: true });
    }
    return json({ error: 'Acción no soportada.' }, 400);
  } catch (e) {
    console.error('[age-check]', e instanceof Error ? e.message : '');
    return json({ error: 'No se pudo completar. Probá de nuevo.' }, 502);
  }
}

Deno.serve(handler);
