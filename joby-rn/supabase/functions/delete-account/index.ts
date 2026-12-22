/**
 * Borra la cuenta de quien llama y sus datos asociados (requisito de Google Play).
 * El usuario sale siempre del JWT: nunca se acepta un id por el body.
 *
 * Deploy (en cada proyecto que tenga usuarios):
 *   supabase functions deploy delete-account --project-ref <ref>
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'Configuración del servidor incompleta' }, 500);

  const token = (req.headers.get('authorization') ?? '').replace(/^bearer\s+/i, '').trim();
  if (!token) return json({ error: 'Falta iniciar sesión' }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Sesión inválida o vencida' }, 401);
  const { id, email } = auth.user;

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

  const { data: files } = await admin.storage.from(BUCKET).list('profile_images', { search: id });
  const paths = (files ?? []).filter((f) => f.name.startsWith(id)).map((f) => `profile_images/${f.name}`);
  if (paths.length > 0) {
    const { error } = await admin.storage.from(BUCKET).remove(paths);
    if (error) {
      console.error('[delete-account] storage', error.message);
      return json({ error: 'No se pudo borrar tu foto. Probá de nuevo.' }, 500);
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(id);
  if (deleteError) {
    console.error('[delete-account] auth', deleteError.message);
    return json({ error: 'No se pudo cerrar la cuenta. Probá de nuevo.' }, 500);
  }
  return json({ ok: true }, 200);
});
