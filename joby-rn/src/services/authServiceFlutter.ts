import { supabase, workerSupabase } from '../config/supabase';
import { getAuthUser, refreshAuthUser } from '../auth/session';
import { getWorkerAuthUser, refreshWorkerAuthUser } from '../auth/workerSession';
import { isAdminEmail, isAdminUserId } from '../config/admin';

/**
 * Servicio de auth EXCLUSIVO para plataforma trabajador/admin.
 *
 * Regla: este servicio SOLO consulta `workerSupabase`.
 * Nunca usarlo para validar clientes.
 */
export class AuthServiceFlutter {
  /**
   * Admin se loguea en el proyecto CLIENTE. Si hay sesión de trabajador guardada en el
   * mismo teléfono, no debe tapar la sesión cliente (causaba "Acceso Denegado").
   */
  private static async userIsAdminForSource(
    user: { id: string; email?: string | null },
    source: 'client' | 'worker'
  ): Promise<boolean> {
    if (isAdminUserId(user.id)) return true;
    if (isAdminEmail(user.email)) return true;
    try {
      const authClient = source === 'worker' ? workerSupabase : supabase;
      const { data, error } = await authClient
        .from('client_profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      if (error) return false;
      return data?.role === 'admin';
    } catch {
      return false;
    }
  }

  /** Admin si figura en EXPO_PUBLIC_ADMIN_USER_IDS / ADMIN_EMAILS o client_profiles.role = 'admin'. */
  static async isAdmin(): Promise<boolean> {
    let clientUser = getAuthUser();
    if (!clientUser) clientUser = await refreshAuthUser();
    if (clientUser && (await AuthServiceFlutter.userIsAdminForSource(clientUser, 'client'))) {
      return true;
    }

    let workerUser = getWorkerAuthUser();
    if (!workerUser) workerUser = await refreshWorkerAuthUser();
    if (workerUser && (await AuthServiceFlutter.userIsAdminForSource(workerUser, 'worker'))) {
      return true;
    }

    return false;
  }

  static async checkAdminAccess(): Promise<boolean> {
    const isUserAdmin = await this.isAdmin();
    if (!isUserAdmin) {
      console.log('❌ Acceso denegado: Usuario no es administrador');
      return false;
    }
    console.log('✅ Acceso concedido: Usuario es administrador');
    return true;
  }

  static async isApprovedWorker(): Promise<boolean> {
    let user = getWorkerAuthUser();
    if (!user) user = await refreshWorkerAuthUser();
    if (!user) return false;

    try {
      const row = await AuthServiceFlutter.fetchWorkerRowForUser(user.id, user.email);
      if (!row) return false;
      const st = String(row.status ?? '').toLowerCase();
      return st === 'approved';
    } catch (error) {
      console.error('❌ Error verificando trabajador:', error);
      return false;
    }
  }

  /**
   * Busca fila workers del usuario autenticado.
   * Prioriza id/uid para evitar falsos positivos por email.
   */
  static async fetchWorkerRowForUser(
    authUserId: string,
    authEmail?: string | null
  ): Promise<{ id: string; status?: string; rejection_reason?: string | null } | null> {
    const byId = async () => {
      const { data, error } = await workerSupabase
        .from('workers')
        .select('id,status,rejection_reason')
        .eq('id', authUserId)
        .maybeSingle();
      if (!error && data) return data as { id: string; status?: string; rejection_reason?: string | null };
      return null;
    };

    const byUid = async () => {
      const { data, error } = await workerSupabase
        .from('workers')
        .select('id,status,rejection_reason')
        .eq('uid', authUserId)
        .maybeSingle();
      if (!error && data) return data as { id: string; status?: string; rejection_reason?: string | null };
      return null;
    };

    const byEmail = async () => {
      if (!authEmail) return null;
      const raw = authEmail.trim();
      const lower = raw.toLowerCase();

      const first = await workerSupabase
        .from('workers')
        .select('id,status,rejection_reason')
        .eq('email', lower)
        .maybeSingle();
      if (!first.error && first.data) return first.data as { id: string; status?: string; rejection_reason?: string | null };

      const second = await workerSupabase
        .from('workers')
        .select('id,status,rejection_reason')
        .eq('email', raw)
        .maybeSingle();
      if (!second.error && second.data) return second.data as { id: string; status?: string; rejection_reason?: string | null };
      return null;
    };

    return (await byId()) ?? (await byUid()) ?? (await byEmail());
  }

  /** @deprecated Solo para compatibilidad legacy. No usar para flujos cliente. */
  static async isClient(): Promise<boolean> {
    let user = getWorkerAuthUser();
    if (!user) user = await refreshWorkerAuthUser();
    if (!user) return false;
    try {
      const { data, error } = await workerSupabase
        .from('client_profiles')
        .select('id')
        .eq('id', user.id)
        .maybeSingle();
      if (error) return false;
      return !!data;
    } catch {
      return false;
    }
  }

  /** Hay fila en public.workers para este usuario. */
  static async isWorker(): Promise<boolean> {
    let user = getWorkerAuthUser();
    if (!user) user = await refreshWorkerAuthUser();
    if (!user) return false;

    try {
      const row = await AuthServiceFlutter.fetchWorkerRowForUser(user.id, user.email);
      return !!row;
    } catch (error) {
      console.error('❌ Error verificando si es trabajador:', error);
      return false;
    }
  }

  static async getUserType(): Promise<'admin' | 'worker' | 'client'> {
    try {
      console.log('🔍 Determinando tipo de usuario...');

      const isAdmin = await this.isAdmin();
      if (isAdmin) {
        console.log('🔍 Usuario detectado como: admin');
        return 'admin';
      }

      const user = getWorkerAuthUser();
      if (user != null) {
        const isApproved = await this.isApprovedWorker();
        if (isApproved) {
          console.log('🔍 Usuario detectado como: worker');
          return 'worker';
        }
      }

      console.log('🔍 Usuario detectado como: client (por defecto)');
      return 'client';
    } catch (error) {
      console.error('❌ Error determinando tipo de usuario:', error);
      return 'client';
    }
  }

  static async getUserData(uid: string) {
    try {
      const userType = await this.getUserType();
      const user = getWorkerAuthUser();

      switch (userType) {
        case 'admin':
          return {
            uid,
            email: user?.email,
            role: 'admin' as const,
            displayName: 'Administrator',
          };

        case 'worker': {
          const { data: workerData } = await workerSupabase
            .from('workers')
            .select('*')
            .eq('id', uid)
            .maybeSingle();
          if (workerData) {
            return {
              uid,
              email: user?.email,
              role: 'worker' as const,
              displayName: workerData.name || 'Worker',
              ...workerData,
            };
          }
          break;
        }

        case 'client':
        default:
          return {
            uid,
            email: user?.email,
            role: 'user' as const,
            displayName: 'Client',
          };
      }

      return {
        uid,
        email: user?.email,
        role: 'user' as const,
        displayName: 'User',
      };
    } catch (error) {
      console.error('❌ Error obteniendo datos del usuario:', error);
      return {
        uid,
        email: getWorkerAuthUser()?.email,
        role: 'user' as const,
        displayName: 'User',
      };
    }
  }

  static async canAccessWorkerRoutes(): Promise<boolean> {
    const userType = await this.getUserType();
    return userType === 'worker' || userType === 'admin';
  }

  /** @deprecated Solo para compatibilidad legacy. No usar para flujos cliente. */
  static async canAccessClientRoutes(): Promise<boolean> {
    const userType = await this.getUserType();
    return userType === 'client' || userType === 'admin';
  }

  static async canAccessAdminRoutes(): Promise<boolean> {
    return await this.isAdmin();
  }

  static async signOut(): Promise<void> {
    try {
      await Promise.allSettled([workerSupabase.auth.signOut(), supabase.auth.signOut()]);
      console.log('✅ Sesión cerrada exitosamente');
    } catch (error) {
      console.error('❌ Error cerrando sesión:', error);
      throw error;
    }
  }

  static checkCurrentUser(): boolean {
    return getWorkerAuthUser() !== null;
  }
}

export default AuthServiceFlutter;
