/**
 * Registro público de trabajador: cuenta activa sin flujo de “validar email” (sin link en bandeja).
 * e inserta fila en `workers` (pending) + notificación admin.
 *
 * Deploy: supabase functions deploy register-worker --no-verify-jwt
 * (o [functions.register-worker] verify_jwt = false en config.toml)
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { takeQuota } from '../_shared/quota.ts';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type WorkerBody = {
  /** Lo que ven los clientes: la persona o, si es un local, el nombre del local. */
  name: string;
  /** Solo locales: la persona que se registra. Las versiones viejas de la app no lo envían. */
  ownerName?: string;
  phone: string;
  document?: string;
  category: string;
  description?: string;
  imageUrl?: string;
  areaIds: string[];
  city: string;
  province: string;
  location?: { latitude?: number; longitude?: number };
};

type ReqBody = {
  email?: string;
  password?: string;
  /** DD/MM/AAAA. Se verifica y no se guarda. Las versiones viejas de la app no la envían. */
  birthDate?: string;
  /** Versión de los términos que aceptó (`src/constants/legal.ts`). */
  termsVersion?: string;
  /** Imagen opcional (registro sin sesión: el cliente envía base64 y la función sube con service role). */
  profileImageBase64?: string;
  profileImageMime?: string;
  worker?: WorkerBody;
};

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const BUCKET = 'joby';

/** true si la fecha es inválida o la persona tiene menos de 18 años. */
function isUnder18(value: string): boolean {
  const [, day, month, year] = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? [];
  if (!year) return true;
  const turns18 = Date.UTC(Number(year) + 18, Number(month) - 1, Number(day));
  return turns18 > Date.now();
}

async function uploadProfileImageFromBase64(
  admin: ReturnType<typeof createClient>,
  workerId: string,
  base64Raw: string,
  mimeRaw: string
): Promise<string | null> {
  const mime = (mimeRaw || 'image/jpeg').trim();
  const ext = mime.includes('png')
    ? 'png'
    : mime.includes('webp')
      ? 'webp'
      : 'jpg';

  let binary: Uint8Array;
  try {
    const cleaned = base64Raw.replace(/\s/g, '');
    binary = Uint8Array.from(atob(cleaned), (c) => c.charCodeAt(0));
  } catch {
    console.warn('[register-worker] base64 imagen inválido');
    return null;
  }

  if (binary.length > MAX_PROFILE_IMAGE_BYTES) {
    console.warn('[register-worker] imagen demasiado grande');
    return null;
  }

  const path = `profile_images/${workerId}_${Date.now()}.${ext}`;
  const bodyBlob = new Blob([binary], { type: mime });
  const { error } = await admin.storage.from(BUCKET).upload(path, bodyBlob, {
    upsert: true,
    contentType: mime,
  });

  if (error) {
    console.error('[register-worker] storage:', error);
    return null;
  }

  const { data } = admin.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

function mapWorkerToRow(workerId: string, emailNorm: string, password: string, w: WorkerBody): Record<string, unknown> {
  const lat = w.location?.latitude ?? 0;
  const lng = w.location?.longitude ?? 0;
  const now = new Date().toISOString();
  return {
    id: workerId,
    uid: workerId,
    name: w.name.trim(),
    owner_name: (w.ownerName ?? '').trim() || null,
    image_url: w.imageUrl ?? '',
    rating: 0,
    description: (w.description ?? '').trim(),
    phone: (w.phone ?? '').trim(),
    email: emailNorm,
    category: w.category || 'Particular',
    area_ids: Array.isArray(w.areaIds) ? w.areaIds : [],
    location_lat: lat,
    location_lng: lng,
    is_available: false,
    status: 'pending',
    rejection_reason: null,
    approved_by: null,
    processed_at: null,
    created_at: now,
    document: (w.document ?? '').trim() || null,
    password,
    city: (w.city ?? '').trim(),
    province: (w.province ?? '').trim(),
    country: null,
    geohash: null,
    last_location_update: null,
    profession: '',
    availability_status: 'offline',
    last_seen: null,
    max_job_distance: 20,
    es_pro: false,
    pro_plan: null,
    pro_vence_el: null,
    visitas_mes: 0,
    contactos_mes: 0,
    identidad_verificada: false,
    matricula_verificada: false,
    tiempo_respuesta_hrs: 24,
    ranking_rubro: null,
  };
}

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

  let body: ReqBody;
  try {
    body = (await req.json()) as ReqBody;
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  const emailRaw = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';
  const w = body.worker;

  if (!emailRaw || !password || password.length < 6) {
    return json({ error: 'Email y contraseña válidos son requeridos (mínimo 6 caracteres).' }, 400);
  }
  if (body.birthDate !== undefined && isUnder18(String(body.birthDate))) {
    return json({ error: 'Tenés que ser mayor de 18 años para registrarte.' }, 400);
  }
  if (!w || typeof w !== 'object') {
    return json({ error: 'Faltan datos del trabajador.' }, 400);
  }
  if (!(w.name ?? '').trim()) {
    return json({ error: 'El nombre es obligatorio.' }, 400);
  }
  if (!Array.isArray(w.areaIds) || w.areaIds.length === 0) {
    return json({ error: 'Debe seleccionar al menos un área.' }, 400);
  }
  if (!(w.city ?? '').trim() || !(w.province ?? '').trim()) {
    return json({ error: 'Ciudad y provincia son obligatorias.' }, 400);
  }

  // Frena registros en masa. Si el contador falla, se deja pasar: no hay que perder trabajadores reales.
  const verdict = await takeQuota(req, 'register', { hourPerCaller: 5, day: 200, month: null });
  if (verdict !== 'ok' && verdict !== 'unavailable') {
    return json({ error: 'Hay demasiados registros seguidos. Probá de nuevo más tarde.' }, 429);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let createdUserId: string | null = null;

  try {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: emailRaw,
      password,
      email_confirm: true,
      user_metadata: {
        user_type: 'worker',
        role: 'worker',
        // Sin fecha (versiones viejas de la app) queda sin confirmar y se le pregunta al entrar.
        ...(body.birthDate !== undefined ? { adult_confirmed_at: new Date().toISOString() } : {}),
        ...(/^\d{4}-\d{2}-\d{2}$/.test(String(body.termsVersion)) ? { terms_version: body.termsVersion } : {}),
      },
    });

    if (createErr || !created.user?.id) {
      const msg = createErr?.message ?? 'No se pudo crear el usuario';
      const low = msg.toLowerCase();
      if (
        low.includes('already') ||
        low.includes('registered') ||
        low.includes('exists') ||
        (createErr as { code?: string })?.code === 'email_exists'
      ) {
        return json({ error: 'Este email ya está registrado. Probá iniciar sesión.' }, 409);
      }
      console.error('[register-worker] createUser:', createErr);
      return json({ error: msg }, 400);
    }

    createdUserId = created.user.id;

    // Sin verificación por inbox: `email_confirm` en createUser suele alcanzar; en algunas versiones de GoTrue el
    // usuario queda sin `email_confirmed_at`. Forzamos confirmación vía Admin API antes de insertar en `workers`.
    const { error: confirmErr } = await admin.auth.admin.updateUserById(createdUserId, {
      email_confirm: true,
    });
    if (confirmErr) {
      const wasConfirmed = Boolean(created.user.email_confirmed_at);
      if (!wasConfirmed) {
        console.error('[register-worker] email_confirm (updateUserById):', confirmErr);
        await admin.auth.admin.deleteUser(createdUserId);
        createdUserId = null;
        return json(
          {
            error:
              confirmErr.message ??
              'No se pudo activar la cuenta sin verificación por email. Intentá nuevamente.',
          },
          500
        );
      }
      console.warn('[register-worker] updateUserById email_confirm (usuario ya confirmado):', confirmErr);
    }

    let workerPayload: WorkerBody = { ...w };
    const b64 = typeof body.profileImageBase64 === 'string' ? body.profileImageBase64.trim() : '';
    if (b64.length > 0) {
      const uploaded = await uploadProfileImageFromBase64(
        admin,
        createdUserId,
        b64,
        body.profileImageMime ?? 'image/jpeg'
      );
      if (uploaded) {
        workerPayload = { ...workerPayload, imageUrl: uploaded };
      }
    }

    const row = mapWorkerToRow(createdUserId, emailRaw, password, workerPayload);

    const { error: insErr } = await admin.from('workers').insert(row);
    if (insErr) {
      console.error('[register-worker] insert workers:', insErr);
      await admin.auth.admin.deleteUser(createdUserId);
      createdUserId = null;
      return json({ error: `No se pudo guardar el perfil: ${insErr.message}` }, 500);
    }

    const { error: pwdErr } = await admin.from('user_passwords').upsert(
      { email: emailRaw, password, updated_at: new Date().toISOString() },
      { onConflict: 'email' }
    );
    if (pwdErr) console.warn('[register-worker] user_passwords:', pwdErr);

    const { error: notifErr } = await admin.from('admin_notifications').insert({
      type: 'worker_registration_request',
      worker_id: createdUserId,
      worker_name: w.name.trim(),
      status: 'unread',
      created_at: new Date().toISOString(),
    });
    if (notifErr) console.warn('[register-worker] admin_notifications:', notifErr);

    return json({ ok: true, userId: createdUserId }, 200);
  } catch (e) {
    console.error('[register-worker] unexpected:', e);
    if (createdUserId) {
      try {
        await admin.auth.admin.deleteUser(createdUserId);
      } catch {
        /* ignore */
      }
    }
    return json({ error: 'Error interno del servidor. Intentá nuevamente.' }, 500);
  }
});
