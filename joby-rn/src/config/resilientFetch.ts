/**
 * fetch para Supabase con tiempo límite y reintentos.
 *
 * - Solo se reintentan lecturas (GET/HEAD): repetir un POST podría duplicar datos.
 * - Storage y Edge Functions tienen más margen porque suben imágenes.
 */
const READ_TIMEOUT_MS = 10_000;
const WRITE_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const RETRY_DELAYS_MS = [400, 1200];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return 'url' in input ? input.url : input.toString();
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit | undefined, ms: number) {
  const controller = new AbortController();
  const outer = init?.signal;
  const forwardAbort = () => controller.abort();
  if (outer?.aborted) controller.abort();
  outer?.addEventListener('abort', forwardAbort);
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', forwardAbort);
  }
}

export async function resilientFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const isRead = method === 'GET' || method === 'HEAD';
  const isHeavy = /\/(storage|functions)\/v1\//.test(urlOf(input));
  const timeout = isHeavy ? UPLOAD_TIMEOUT_MS : isRead ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS;
  const retries = isRead ? RETRY_DELAYS_MS.length : 0;

  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchWithTimeout(input, init, timeout);
      if (res.status < 500 || attempt >= retries) return res;
    } catch (error) {
      if (init?.signal?.aborted || attempt >= retries) throw error;
    }
    await wait(RETRY_DELAYS_MS[attempt]);
  }
}
