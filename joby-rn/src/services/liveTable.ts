import type { SupabaseClient } from '@supabase/supabase-js';
import { debounce, readRows, writeRows } from './queryCache';

export type LiveError = { code?: string; message: string };
type Rows = Record<string, any>[];

/**
 * Lectura "caché primero, red después" + recarga por realtime.
 * Si la red falla y hay caché, se conservan los datos en pantalla.
 */
export function liveRows(options: {
  client: SupabaseClient;
  table: string;
  cacheKey: string;
  query: () => PromiseLike<{ data: unknown; error: LiveError | null }>;
  onRows: (rows: Rows, error: LiveError | null) => void;
}): () => void {
  const { client, table, cacheKey, query, onRows } = options;
  let cancelled = false;
  let shown: Rows | null = null;
  let lastRequest = 0;
  let fromNetwork = false;

  const load = async () => {
    const request = ++lastRequest;
    let data: Rows | null = null;
    let error: LiveError | null = null;
    try {
      const res = await query();
      data = (res.data as Rows | null) ?? null;
      error = res.error;
    } catch (e) {
      error = { message: e instanceof Error ? e.message : String(e) };
    }
    if (cancelled || request !== lastRequest) return;
    if (error) {
      const fallback = shown ?? (await readRows(cacheKey)) ?? [];
      if (!cancelled && request === lastRequest) onRows(fallback, error);
      return;
    }
    fromNetwork = true;
    shown = data ?? [];
    writeRows(cacheKey, shown);
    onRows(shown, null);
  };

  void readRows(cacheKey).then((rows) => {
    if (cancelled || fromNetwork || !rows?.length) return;
    shown = rows;
    onRows(rows, null);
  });
  void load();

  const reload = debounce(() => void load(), 1500);
  const channel = client
    .channel(`${table}_${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table }, reload.run)
    .subscribe();

  return () => {
    cancelled = true;
    reload.cancel();
    void client.removeChannel(channel);
  };
}
