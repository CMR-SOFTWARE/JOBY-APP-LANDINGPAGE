import { supabase } from '../config/supabase';

/**
 * Servicio de auth EXCLUSIVO para plataforma cliente.
 *
 * Regla de arquitectura:
 * - Cliente -> usar siempre `supabase` (base cliente)
 * - Trabajador -> usar siempre `workerSupabase` (base trabajador)
 *
 * Mantener esta separación evita "logins cruzados" por consultar la base equivocada.
 */
export class AuthServiceClient {
  static async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}

export default AuthServiceClient;
