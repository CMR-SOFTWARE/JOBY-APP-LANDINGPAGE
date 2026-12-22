/** Topes de uso guardados en la base (migración 011). */
export type Limits = { hourPerCaller: number | null; day: number | null; month: number | null };
export type Verdict = 'ok' | 'caller' | 'day' | 'month' | 'unavailable';

/** Identifica la conexión sin guardar la IP. `cf-connecting-ip` lo pone Cloudflare, no quien llama. */
async function callerId(req: Request, secret: string): Promise<string> {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'sin-ip';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(ip)));
  return Array.from(sig.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function takeQuota(req: Request, action: string, limits: Limits): Promise<Verdict> {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return 'unavailable';
  try {
    const res = await fetch(`${url}/rest/v1/rpc/take_api_quota`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        p_action: action,
        p_caller: await callerId(req, key),
        p_hour_per_caller: limits.hourPerCaller,
        p_day: limits.day,
        p_month: limits.month,
      }),
    });
    if (!res.ok) {
      console.error('[quota]', action, res.status, await res.text());
      return 'unavailable';
    }
    return (await res.json()) as Verdict;
  } catch (e) {
    console.error('[quota]', action, e);
    return 'unavailable';
  }
}
