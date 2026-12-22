/**
 * Operaciones admin sobre la tabla `workers` del proyecto trabajadores.
 *
 * Contexto:
 * - El admin se autentica en el proyecto CLIENTE (otro Supabase), por lo que su JWT
 *   no es válido en este proyecto y RLS lo trata como `anon` (solo ve `status='approved'`).
 * - Esta función corre con `service_role` (sin RLS). Quién llama se verifica SIEMPRE contra el
 *   proyecto CLIENTE fijo de abajo. No usar direcciones ni claves del pedido.
 *
 * Acciones soportadas (body.action):
 *   - 'list_pending'   → SELECT * WHERE status='pending'
 *   - 'list_all'       → SELECT *
 *   - 'list_by_status' → SELECT * WHERE status=<status>
 *   - 'update_status'  → UPDATE status/approved_by/rejection_reason/processed_at WHERE id=<id>
 *   - 'update_profile' → UPDATE de los datos de perfil (EDITABLE) WHERE id=<id>
 *   - 'delete_worker'  → DELETE FROM workers + limpieza tablas relacionadas
 *
 * Secrets requeridos:
 *   - SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto-inyectados).
 *   - ADMIN_EMAILS: correos admin separados por coma. Sin este secreto nadie puede entrar.
 *   - ADMIN_USER_IDS (opcional): ids admin del proyecto cliente, separados por coma.
 *
 * Deploy: supabase functions deploy admin-workers --project-ref <worker-ref>
 * (verify_jwt = false en config.toml: validamos JWT cross-project manualmente).
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { requireAdmin } from '../_shared/admin.ts';

/** Mismos valores que eas.json / la app en Play Store (anon pública, ya va en el bundle). */
const CLIENT_SUPABASE_URL = 'https://fybllsyjkevlwjqmcofc.supabase.co';
const CLIENT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ5Ymxsc3lqa2V2bHdqcW1jb2ZjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ4MDAzOTMsImV4cCI6MjA5MDM3NjM5M30.GEVE6jMFwjv9lNT77h9Nl9qx8QBiaEgzsEkg9bSsgmM';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  // Las versiones publicadas de la app todavía mandan los `x-client-*`: se permiten, pero no se leen.
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-client-supabase-anon-key, x-client-supabase-url, x-worker-supabase-anon-key, x-auth-project',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type Action =
  | 'list_pending'
  | 'list_all'
  | 'list_by_status'
  | 'update_status'
  | 'delete_worker'
  | 'update_profile'
  | 'set_minor';

/** Lo que el panel puede editar. Estado, Premium y verificación no se cambian por acá. */
const EDITABLE = ['name', 'phone', 'category', 'description', 'city', 'province', 'area_ids'];

type Payload = {
  action: Action;
  status?: string;
  workerId?: string;
  uid?: string;
  /** set_minor: true deshabilita, false vuelve a habilitar como pendiente. */
  minor?: boolean;
  approvedBy?: string;
  rejectionReason?: string | null;
  profile?: Record<string, unknown>;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Método no permitido' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return json({ error: 'Configuración del servidor incompleta' }, 500);
  }

  let body: Payload;
  try {
    body = (await req.json()) as Payload;
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  const verdict = await requireAdmin(req, { url: CLIENT_SUPABASE_URL, key: CLIENT_SUPABASE_ANON_KEY });
  if ('error' in verdict) return json({ error: verdict.error }, verdict.status);

  const action = body.action;
  if (!action) {
    return json({ error: 'Falta action' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    if (action === 'list_pending') {
      const { data, error } = await admin
        .from('workers')
        .select('*')
        .ilike('status', 'pending')
        .order('created_at', { ascending: false, nullsFirst: false });
      if (error) return json({ error: error.message }, 500);
      return json({ data: data ?? [] }, 200);
    }

    if (action === 'list_all') {
      const { data, error } = await admin.from('workers').select('*');
      if (error) return json({ error: error.message }, 500);
      return json({ data: data ?? [] }, 200);
    }

    if (action === 'list_by_status') {
      const status = (body.status ?? '').trim();
      if (!status) return json({ error: 'Falta status' }, 400);
      const { data, error } = await admin.from('workers').select('*').ilike('status', status);
      if (error) return json({ error: error.message }, 500);
      return json({ data: data ?? [] }, 200);
    }

    if (action === 'update_status') {
      const workerId = (body.workerId ?? '').trim();
      const status = (body.status ?? '').trim();
      if (!workerId || !status) return json({ error: 'Faltan workerId o status' }, 400);

      const allowed = new Set(['pending', 'approved', 'rejected']);
      if (!allowed.has(status)) return json({ error: 'Status inválido' }, 400);

      const payload: Record<string, unknown> = { status };
      if (status === 'pending') {
        payload.approved_by = null;
        payload.rejection_reason = null;
        payload.processed_at = null;
      } else if (status === 'approved') {
        payload.approved_by = body.approvedBy ?? verdict.user.id;
        payload.rejection_reason = null;
        payload.processed_at = new Date().toISOString();
      } else {
        payload.approved_by = body.approvedBy ?? verdict.user.id;
        payload.rejection_reason = (body.rejectionReason ?? 'Rechazado por admin').toString();
        payload.processed_at = new Date().toISOString();
      }

      const { error } = await admin.from('workers').update(payload).eq('id', workerId);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true }, 200);
    }

    if (action === 'update_profile') {
      const workerId = (body.workerId ?? '').trim();
      const change = Object.fromEntries(Object.entries(body.profile ?? {}).filter(([k]) => EDITABLE.includes(k)));
      if (!workerId || Object.keys(change).length === 0) return json({ error: 'Faltan workerId o datos' }, 400);
      const { data, error } = await admin.from('workers').update(change).eq('id', workerId).select('id');
      if (error) return json({ error: error.message }, 500);
      if (!data?.length) return json({ error: 'No se encontró el trabajador' }, 404);
      return json({ ok: true }, 200);
    }

    if (action === 'set_minor') {
      const workerId = (body.workerId ?? '').trim();
      if (!workerId || typeof body.minor !== 'boolean') return json({ error: 'Faltan workerId o minor' }, 400);
      // Al marcarlo, 012_minors.sql lo rechaza y lo oculta.
      const change = body.minor
        ? { is_minor: true, processed_at: new Date().toISOString() }
        : { is_minor: false, status: 'pending', rejection_reason: null, approved_by: null, processed_at: null };
      const { data, error } = await admin.from('workers').update(change).eq('id', workerId).select('id,uid');
      if (error) return json({ error: error.message }, 500);
      if (!data?.length) return json({ error: 'No se encontró el trabajador' }, 404);
      const { error: banError } = await admin.auth.admin.updateUserById(data[0].uid || data[0].id, {
        ban_duration: body.minor ? '876000h' : 'none',
      });
      // Los perfiles viejos pueden no tener usuario para ingresar: alcanza con la marca.
      if (banError && banError.status !== 404) return json({ error: banError.message }, 500);
      return json({ ok: true }, 200);
    }

    if (action === 'delete_worker') {
      const workerId = (body.workerId ?? '').trim();
      const uid = (body.uid ?? '').trim();
      const keys = Array.from(new Set([workerId, uid].filter(Boolean)));
      if (keys.length === 0) return json({ error: 'Falta workerId o uid' }, 400);

      let deleted = 0;
      for (const key of keys) {
        if (deleted > 0) break;
        const byId = await admin.from('workers').delete().eq('id', key).select('id');
        if (byId.error) return json({ error: byId.error.message }, 500);
        deleted = byId.data?.length ?? 0;
        if (deleted === 0) {
          const byUid = await admin.from('workers').delete().eq('uid', key).select('id');
          if (byUid.error) return json({ error: byUid.error.message }, 500);
          deleted = byUid.data?.length ?? 0;
        }
      }

      if (deleted === 0) return json({ error: 'No se encontró el trabajador' }, 404);

      for (const key of keys) {
        await admin.from('jobs').delete().eq('worker_id', key);
        await admin.from('job_requests').delete().eq('accepted_by_worker_id', key);
        await admin.from('admin_notifications').delete().eq('worker_id', key);
      }

      return json({ ok: true }, 200);
    }

    return json({ error: `Acción no soportada: ${action}` }, 400);
  } catch (e) {
    console.error('[admin-workers] unexpected:', e);
    return json({ error: 'Error interno del servidor' }, 500);
  }
});
