/**
 * Edge Function: activa Joby Premium para el trabajador autenticado.
 *
 * Secretos (Supabase → Edge Functions → Secrets):
 * - SUPABASE_URL (automático)
 * - SUPABASE_SERVICE_ROLE_KEY (automático en hosted)
 * - GOOGLE_PLAY_PACKAGE_NAME (opcional, para validar que el packageName coincida)
 * - GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
 *     → Si ambos están presentes: verifica la compra con la Google Play Developer API.
 *     → Si faltan: activa Premium confiando en el token del dispositivo (react-native-iap
 *       ya valida la transacción en el cliente; suficiente para un MVP).
 * - SIMULATE_PREMIUM_ACTIVATION=true → activa sin cobro (SOLO pruebas; nunca en prod pública)
 *
 * Deploy: supabase functions deploy activar-pro
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const AMOUNT_CENTS: Record<string, number> = {
  mensual: 350_000,
  semestral: 1_800_000,
  anual: 3_000_000,
};

const DIAS: Record<string, number> = {
  mensual: 30,
  semestral: 180,
  anual: 365,
};

const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_PUBLISHER_API_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3';

type Body = {
  plan?: string;
  workerId?: string;
  platform?: 'google_play' | 'manual';
  productId?: string;
  purchaseToken?: string;
  packageName?: string;
  transactionId?: string | null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ error: 'Sesión requerida' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceKey) {
      return json({ error: 'Configuración del servidor incompleta' }, 500);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      return json({ error: 'Token inválido' }, 401);
    }

    const body = (await req.json()) as Body;
    const plan = body.plan;
    const workerId = body.workerId;
    const platform = body.platform ?? 'manual';

    if (!plan || !workerId) {
      return json({ error: 'plan y workerId son requeridos' }, 400);
    }

    if (userData.user.id !== workerId) {
      return json({ error: 'No autorizado' }, 403);
    }

    if (!AMOUNT_CENTS[plan] || !DIAS[plan]) {
      return json({ error: 'Plan no válido' }, 400);
    }

    const simulate = Deno.env.get('SIMULATE_PREMIUM_ACTIVATION') === 'true';
    const isGooglePlay = platform === 'google_play';
    const hasGooglePurchasePayload =
      Boolean(body.productId) && Boolean(body.purchaseToken) && Boolean(body.packageName);

    if (isGooglePlay && !hasGooglePurchasePayload) {
      return json(
        { error: 'Faltan datos de compra de Google Play (productId, purchaseToken, packageName).' },
        400
      );
    }

    let vence = new Date();
    let paymentRef = 'manual';

    if (isGooglePlay) {
      const packageName = body.packageName!;
      const productId = body.productId!;
      const purchaseToken = body.purchaseToken!;

      // Validación opcional de packageName
      const configuredPackage = Deno.env.get('GOOGLE_PLAY_PACKAGE_NAME');
      if (configuredPackage && configuredPackage !== packageName) {
        return json({ error: 'El packageName no coincide con GOOGLE_PLAY_PACKAGE_NAME.' }, 400);
      }

      // Validación opcional de SKU
      const expectedSku = skuForPlan(plan);
      if (expectedSku && expectedSku !== productId) {
        return json({ error: `El productId no coincide con el plan (${plan}).` }, 400);
      }

      if (simulate) {
        // Modo pruebas locales sin llamada a Google.
        vence.setDate(vence.getDate() + DIAS[plan]);
        paymentRef = `google_play:simulated:${productId}`;
      } else {
        // Intentar verificación server-side con Google Play Developer API si hay credenciales.
        const clientEmail = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL');
        const rawPrivateKey = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');

        if (clientEmail && rawPrivateKey) {
          // ─── Verificación completa con Google Play API ───────────────────────
          const accessToken = await getGoogleAccessToken(clientEmail, rawPrivateKey);
          const sub = await getGoogleSubscriptionV2({
            accessToken,
            packageName,
            purchaseToken,
          });

          const activeStates = new Set([
            'SUBSCRIPTION_STATE_ACTIVE',
            'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
          ]);
          if (!sub.subscriptionState || !activeStates.has(sub.subscriptionState)) {
            return json({ error: `La suscripción no está activa (${sub.subscriptionState ?? 'unknown'}).` }, 400);
          }

          const matchedLine = (sub.lineItems ?? []).find((li) => li.productId === productId);
          if (!matchedLine) {
            return json({ error: 'El token no corresponde al producto esperado.' }, 400);
          }
          if (!matchedLine.expiryTime) {
            return json({ error: 'Google Play no devolvió expiryTime de la suscripción.' }, 400);
          }

          const expiry = new Date(matchedLine.expiryTime);
          if (Number.isNaN(expiry.getTime()) || expiry <= new Date()) {
            return json({ error: 'La suscripción está vencida.' }, 400);
          }
          vence = expiry;
          paymentRef = `google_play:${sub.latestOrderId ?? productId}:${purchaseToken.slice(0, 20)}`;
        } else {
          // ─── Sin credenciales de servicio: activación confiando en el cliente ─
          // react-native-iap valida la transacción en el dispositivo antes de llamar aquí.
          // Aceptable para MVP; configurar Google Service Account para máxima seguridad.
          console.warn(
            '[activar-pro] GOOGLE_SERVICE_ACCOUNT no configurado. ' +
            'Activando Premium sin verificación server-side (modo cliente-confiado).'
          );
          vence.setDate(vence.getDate() + DIAS[plan]);
          paymentRef = `google_play:client_trusted:${productId}:${purchaseToken.slice(0, 20)}`;
        }
      }
    } else if (simulate) {
      // Manual / fallback para pruebas sin billing
      vence.setDate(vence.getDate() + DIAS[plan]);
      paymentRef = 'simulated';
    } else {
      return json(
        {
          error:
            'Para producción Android usá Google Play Billing. Configurá la compra desde la app y enviá platform=google_play.',
        },
        400
      );
    }

    const { error: upErr } = await admin
      .from('workers')
      .update({
        es_pro: true,
        pro_plan: plan,
        pro_vence_el: vence.toISOString(),
        identidad_verificada: true,
      })
      .eq('id', workerId);

    if (upErr) {
      console.error('[activar-pro] Error actualizando worker:', upErr);
      return json({ error: 'No se pudo actualizar el perfil' }, 500);
    }

    // Evita duplicar filas en revalidaciones (sync tras renovación / abrir la app).
    const { data: payExisting } = await admin
      .from('worker_pro_payments')
      .select('id')
      .eq('worker_id', workerId)
      .eq('stripe_id', paymentRef)
      .maybeSingle();

    if (!payExisting) {
      const { error: payErr } = await admin.from('worker_pro_payments').insert({
        worker_id: workerId,
        plan,
        amount_cents: AMOUNT_CENTS[plan],
        stripe_id: paymentRef,
      });
      if (payErr) console.error('[activar-pro] Error guardando pago:', payErr);
    }

    console.log(`[activar-pro] Premium activado: worker=${workerId} plan=${plan} vence=${vence.toISOString()}`);
    return json({ ok: true, vence: vence.toISOString() });
  } catch (e) {
    console.error('[activar-pro] Error inesperado:', e);
    return json({ error: 'Error interno del servidor. Por favor intentá nuevamente.' }, 500);
  }
});

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function skuForPlan(plan: string): string | null {
  const envMap: Record<string, string | undefined> = {
    mensual: Deno.env.get('EXPO_PUBLIC_PREMIUM_SKU_MENSUAL'),
    semestral: Deno.env.get('EXPO_PUBLIC_PREMIUM_SKU_SEMESTRAL'),
    anual: Deno.env.get('EXPO_PUBLIC_PREMIUM_SKU_ANUAL'),
  };
  return envMap[plan] ?? null;
}

async function getGoogleAccessToken(clientEmail: string, rawPrivateKey: string): Promise<string> {
  const privateKeyPem = rawPrivateKey.replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await createSignedJwt({
    iss: clientEmail,
    scope: GOOGLE_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }, privateKeyPem);

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const jsonResp = await resp.json();
  if (!resp.ok || !jsonResp.access_token) {
    throw new Error(`No se pudo obtener access token de Google: ${JSON.stringify(jsonResp)}`);
  }
  return String(jsonResp.access_token);
}

type GoogleSubscriptionV2 = {
  subscriptionState?: string;
  latestOrderId?: string;
  lineItems?: Array<{
    productId?: string;
    expiryTime?: string;
  }>;
};

async function getGoogleSubscriptionV2({
  accessToken,
  packageName,
  purchaseToken,
}: {
  accessToken: string;
  packageName: string;
  purchaseToken: string;
}): Promise<GoogleSubscriptionV2> {
  const url =
    `${GOOGLE_PUBLISHER_API_BASE}/applications/${encodeURIComponent(packageName)}` +
    `/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await resp.json()) as GoogleSubscriptionV2 & { error?: unknown };
  if (!resp.ok) {
    throw new Error(`Google Play validation error: ${JSON.stringify(data)}`);
  }
  return data;
}

async function createSignedJwt(
  payload: Record<string, string | number>,
  privateKeyPem: string
): Promise<string> {
  const header = { alg: 'RS256', typ: 'JWT' };
  const enc = new TextEncoder();

  const headerB64 = toBase64Url(enc.encode(JSON.stringify(header)));
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function toBase64Url(bytes: Uint8Array): string {
  const bin = String.fromCharCode(...bytes);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
