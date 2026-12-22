import type { SupabaseClient, User } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';

/** Pantalla que pide la edad: primer ingreso con Google y cuentas que todavía no la confirmaron. */
export const AGE_GATE_ROUTE = '/auth/edad';

/** Las cuentas creadas antes de este control no tienen este dato: hay que preguntar. */
export const isAdultConfirmed = (user: User): boolean => Boolean(user.user_metadata?.adult_confirmed_at);

/** Guarda cuándo se confirmó, no la fecha de nacimiento. */
export async function confirmAdult(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.updateUser({ data: { adult_confirmed_at: new Date().toISOString() } });
  if (error) throw error;
}

/** Deshabilita la propia cuenta y avisa al panel de administración. */
export async function declareMinor(client: SupabaseClient, kind: 'client' | 'worker'): Promise<void> {
  const { error } = await client.functions.invoke('age-check', { body: { action: 'declare_minor', kind } });
  if (error) throw error;
}

export async function hasClientProfile(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('client_profiles').select('id').eq('id', userId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** Llamar solo después de verificar la edad. No pisa el perfil si ya existe. */
export async function createAdultClientProfile(user: User): Promise<void> {
  await confirmAdult(supabase);
  const { error } = await supabase
    .from('client_profiles')
    .upsert(
      { id: user.id, email: user.email ?? '', role: 'user', created_at: new Date().toISOString() },
      { onConflict: 'id', ignoreDuplicates: true }
    );
  if (error) throw error;
}
