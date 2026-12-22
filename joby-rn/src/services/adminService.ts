import { supabase } from '../config/supabase';

export type DisabledClient = { id: string; display_name: string | null; email: string | null };

/** Funciones del proyecto de clientes. El servidor verifica que quien llama sea administrador. */
async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T | undefined> {
  const { data, error } = await supabase.functions.invoke<{ data?: T }>(name, { body });
  if (error) throw error;
  return data?.data;
}

/** Nombres de clientes por id. */
export const getClientNames = async (ids: string[]) => (await invoke<Record<string, string>>('admin-names', { ids })) ?? {};

/** Clientes deshabilitados por ser menores de edad. */
export const listMinorClients = async () => (await invoke<DisabledClient[]>('age-check', { action: 'list' })) ?? [];

export const setClientMinor = (userId: string, minor: boolean) => invoke<void>('age-check', { action: 'set', userId, minor });
