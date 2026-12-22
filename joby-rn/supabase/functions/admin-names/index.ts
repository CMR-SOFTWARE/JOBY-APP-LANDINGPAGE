/**
 * Nombres de clientes para el panel. Va en el proyecto de CLIENTES y es solo para administradores:
 * las reglas de la base no dejan leer perfiles ajenos desde la app.
 *
 * Pide { ids: string[] } y devuelve { data: { [id]: nombre } }. Los que no aparecen ya no tienen cuenta.
 * Secreto: ADMIN_EMAILS.
 *   supabase functions deploy admin-names --project-ref <ref>
 */
import { requireAdmin, type User } from '../_shared/admin.ts';

const MAX_IDS = 200;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

function nameOf(user: User): string {
  const meta = user.user_metadata ?? {};
  const name = [meta.full_name, meta.name, meta.display_name].find((v) => typeof v === 'string' && v.trim());
  return ((name as string | undefined) ?? user.email ?? '').trim();
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Configuración del servidor incompleta.' }, 500);

  const access = await requireAdmin(req, { url, key });
  if ('error' in access) return json({ error: access.error }, access.status);

  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.ids)) return json({ error: 'Faltan los ids.' }, 400);
  const ids = [...new Set((body.ids as unknown[]).filter((id): id is string => typeof id === 'string' && UUID.test(id)))].slice(0, MAX_IDS);
  if (ids.length === 0) return json({ data: {} });

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const data: Record<string, string> = {};
  try {
    const res = await fetch(`${url}/rest/v1/client_profiles?select=id,display_name&id=in.(${ids.join(',')})`, { headers });
    if (!res.ok) throw new Error(`client_profiles ${res.status}`);
    for (const row of (await res.json()) as { id: string; display_name: string | null }[]) {
      if (row.display_name?.trim()) data[row.id] = row.display_name.trim();
    }
    const missing = ids.filter((id) => !data[id]);
    for (let i = 0; i < missing.length; i += 20) {
      await Promise.all(
        missing.slice(i, i + 20).map(async (id) => {
          const found = await fetch(`${url}/auth/v1/admin/users/${id}`, { headers });
          if (found.status === 404) return;
          if (!found.ok) throw new Error(`auth ${found.status}`);
          data[id] = nameOf((await found.json()) as User) || 'Sin nombre';
        })
      );
    }
  } catch (e) {
    console.error('[admin-names]', e instanceof Error ? e.message : '');
    return json({ error: 'No se pudieron leer los nombres.' }, 502);
  }
  return json({ data });
}

Deno.serve(handler);
