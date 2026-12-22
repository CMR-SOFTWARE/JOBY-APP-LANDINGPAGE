/**
 * Reportes de la app: recibirlos, avisar por correo y revisarlos en el panel. Va en el proyecto de CLIENTES.
 *
 * Acciones (body.action):
 *   - 'send'        cualquiera, con o sin cuenta.
 *   - 'list'        solo administradores.
 *   - 'set_status'  solo administradores.
 *
 * Secretos: ADMIN_EMAILS, RESEND_API_KEY y, opcional, REPORTS_EMAIL_TO.
 * Requiere las migraciones 010 y 011.
 *   supabase functions deploy reports --project-ref <ref>
 */
import { currentUser, requireAdmin } from '../_shared/admin.ts';
import { takeQuota } from '../_shared/quota.ts';

const CATEGORIES: Record<string, string> = {
  csae: 'Abuso o explotación infantil',
  acoso: 'Acoso o amenazas',
  fraude: 'Estafa o perfil falso',
  contenido: 'Contenido inapropiado',
  otro: 'Otro motivo',
};
const STATUSES = ['nuevo', 'resuelto'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Configuración del servidor incompleta.' }, 500);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido.' }, 400);
  }

  const db = (path: string, init: RequestInit = {}) =>
    fetch(`${url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...init.headers },
    });

  if (body?.action === 'send') {
    const category = text(body.category, 20);
    const details = text(body.details, 2000);
    if (!Object.hasOwn(CATEGORIES, category) || details.length < 10) return json({ error: 'Reporte incompleto.' }, 400);

    // Si el contador falla, el reporte entra igual: perder uno es peor que recibir de más.
    if ((await takeQuota(req, 'report', { hourPerCaller: 5, day: null, month: null })) === 'caller') {
      return json({ error: 'Enviaste varios reportes seguidos. Probá de nuevo en una hora.' }, 429);
    }

    const reportedName = text(body.workerName, 200);
    const saved = await db('content_reports', {
      method: 'POST',
      body: JSON.stringify({
        category,
        details,
        contact: text(body.contact, 200) || null,
        reported_worker_id: text(body.workerId, 100) || null,
        reported_name: reportedName || null,
        reporter_id: (await currentUser(req, { url, key }))?.id ?? null,
      }),
    });
    if (!saved.ok) {
      console.error('[reports] guardar:', saved.status, await saved.text());
      return json({ error: 'No se pudo guardar el reporte.' }, 500);
    }
    await notify(req, category, reportedName);
    return json({ ok: true });
  }

  if (body?.action !== 'list' && body?.action !== 'set_status') return json({ error: 'Acción no soportada.' }, 400);

  const access = await requireAdmin(req, { url, key });
  if ('error' in access) return json({ error: access.error }, access.status);

  if (body.action === 'list') {
    const res = await db(
      'content_reports?select=id,created_at,category,details,contact,reported_worker_id,reported_name,status&order=created_at.desc&limit=200'
    );
    if (!res.ok) {
      console.error('[reports] listar:', res.status, await res.text());
      return json({ error: 'No se pudieron leer los reportes.' }, 500);
    }
    return json({ data: await res.json() });
  }

  const id = text(body.id, 40);
  const status = text(body.status, 20);
  if (!UUID.test(id) || !STATUSES.includes(status)) return json({ error: 'Datos inválidos.' }, 400);
  const done = status === 'resuelto';
  const res = await db(`content_reports?id=eq.${id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status, resolved_at: done ? new Date().toISOString() : null, resolved_by: done ? access.user.id : null }),
  });
  if (!res.ok) {
    console.error('[reports] actualizar:', res.status, await res.text());
    return json({ error: 'No se pudo actualizar el reporte.' }, 500);
  }
  return (await res.json()).length ? json({ ok: true }) : json({ error: 'Ese reporte ya no existe.' }, 404);
}

/**
 * Aviso por correo. No incluye el relato ni el contacto: son datos sensibles y se leen en el panel.
 * Si falla, el reporte ya quedó guardado.
 */
async function notify(req: Request, category: string, reportedName: string): Promise<void> {
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey) {
    console.error('[reports] falta RESEND_API_KEY: no se envió el aviso');
    return;
  }
  // Resend regala 100 correos por día.
  const verdict = await takeQuota(req, 'report_email', { hourPerCaller: null, day: 90, month: 2500 });
  if (verdict !== 'ok') {
    console.warn('[reports] aviso no enviado:', verdict);
    return;
  }
  const urgent = category === 'csae';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: 'Joby <onboarding@resend.dev>',
        to: [Deno.env.get('REPORTS_EMAIL_TO') || 'jobyoficio@gmail.com'],
        subject: `${urgent ? 'URGENTE: ' : ''}Nuevo reporte en Joby (${CATEGORIES[category]})`,
        text: [
          `Motivo: ${CATEGORIES[category]}`,
          `Perfil reportado: ${reportedName.replace(/\s+/g, ' ') || 'no indicado'}`,
          '',
          'Entrá al panel de administración de Joby, pestaña Reportes, para leerlo y resolverlo.',
        ].join('\n'),
      }),
    });
    if (!res.ok) console.error('[reports] correo:', res.status, await res.text());
  } catch (e) {
    console.error('[reports] correo:', e instanceof Error ? e.name : '');
  }
}

Deno.serve(handler);
