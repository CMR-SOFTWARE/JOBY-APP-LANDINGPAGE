import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';
import { getAuthUser } from '../auth/session';
import { workerToRow } from '../models/WorkerModel';
import type { WorkerModel } from '../models/WorkerModel';
import { User, Worker } from '../types/user';

export class AuthService {
  async signIn(email: string, password: string): Promise<User> {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error('Usuario no encontrado');
      return await this.getUserData(data.user.id);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async signUp(email: string, password: string, userData: Partial<User>): Promise<User> {
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error('No se pudo crear el usuario');

      const newUser: User = {
        uid: data.user.id,
        email: data.user.email!,
        role: 'user',
        createdAt: new Date(),
        ...userData,
      };

      await supabase.from('client_profiles').upsert({
        id: data.user.id,
        email: data.user.email,
        display_name: userData.displayName ?? null,
        photo_url: userData.photoURL ?? null,
        role: 'user',
        created_at: new Date().toISOString(),
        last_login_at: new Date().toISOString(),
      });

      return newUser;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async signUpWorker(email: string, password: string, workerData: Partial<Worker>): Promise<Worker> {
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error('No se pudo crear el trabajador');

      const newWorker: Worker = {
        uid: data.user.id,
        email: data.user.email!,
        name: workerData.name || '',
        phone: workerData.phone || '',
        areas: workerData.areas || [],
        rating: 0,
        isAvailable: false,
        createdAt: new Date(),
        ...workerData,
      };

      const wm: WorkerModel = {
        id: data.user.id,
        uid: data.user.id,
        name: newWorker.name,
        imageUrl: newWorker.photoURL || '',
        rating: 0,
        description: newWorker.description || '',
        phone: newWorker.phone,
        email: newWorker.email,
        category: 'Particular',
        isAvailable: false,
        areaIds: newWorker.areas || [],
        location: { latitude: 0, longitude: 0 },
        status: 'pending',
        availabilityStatus: 'offline',
        maxJobDistance: 20,
        createdAt: new Date(),
      };

      await supabase.from('workers').insert({ id: data.user.id, ...workerToRow(wm) });

      return newWorker;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async signOut(): Promise<void> {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async getUserData(uid: string): Promise<User> {
    try {
      const { data: profile } = await supabase.from('client_profiles').select('*').eq('id', uid).maybeSingle();
      if (profile) {
        return {
          uid,
          email: profile.email ?? '',
          displayName: profile.display_name ?? undefined,
          photoURL: profile.photo_url ?? undefined,
          role: (profile.role as User['role']) ?? 'user',
          createdAt: profile.created_at ? new Date(profile.created_at) : new Date(),
          lastLoginAt: profile.last_login_at ? new Date(profile.last_login_at) : undefined,
        };
      }

      const { data: worker } = await supabase.from('workers').select('*').eq('id', uid).maybeSingle();
      if (worker) {
        return {
          uid,
          email: worker.email ?? '',
          role: 'worker',
          createdAt: worker.created_at ? new Date(worker.created_at) : new Date(),
        };
      }

      throw new Error('Usuario no encontrado');
    } catch (error) {
      throw this.handleError(error);
    }
  }

  getCurrentUser(): SupabaseUser | null {
    return getAuthUser();
  }

  private handleError(error: unknown): Error {
    let message = 'Error desconocido';
    const e = error as { message?: string };
    if (e?.message?.includes('Invalid login')) {
      message = 'Email o contraseña incorrectos';
    } else if (e?.message?.includes('already registered')) {
      message = 'El email ya está en uso';
    } else if (e?.message) {
      message = e.message;
    }
    return new Error(message);
  }
}

export default new AuthService();
