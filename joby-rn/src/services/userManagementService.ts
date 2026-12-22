import { supabase } from '../config/supabase';
import { WorkerModel, workerFromRow } from '../models/WorkerModel';

const PASSWORDS_TABLE = 'user_passwords';
const WORKERS_TABLE = 'workers';

export class UserManagementService {
  static async getWorkerPassword(workerEmail: string): Promise<string | null> {
    try {
      const { data, error } = await supabase.from(PASSWORDS_TABLE).select('password').eq('email', workerEmail).maybeSingle();
      if (error || !data) return null;
      return (data as { password: string | null }).password ?? null;
    } catch (e) {
      console.error('Error al obtener contraseña del trabajador:', e);
      return null;
    }
  }

  static async updateWorkerPassword(workerEmail: string, newPassword: string): Promise<boolean> {
    try {
      const { error } = await supabase.from(PASSWORDS_TABLE).upsert({
        email: workerEmail,
        password: newPassword,
        updated_at: new Date().toISOString(),
      });
      return !error;
    } catch (e) {
      console.error('Error al actualizar contraseña:', e);
      return false;
    }
  }

  static async deleteWorkerPassword(workerEmail: string): Promise<boolean> {
    try {
      const { error } = await supabase.from(PASSWORDS_TABLE).delete().eq('email', workerEmail);
      return !error;
    } catch (e) {
      console.error('Error al eliminar contraseña:', e);
      return false;
    }
  }

  static async sendPasswordResetEmail(email: string): Promise<boolean> {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
      console.log('Email de reseteo de contraseña enviado a:', email);
      return true;
    } catch (e) {
      console.error('Error al enviar email de reseteo:', e);
      return false;
    }
  }

  static async getAllWorkersWithPasswords(): Promise<Array<{ worker: WorkerModel; password: string | null }>> {
    try {
      const { data: workersSnapshot, error } = await supabase.from(WORKERS_TABLE).select('*');
      if (error) return [];

      const results: Array<{ worker: WorkerModel; password: string | null }> = [];
      for (const row of workersSnapshot ?? []) {
        const worker = workerFromRow(row, row.id as string);
        const password = await this.getWorkerPassword(worker.email);
        results.push({ worker, password });
      }
      return results;
    } catch (e) {
      console.error('Error al obtener trabajadores con contraseñas:', e);
      return [];
    }
  }

  static async listAllStoredPasswords(): Promise<Array<{ email: string; password: string }>> {
    try {
      const { data, error } = await supabase.from(PASSWORDS_TABLE).select('*');
      if (error) return [];
      return (data ?? []).map((row) => ({
        email: row.email as string,
        password: (row.password as string) ?? '',
      }));
    } catch (e) {
      console.error('Error al listar contraseñas:', e);
      return [];
    }
  }
}

export default UserManagementService;
