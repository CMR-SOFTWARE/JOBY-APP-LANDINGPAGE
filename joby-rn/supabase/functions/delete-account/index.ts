/**
 * Borra la cuenta de quien llama y sus datos asociados (requisito de Google Play).
 * El usuario sale siempre de su token, verificado por Supabase Auth: nunca se acepta un id ni un correo por el body.
 *
 * Clientes tiene copias viejas de perfiles de trabajadores, con otro id y el mismo correo. Cuando un trabajador
 * elimina su cuenta, esta función llama a la de clientes ({ workerToken }) para borrar también esa copia.
 *
 * Deploy (en cada proyecto que tenga usuarios):
 *   supabase functions deploy delete-account --project-ref <ref>
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { currentUser } from '../_shared/admin.ts';
import { CLIENTS, WORKERS } from '../_shared/projects.ts';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BUCKET = 'joby';
/** Tabla o columna inexistente en este proyecto: no hay nada que borrar. */
const MISSING = new Set(['42P01', '42703', 'PGRST204', 'PGRST205']);

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type Admin = ReturnType<typeof createClient>;

async function removePhotos(admin: Admin, id: string): Promise<boolean> {
  const { data: files } = await admin.storage.from(BUCKET).list('profile_images', { search: id });
  const paths = (files ?? []).filter((f) => f.name.startsWith(id)).map((f) => `profile_images/${f.name}`);
  if (paths.length === 0) return true;
  const { error } = await admin.storage.from(BUCKET).remove(paths);
  if (error) console.error('[delete-account] storage', error.message);
  return !error;
}

/** Solo en clientes: borra la copia del perfil del trabajador dueño del token. No toca su cuenta de cliente. */
async function deleteWorkerCopy(admin: Admin, workerToken: string): Promise<Response> {
  const headers = { authorization: `Bearer ${workerToken}` };
  const user = await currentUser(new Request(WORKERS.url, { headers }), WORKERS).catch(() => null);
  if (!user?.email) return json({ error: 'Sesión inválida o vencida' }, 401);

  const failed = () => json({ error: 'No se pudo borrar la copia del perfil.' }, 500);
  const email = user.email.toLowerCase();
  // ilike por los correos guardados con mayúsculas. Un correo puede traer comodines (`*@gmail.com`):
  // solo se borra lo que coincide exacto.
  const { data: rows, error } = await admin.from('workers').select('id, email').ilike('email', email);
  if (error) return failed();
  const copies = (rows ?? []).filter((row) => row.email?.toLowerCase() === email);
  for (const { id } of copies) {
    if (!(await removePhotos(admin, id))) return failed();
    const { error: deleteError } = await admin.from('workers').delete().eq('id', id);
    if (deleteError) return failed();
  }
  return json({ ok: true }, 200);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'Configuración del servidor incompleta' }, 500);

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const body = await req.json().catch(() => null);
  if (typeof body?.workerToken === 'string') {
    if (url !== CLIENTS.url) return json({ error: 'Acción no soportada.' }, 400);
    return deleteWorkerCopy(admin, body.workerToken);
  }

  const token = (req.headers.get('authorization') ?? '').replace(/^bearer\s+/i, '').trim();
  if (!token) return json({ error: 'Falta iniciar sesión' }, 401);

  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Sesión inválida o vencida' }, 401);
  const { id, email } = auth.user;

  // Va primero: después de borrar el usuario, el token ya no sirve para pedirlo.
  if (url === WORKERS.url) {
    const res = await fetch(`${CLIENTS.url}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CLIENTS.key, Authorization: `Bearer ${CLIENTS.key}` },
      body: JSON.stringify({ workerToken: token }),
    }).catch(() => null);
    if (!res?.ok) {
      console.error('[delete-account] copia en clientes:', res?.status ?? 'sin conexión');
      return json({ error: 'No se pudieron borrar todos los datos. Probá de nuevo.' }, 500);
    }
  }

  const targets: [table: string, column: string, value: string][] = [
    ['admin_notifications', 'worker_id', id],
    ['job_requests', 'client_id', id],
    ['jobs', 'user_id', id],
    ['jobs', 'worker_id', id],
    ['user_points', 'user_id', id],
    ['client_locations', 'uid', id],
    ['client_profiles', 'id', id],
    ['workers', 'uid', id],
    ['workers', 'id', id],
  ];
  if (email) targets.push(['user_passwords', 'email', email.toLowerCase()]);

  // Primero los datos y al final el usuario: si algo falla, puede reintentar.
  for (const [table, column, value] of targets) {
    const { error } = await admin.from(table).delete().eq(column, value);
    if (error && !MISSING.has(error.code)) {
      console.error('[delete-account]', table, column, error.code, error.message);
      return json({ error: 'No se pudieron borrar todos los datos. Probá de nuevo.' }, 500);
    }
  }

  if (!(await removePhotos(admin, id))) return json({ error: 'No se pudo borrar tu foto. Probá de nuevo.' }, 500);

  const { error: deleteError } = await admin.auth.admin.deleteUser(id);
  if (deleteError) {
    console.error('[delete-account] auth', deleteError.message);
    return json({ error: 'No se pudo cerrar la cuenta. Probá de nuevo.' }, 500);
  }
  return json({ ok: true }, 200);
});
