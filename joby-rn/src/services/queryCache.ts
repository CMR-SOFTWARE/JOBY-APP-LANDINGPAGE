import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Caché de lecturas públicas: la pantalla se dibuja con lo último conocido
 * y se actualiza cuando responde la red. No guardar acá datos privados.
 */
const PREFIX = 'joby_cache_v1:';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const memory = new Map<string, unknown[]>();

export async function readRows(key: string): Promise<Record<string, any>[] | null> {
  const hit = memory.get(key);
  if (hit) return hit as Record<string, any>[];
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; rows: Record<string, any>[] };
    if (!Array.isArray(parsed.rows) || Date.now() - parsed.at > MAX_AGE_MS) return null;
    memory.set(key, parsed.rows);
    return parsed.rows;
  } catch {
    return null;
  }
}

export function writeRows(key: string, rows: Record<string, any>[]): void {
  memory.set(key, rows);
  void AsyncStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), rows })).catch(() => {});
}

/** Agrupa ráfagas de eventos realtime en una sola recarga. */
export function debounce(fn: () => void, ms: number): { run: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return {
    run: () => {
      cancel();
      timer = setTimeout(fn, ms);
    },
    cancel,
  };
}
