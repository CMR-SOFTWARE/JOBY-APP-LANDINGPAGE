import {
  supabase,
  publicWorkerSupabase,
  workerSupabase,
  SUPABASE_LOG_TAG,
  assertJwtAnonKey,
  clientSupabaseAnonKey,
  workerSupabaseAnonKeyExport,
  workerSupabaseUrlExport,
} from '../config/supabase';
import { liveRows, type LiveError } from './liveTable';
import { WorkerModel, workerFromRow, workerToRow } from '../models/WorkerModel';

const TABLE = 'workers';
const ADMIN_POLL_INTERVAL_LIGHT_MS = 12_000;
const ADMIN_POLL_INTERVAL_HEAVY_MS = 30_000;

function sessionStillValid(expiresAt: number | undefined): boolean {
  if (!expiresAt) return true;
  return expiresAt > Math.floor(Date.now() / 1000) + 60;
}

/**
 * JWT del admin: solo sesión del proyecto CLIENTE (login de clientes en LoginScreenFlutter).
 * Evita enviar por error un JWT del proyecto trabajadores (sesión de otro usuario en el mismo teléfono).
 */
async function getAdminBearerToken(): Promise<string> {
  const { data: clientRefresh, error: clientRefreshErr } = await supabase.auth.refreshSession();
  let clientSession = clientRefresh.session;
  if (!clientSession) {
    const { data } = await supabase.auth.getSession();
    clientSession = data.session;
  }
  if (clientSession?.access_token && sessionStillValid(clientSession.expires_at)) {
    return clientSession.access_token;
  }
  if (clientSession?.access_token) {
    throw new Error(
      'Sesión de administrador expirada. Cerrá sesión y volvé a entrar con el login de clientes (email de admin).'
    );
  }
  if (clientRefreshErr) {
    console.warn(SUPABASE_LOG_TAG, 'refreshSession admin:', clientRefreshErr.message);
  }

  throw new Error(
    'Sesión de admin no encontrada. Salí de la app, entrá con email y contraseña de administrador (login de clientes).'
  );
}

/**
 * Invoca `admin-workers` con fetch directo: la sesión es del proyecto cliente y la función está en el de trabajadores.
 */
async function invokeAdminWorkers<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  assertJwtAnonKey(clientSupabaseAnonKey, 'EXPO_PUBLIC_SUPABASE_ANON_KEY');
  assertJwtAnonKey(workerSupabaseAnonKeyExport, 'EXPO_PUBLIC_WORKER_SUPABASE_ANON_KEY');

  const workerUrl = workerSupabaseUrlExport?.replace(/\/+$/, '');
  if (!workerUrl || !workerSupabaseAnonKeyExport) {
    throw new Error('Falta EXPO_PUBLIC_WORKER_SUPABASE_URL o EXPO_PUBLIC_WORKER_SUPABASE_ANON_KEY.');
  }

  const token = await getAdminBearerToken();
  const fnUrl = `${workerUrl}/functions/v1/admin-workers`;

  const res = await fetch(fnUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: workerSupabaseAnonKeyExport,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let parsed: { error?: string; data?: unknown } | null = null;
  try {
    parsed = text ? (JSON.parse(text) as { error?: string; data?: unknown }) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    throw new Error(parsed?.error || text || `admin-workers HTTP ${res.status}`);
  }

  return (parsed ?? {}) as T;
}

export type GetWorkersByAreaMeta = {
  /** Falló la red o el backend; la lista puede venir de la caché. */
  error: LiveError | null;
};
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Columnas que puede ver cualquier visitante. Nunca agregar `document`, `phone` ni `email`:
 * las migraciones 010 y 016 le quitan ese permiso al rol anónimo y la consulta fallaría.
 */
const PUBLIC_COLUMNS =
  'id,uid,name,image_url,rating,description,category,is_available,area_ids,' +
  'location_lat,location_lng,status,city,province,country,profession,availability_status,last_seen,' +
  'max_job_distance,es_pro,pro_vence_el,identidad_verificada,matricula_verificada,' +
  'tiempo_respuesta_hrs,ranking_rubro';

export type WorkerContact = { phone: string | null; email: string | null };

export class WorkerService {
  static getWorkers(callback: (workers: WorkerModel[]) => void): () => void {
    return liveRows({
      client: publicWorkerSupabase,
      table: TABLE,
      cacheKey: 'workers:all',
      query: () =>
        publicWorkerSupabase.from(TABLE).select(PUBLIC_COLUMNS).ilike('status', 'approved').eq('is_available', true),
      onRows: (rows, error) => {
        if (error) console.error(`[${SUPABASE_LOG_TAG}] getWorkers`, error.message);
        callback(rows.map((row) => workerFromRow(row, row.id)));
      },
    });
  }

  static async notifyAdminRegistrationRequest(workerId: string, workerName: string): Promise<void> {
    try {
      await workerSupabase.from('admin_notifications').insert({
        type: 'worker_registration_request',
        worker_id: workerId,
        worker_name: workerName,
        status: 'unread',
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      console.warn('No se pudo registrar notificación admin de solicitud:', e);
    }
  }

  static async addWorker(worker: WorkerModel, workerId?: string): Promise<string> {
    if (!workerId) {
      throw new Error('addWorker requiere workerId (usuario autenticado en Supabase)');
    }
    const row = workerToRow({ ...worker, uid: worker.uid ?? workerId });
    const { error } = await workerSupabase.from(TABLE).upsert({ id: workerId, ...row });
    if (error) throw error;
    return workerId;
  }

  static async updateWorker(id: string, worker: WorkerModel): Promise<void> {
    const { error } = await workerSupabase.from(TABLE).update(workerToRow(worker)).eq('id', id);
    if (error) throw error;
  }

  /** Edición desde el panel: el administrador no tiene sesión en este proyecto, así que pasa por la función. */
  static async updateWorkerAsAdmin(id: string, worker: WorkerModel): Promise<void> {
    const { name, phone, category, description, city, province, area_ids } = workerToRow(worker);
    await invokeAdminWorkers({
      action: 'update_profile',
      workerId: id,
      profile: { name, phone, category, description, city, province, area_ids },
    });
  }

  static async deleteWorker(id: string, uid?: string): Promise<void> {
    // RLS de `workers` no permite DELETE a `anon`; el admin no está autenticado en este
    // proyecto, así que delegamos a la Edge Function `admin-workers`.
    await invokeAdminWorkers({ action: 'delete_worker', workerId: id, uid: uid ?? undefined });

    // user_points usa uuid en otro contexto; intentamos limpiar via PostgREST (si RLS lo
    // permite). Si el rol anon no tiene permiso se ignora silenciosamente.
    const workerKeys = Array.from(new Set([id, uid].filter(Boolean) as string[]));
    for (const key of workerKeys) {
      if (UUID_REGEX.test(key)) {
        try {
          await workerSupabase.from('user_points').delete().eq('user_id', key);
        } catch {
          // ignorar: la limpieza principal ya la hizo la Edge Function
        }
      }
    }
  }

  static getWorkersByArea(
    areaId: string,
    callback: (workers: WorkerModel[], meta: GetWorkersByAreaMeta) => void
  ): () => void {
    return liveRows({
      client: publicWorkerSupabase,
      table: TABLE,
      cacheKey: `workers:area:${areaId}`,
      query: () =>
        publicWorkerSupabase
          .from(TABLE)
          .select(PUBLIC_COLUMNS)
          .contains('area_ids', [areaId])
          .ilike('status', 'approved'),
      onRows: (rows, error) => {
        if (error) {
          console.error(`[${SUPABASE_LOG_TAG}] getWorkersByArea`, error.code ?? '', error.message);
        }
        callback(
          rows.map((row) => workerFromRow(row, row.id)),
          { error }
        );
      },
    });
  }

  /** Perfil visto por un cliente: sin documento ni datos internos. */
  static async getPublicWorkerById(workerId: string): Promise<WorkerModel | null> {
    const { data, error } = await publicWorkerSupabase
      .from(TABLE)
      .select(PUBLIC_COLUMNS)
      .eq('id', workerId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const row = data as unknown as Record<string, any>;
    return workerFromRow(row, row.id);
  }

  /** Teléfono y correo: el servidor los entrega solo a clientes con sesión. */
  static async getContact(workerId: string): Promise<WorkerContact> {
    const { data } = await supabase.auth.getSession();
    const res = await fetch(`${workerSupabaseUrlExport.replace(/\/+$/, '')}/functions/v1/worker-contact`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: workerSupabaseAnonKeyExport,
        Authorization: `Bearer ${data.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ workerId }),
    }).catch(() => null);
    const reply = (await res?.json().catch(() => null)) as (WorkerContact & { error?: string }) | null;
    // Función sin publicar todavía (el navegador ni siquiera entrega el 404): se lee directo. Deja de funcionar al correr la migración 016; ahí se puede borrar.
    if (!res || (res.status === 404 && !reply?.error)) {
      const { data: row, error } = await publicWorkerSupabase.from(TABLE).select('phone,email').eq('id', workerId).maybeSingle();
      if (error || !row) throw new Error('No pudimos cargar el contacto. Probá de nuevo.');
      return { phone: row.phone || null, email: row.email || null };
    }
    if (!res?.ok || !reply) throw new Error(reply?.error || 'No pudimos cargar el contacto. Revisá tu conexión.');
    return { phone: reply.phone || null, email: reply.email || null };
  }

  static async getWorkerById(workerId: string): Promise<WorkerModel | null> {
    try {
      const { data, error } = await workerSupabase.from(TABLE).select('*').eq('id', workerId).maybeSingle();
      if (error || !data) return null;
      return workerFromRow(data, data.id);
    } catch (e) {
      console.error('Error al obtener el trabajador:', e);
      return null;
    }
  }

  static async getWorkerByEmail(email: string): Promise<WorkerModel | null> {
    try {
      const { data, error } = await workerSupabase.from(TABLE).select('*').eq('email', email).maybeSingle();
      if (error || !data) return null;
      return workerFromRow(data, data.id);
    } catch (e) {
      console.error('Error al obtener el trabajador por email:', e);
      return null;
    }
  }

  /**
   * Listados admin: usan la Edge Function `admin-workers` (service_role) porque RLS
   * de `workers` solo permite a `anon` ver `status='approved'`. El admin se loguea en
   * el proyecto cliente, no en el trabajador, así que un SELECT directo cae como anon.
   * No usamos realtime (también respetaría RLS) → polling cada ADMIN_POLL_INTERVAL_MS.
   */
  static getRegistrationRequests(callback: (workers: WorkerModel[]) => void): () => void {
    return WorkerService.pollAdminList(
      callback,
      { action: 'list_pending' },
      'getRegistrationRequests',
      ADMIN_POLL_INTERVAL_LIGHT_MS
    );
  }

  static getAllWorkersForAdmin(
    callback: (workers: WorkerModel[]) => void,
    onFetchError?: (message: string | null) => void
  ): () => void {
    return WorkerService.pollAdminList(
      callback,
      { action: 'list_all' },
      'getAllWorkersForAdmin',
      ADMIN_POLL_INTERVAL_HEAVY_MS,
      onFetchError
    );
  }

  static getWorkersByStatus(status: string, callback: (workers: WorkerModel[]) => void): () => void {
    return WorkerService.pollAdminList(
      callback,
      { action: 'list_by_status', status },
      'getWorkersByStatus',
      ADMIN_POLL_INTERVAL_LIGHT_MS
    );
  }

  /**
   * Polling con dedupe: solo dispara el callback cuando cambia el hash compacto del set
   * (id + status + updated_at). Evita re-renders innecesarios y cascadas de useEffect
   * sobre `allWorkers` cuando los datos no cambiaron entre polls.
   */
  private static pollAdminList(
    callback: (workers: WorkerModel[]) => void,
    body: Record<string, unknown>,
    label: string,
    intervalMs: number,
    onFetchError?: (message: string | null) => void
  ): () => void {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastHash = '';
    let firstEmit = true;
    let lastReportedErr = '';

    const load = async () => {
      try {
        const res = await invokeAdminWorkers<{ data?: unknown[] }>(body);
        if (cancelled) return;
        lastReportedErr = '';
        onFetchError?.(null);
        const rows = Array.isArray(res?.data) ? res.data : [];

        // Hash compacto: detecta inserts, deletes y cambios de status sin reserializar
        // toda la fila. Si los timestamps no están disponibles, igual cambia la longitud
        // o el conjunto de ids.
        const hash = rows
          .map((r: any) => `${r?.id ?? ''}:${r?.status ?? ''}:${r?.processed_at ?? r?.created_at ?? ''}`)
          .sort()
          .join('|');

        if (!firstEmit && hash === lastHash) {
          // Sin cambios; no disparamos setState para evitar re-renders en cadena.
          return;
        }

        lastHash = hash;
        firstEmit = false;
        callback(rows.map((row: any) => workerFromRow(row, row.id)));
      } catch (e) {
        if (!cancelled) {
          const msg = (e as Error).message;
          console.error(`[${SUPABASE_LOG_TAG}] ${label} error:`, msg);
          if (firstEmit) {
            firstEmit = false;
            callback([]);
          }
          if (onFetchError && msg !== lastReportedErr) {
            lastReportedErr = msg;
            onFetchError(msg);
          }
        }
      } finally {
        if (!cancelled) {
          timer = setTimeout(() => void load(), intervalMs);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }

  static async approveRequest(workerId: string, adminId: string): Promise<void> {
    await WorkerService.updateWorkerStatus(workerId, 'approved', adminId);
  }

  static async rejectRequest(workerId: string, adminId: string, reason: string): Promise<void> {
    await WorkerService.updateWorkerStatus(workerId, 'rejected', adminId, reason);
  }

  /** Deshabilita la cuenta por ser menor de edad, o la vuelve a habilitar como pendiente. */
  static async setWorkerMinor(worker: Pick<WorkerModel, 'id' | 'uid'>, minor: boolean): Promise<void> {
    await invokeAdminWorkers({ action: 'set_minor', workerId: worker.id, uid: worker.uid, minor });
  }

  static async updateWorkerStatus(
    workerId: string,
    status: WorkerModel['status'],
    adminId: string,
    reason?: string
  ): Promise<void> {
    await invokeAdminWorkers({
      action: 'update_status',
      workerId,
      status,
      approvedBy: adminId || undefined,
      rejectionReason: status === 'rejected' ? reason ?? 'Rechazado por admin' : null,
    });
  }
}

export default WorkerService;
