import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { resilientFetch } from './resilientFetch';

/** Prefijo único para filtrar en Logcat: `adb logcat | findstr JobySupabase` */
export const SUPABASE_LOG_TAG = 'JobySupabase';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const workerSupabaseUrl = process.env.EXPO_PUBLIC_WORKER_SUPABASE_URL ?? '';
const workerSupabaseAnonKey = process.env.EXPO_PUBLIC_WORKER_SUPABASE_ANON_KEY ?? '';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Configura EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en .env (Supabase → Settings → API).'
  );
}

export const clientSupabaseAnonKey = supabaseAnonKey;
export const workerSupabaseUrlExport = workerSupabaseUrl;
export const workerSupabaseAnonKeyExport = workerSupabaseAnonKey;

/** Las Edge Functions de Supabase requieren apikey JWT (`eyJ...`), no `sb_publishable_`. */
export function assertJwtAnonKey(key: string, label: string): void {
  if (!key) return;
  if (key.startsWith('sb_publishable_')) {
    throw new Error(
      `${label} usa sb_publishable_; reemplazalo por la anon key JWT del dashboard (Settings → API).`
    );
  }
}

const isWeb = Platform.OS === 'web';

/** Dirección con la que se abrió la web. Se guarda acá porque Supabase borra el token de la URL apenas lo lee. */
export const initialWebUrl = isWeb && typeof window !== 'undefined' ? window.location.href : null;

/**
 * En web los dos clientes leen el token que viene en la URL (Google, recuperar contraseña).
 * Solo debe leerlo el dueño del enlace: el otro lo rechaza y borra su propia sesión.
 */
const isWorkerAuthLink =
  isWeb && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('role') === 'worker';

/**
 * IMPORTANTE: hay dos backends separados.
 * - `supabase` => plataforma cliente
 * - `workerSupabase` => plataforma trabajador
 *
 * No mezclar clientes entre flujos para evitar logins cruzados.
 */

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // React Native: sin storage explícito la sesión no persiste entre reinicios del build nativo.
    storage: isWeb ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: isWeb && !isWorkerAuthLink,
  },
  global: { fetch: resilientFetch },
});

const hasWorkerConfig = Boolean(workerSupabaseUrl && workerSupabaseAnonKey);

export const workerSupabase = hasWorkerConfig
  ? createClient(workerSupabaseUrl, workerSupabaseAnonKey, {
      auth: {
        storage: isWeb ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: isWorkerAuthLink,
      },
      global: { fetch: resilientFetch },
    })
  : supabase;

/**
 * Trabajadores vistos por el público: siempre como visitante, aunque haya un trabajador con sesión.
 * Con su sesión, la base solo le muestra su propia fila (014_lock_workers.sql).
 */
export const publicWorkerSupabase = createClient(workerSupabaseUrl || supabaseUrl, workerSupabaseAnonKey || supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'joby-public-workers' },
  global: { fetch: resilientFetch },
});

// En nativo los timers se congelan en segundo plano: sin esto el token vence
// y la primera consulta al volver a la app falla.
if (!isWeb) {
  const clients = hasWorkerConfig ? [supabase, workerSupabase] : [supabase];
  AppState.addEventListener('change', (state) => {
    for (const client of clients) {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    }
  });
}
