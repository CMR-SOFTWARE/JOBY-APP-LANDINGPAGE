import { FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';

/**
 * Obtiene texto útil cuando `functions.invoke` devuelve error (p. ej. FunctionsHttpError).
 * El cliente de Supabase deja `context` como `Response` del fetch; antes se leía `.body`
 * que no existe y la app mostraba solo "Edge Function returned a non-2xx status code".
 */
export async function messageFromFunctionsInvokeError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const ctx = error.context;
    if (ctx instanceof Response) {
      const status = ctx.status;
      try {
        const text = (await ctx.clone().text()).trim();
        if (text) {
          try {
            const j = JSON.parse(text) as { error?: string; message?: string };
            if (typeof j.error === 'string' && j.error.trim()) return j.error.trim();
            if (typeof j.message === 'string' && j.message.trim()) return j.message.trim();
          } catch {
            return text.length > 400 ? `${text.slice(0, 400)}…` : text;
          }
        }
      } catch {
        /* seguir */
      }
      return `Error del servidor (HTTP ${status}). Revisá Supabase → Edge Functions → Logs.`;
    }
  }
  if (error instanceof FunctionsRelayError) {
    return 'No se pudo contactar a la Edge Function (relay). Verificá que esté desplegada y el proyecto correcto.';
  }
  if (error instanceof Error) return error.message;
  return String(error);
}
