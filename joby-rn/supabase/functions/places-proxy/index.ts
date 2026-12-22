/**
 * Único camino de la app hacia Google. La clave queda en el servidor y cada consulta pasa por un tope,
 * para no salir de lo gratuito. Si el contador no responde, NO se consulta a Google.
 *
 * Requiere la migración 011 en el proyecto de clientes, aplicada ANTES del deploy:
 *   supabase functions deploy places-proxy --project-ref <ref>
 */
import { takeQuota, type Limits } from '../_shared/quota.ts';
import { keywordFor } from './keywords.ts';

const MAPS = 'https://maps.googleapis.com/maps/api';
const MAX_RADIUS = 5000;

/**
 * Gratis por mes en Google (12/2026): Geocoding 10.000 · fotos 1.000 · locales 1.000
 * (cada búsqueda de locales incluye puntaje y horario, que tienen ese tope).
 */
const LIMITS: Record<'geocode' | 'nearby' | 'photo', Limits> = {
  geocode: { hourPerCaller: 20, day: 300, month: 9000 },
  nearby: { hourPerCaller: 15, day: 60, month: 900 },
  photo: { hourPerCaller: 30, day: 60, month: 900 },
};

/** Rubros que usa la app (ListWorkerScreen). Cualquier otro tipo se rechaza. Los demás rubros van por palabra (keywords.ts). */
const TYPES = new Set([
  'plumber', 'electrician', 'locksmith', 'hardware_store', 'moving_company', 'lawyer', 'accounting',
  'real_estate_agency', 'dentist', 'doctor', 'veterinary_care', 'pharmacy', 'hair_care', 'beauty_salon',
  'car_repair', 'restaurant', 'lodging', 'clothing_store', 'furniture_store', 'school', 'spa',
]);

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const inArgentina = (lat: unknown, lng: unknown) =>
  typeof lat === 'number' && typeof lng === 'number' && lat >= -56 && lat <= -21 && lng >= -74 && lng <= -53;

/** Arma la dirección de Google o devuelve null si el pedido no es válido. */
function googleUrl(p: Record<string, unknown>, key: string): string | null {
  if (p.action === 'geocode') {
    const address = typeof p.address === 'string' ? p.address.trim() : '';
    if (!address || address.length > 150) return null;
    return `${MAPS}/geocode/json?${new URLSearchParams({ address, language: 'es', region: 'ar', key })}`;
  }
  if (p.action === 'nearby') {
    if (!inArgentina(p.lat, p.lng)) return null;
    const keyword = keywordFor(p.area);
    if (!keyword && !TYPES.has(String(p.type))) return null;
    const radius = Math.min(Math.max(Number(p.radius) || MAX_RADIUS, 100), MAX_RADIUS);
    return `${MAPS}/place/nearbysearch/json?${new URLSearchParams({
      location: `${p.lat},${p.lng}`, radius: String(radius), language: 'es', key,
      ...(keyword ? { keyword } : { type: String(p.type) }),
    })}`;
  }
  if (p.action === 'photo') {
    const ref = typeof p.ref === 'string' ? p.ref : '';
    if (!/^[\w-]{20,2000}$/.test(ref)) return null;
    return `${MAPS}/place/photo?${new URLSearchParams({ maxwidth: '200', photo_reference: ref, key })}`;
  }
  return null;
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  const key = Deno.env.get('GOOGLE_PLACES_API_KEY');
  if (!key) return json({ error: 'GOOGLE_PLACES_API_KEY no configurada en Edge Functions.' }, 500);

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'Body inválido o no es JSON.' }, 400);
  }
  if (payload?.action === 'ping') return json({ ok: true, keyPresent: true });

  // Rubro nuevo que todavía no tiene palabra: se avisa sin gastar una consulta.
  if (payload?.action === 'nearby' && payload.area && !keywordFor(payload.area)) {
    return json({ data: { status: 'UNKNOWN_AREA' } });
  }

  const url = payload && googleUrl(payload, key);
  if (!url) return json({ error: 'Pedido inválido.' }, 400);

  const action = payload.action as keyof typeof LIMITS;
  const verdict = await takeQuota(req, action, LIMITS[action]);
  if (verdict === 'unavailable') return json({ error: 'Control de uso no disponible.' }, 503);
  if (verdict !== 'ok') {
    console.warn('[places-proxy] tope alcanzado', action, verdict);
    return json({ error: 'Tope de consultas alcanzado.', limit: verdict }, 429);
  }

  try {
    if (action === 'photo') {
      // Google responde con la dirección pública de la imagen, que no lleva la clave.
      const location = (await fetch(url, { redirect: 'manual' })).headers.get('location');
      return location ? json({ url: location }) : json({ error: 'Foto no disponible.' }, 404);
    }
    const data = await (await fetch(url)).json();
    if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
      console.error('[places-proxy]', action, data.status, data.error_message ?? '');
    }
    return json({ data });
  } catch (e) {
    // El detalle puede incluir la URL con la clave: no se devuelve ni se registra.
    console.error('[places-proxy] falló la consulta a Google:', action, e instanceof Error ? e.name : '');
    return json({ error: 'No se pudo consultar a Google.' }, 502);
  }
}

Deno.serve(handler);
