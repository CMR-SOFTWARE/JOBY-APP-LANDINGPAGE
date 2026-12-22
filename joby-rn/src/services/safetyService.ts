import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';

export const REPORT_CATEGORIES = [
  { id: 'csae', label: 'Abuso o explotación infantil' },
  { id: 'acoso', label: 'Acoso o amenazas' },
  { id: 'fraude', label: 'Estafa o perfil falso' },
  { id: 'contenido', label: 'Contenido inapropiado' },
  { id: 'otro', label: 'Otro motivo' },
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]['id'];

export type Report = {
  id: string;
  created_at: string;
  category: ReportCategory;
  details: string;
  contact: string | null;
  reported_worker_id: string | null;
  reported_name: string | null;
  status: 'nuevo' | 'resuelto';
};

/** Llama a la Edge Function `reports` (proyecto de clientes) y traduce sus errores. */
async function callReports<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('reports', { body });
  if (!error) return data as T;
  const reply = await (error as { context?: Response }).context?.json?.().catch(() => null);
  throw new Error(typeof reply?.error === 'string' ? reply.error : 'No se pudo conectar. Probá de nuevo.');
}

export async function sendReport(report: {
  category: ReportCategory;
  details: string;
  contact?: string;
  workerId?: string;
  workerName?: string;
}): Promise<void> {
  await callReports({ action: 'send', ...report });
}

/** Solo administradores: lo verifica el servidor. */
export async function listReports(): Promise<Report[]> {
  return (await callReports<{ data: Report[] }>({ action: 'list' })).data;
}

export async function setReportStatus(id: string, status: Report['status']): Promise<void> {
  await callReports({ action: 'set_status', id, status });
}

/** Borra la cuenta con sesión activa en `client` y cierra la sesión local. */
export async function deleteAccount(client: SupabaseClient): Promise<void> {
  const { data, error } = await client.functions.invoke<{ ok?: boolean; error?: string }>('delete-account', {
    body: {},
  });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error || 'No se pudo borrar la cuenta');
  await client.auth.signOut({ scope: 'local' });
}
