/**
 * Teléfono y correo de un trabajador, solo para clientes con sesión. Va en el proyecto de TRABAJADORES.
 * El público ve el perfil sin contacto (016_private_contact.sql). La sesión es del proyecto de clientes,
 * por eso se verifica allá y esta función va sin la verificación automática (config.toml).
 *
 * Pide { workerId } y devuelve { phone, email }.
 *   supabase functions deploy worker-contact --project-ref <trabajadores>
 */
import { currentUser } from '../_shared/admin.ts';
import { CLIENTS } from '../_shared/projects.ts';
import { takeQuota } from '../_shared/quota.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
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

  try {
    if (!(await currentUser(req, CLIENTS))) return json({ error: 'Registrate o iniciá sesión para ver el contacto.' }, 401);

    const body = await req.json().catch(() => null);
    if (!UUID.test(body?.workerId ?? '')) return json({ error: 'Trabajador inválido.' }, 400);

    // Frena a quien quiera copiar todos los teléfonos. Si el contador falla, el contacto se muestra igual.
    if ((await takeQuota(req, 'contact', { hourPerCaller: 40, day: null, month: null })) === 'caller') {
      return json({ error: 'Viste muchos contactos seguidos. Probá de nuevo en una hora.' }, 429);
    }

    const res = await fetch(`${url}/rest/v1/workers?select=phone,email&status=eq.approved&id=eq.${body.workerId}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`workers ${res.status}`);
    const [worker] = (await res.json()) as { phone: string | null; email: string | null }[];
    return worker ? json({ phone: worker.phone, email: worker.email }) : json({ error: 'Trabajador no encontrado.' }, 404);
  } catch (e) {
    console.error('[worker-contact]', e instanceof Error ? e.message : e);
    return json({ error: 'No pudimos cargar el contacto. Probá de nuevo.' }, 500);
  }
}

Deno.serve(handler);
