import { workerSupabase } from '../config/supabase';

const TABLE = 'workers';

export const AVAILABILITY_STATUS = {
  ONLINE: 'online',
  OFFLINE: 'offline',
  BUSY: 'busy',
  ON_BREAK: 'on_break',
} as const;

export type AvailabilityStatus = (typeof AVAILABILITY_STATUS)[keyof typeof AVAILABILITY_STATUS];

export class WorkerAvailabilityService {
  static async updateWorkerAvailabilityStatus(workerId: string, status: string): Promise<boolean> {
    try {
      if (!this._isValidStatus(status)) {
        console.error('Estado de disponibilidad inválido:', status);
        return false;
      }

      const isAvailable = status === AVAILABILITY_STATUS.ONLINE;

      const { error } = await workerSupabase
        .from(TABLE)
        .update({
          availability_status: status,
          is_available: isAvailable,
          last_seen: new Date().toISOString(),
        })
        .eq('id', workerId);

      if (error) throw error;
      console.log('Estado de trabajador actualizado:', status);
      return true;
    } catch (e) {
      console.error('Error actualizando estado de disponibilidad:', e);
      return false;
    }
  }

  static async setWorkerOnline(workerId: string): Promise<boolean> {
    return this.updateWorkerAvailabilityStatus(workerId, AVAILABILITY_STATUS.ONLINE);
  }

  static async setWorkerOffline(workerId: string): Promise<boolean> {
    return this.updateWorkerAvailabilityStatus(workerId, AVAILABILITY_STATUS.OFFLINE);
  }

  static async setWorkerBusy(workerId: string): Promise<boolean> {
    return this.updateWorkerAvailabilityStatus(workerId, AVAILABILITY_STATUS.BUSY);
  }

  static async setWorkerOnBreak(workerId: string): Promise<boolean> {
    return this.updateWorkerAvailabilityStatus(workerId, AVAILABILITY_STATUS.ON_BREAK);
  }

  static async updateWorkerLastSeen(workerId: string): Promise<void> {
    try {
      await workerSupabase.from(TABLE).update({ last_seen: new Date().toISOString() }).eq('id', workerId);
    } catch (e) {
      console.error('Error actualizando lastSeen:', e);
    }
  }

  static async isWorkerOnline(workerId: string): Promise<boolean> {
    try {
      const { data, error } = await workerSupabase.from(TABLE).select('*').eq('id', workerId).maybeSingle();
      if (error || !data) return false;

      const status = data.availability_status ?? AVAILABILITY_STATUS.OFFLINE;
      const lastSeen = data.last_seen ? new Date(data.last_seen as string) : null;
      if (lastSeen) {
        const now = new Date();
        const diffMinutes = (now.getTime() - lastSeen.getTime()) / (1000 * 60);
        if (diffMinutes > 30) return false;
      }

      return status === AVAILABILITY_STATUS.ONLINE;
    } catch (e) {
      console.error('Error verificando estado online:', e);
      return false;
    }
  }

  static async getWorkerAvailabilityStatus(workerId: string): Promise<string> {
    try {
      const { data, error } = await workerSupabase.from(TABLE).select('availability_status').eq('id', workerId).maybeSingle();
      if (error || !data) return AVAILABILITY_STATUS.OFFLINE;
      return (data as { availability_status: string }).availability_status ?? AVAILABILITY_STATUS.OFFLINE;
    } catch (e) {
      console.error('Error obteniendo estado de disponibilidad:', e);
      return AVAILABILITY_STATUS.OFFLINE;
    }
  }

  static async startWorkSession(workerId: string): Promise<boolean> {
    try {
      const ok = await this.setWorkerOnline(workerId);
      if (!ok) return false;
      await workerSupabase
        .from(TABLE)
        .update({
          is_available: true,
          work_session_start: new Date().toISOString(),
        })
        .eq('id', workerId);
      console.log('Sesión de trabajo iniciada para trabajador:', workerId);
      return true;
    } catch (e) {
      console.error('Error iniciando sesión de trabajo:', e);
      return false;
    }
  }

  static async endWorkSession(workerId: string): Promise<boolean> {
    try {
      const ok = await this.setWorkerOffline(workerId);
      if (!ok) return false;
      await workerSupabase
        .from(TABLE)
        .update({
          is_available: false,
          work_session_end: new Date().toISOString(),
        })
        .eq('id', workerId);
      console.log('Sesión de trabajo finalizada para trabajador:', workerId);
      return true;
    } catch (e) {
      console.error('Error finalizando sesión de trabajo:', e);
      return false;
    }
  }

  static async getAvailabilityStats(): Promise<Record<string, number>> {
    try {
      const stats: Record<string, number> = {
        online: 0,
        offline: 0,
        busy: 0,
        on_break: 0,
      };
      const { data, error } = await workerSupabase.from(TABLE).select('availability_status').eq('status', 'approved');
      if (error) return {};
      for (const row of data ?? []) {
        const status = (row as { availability_status: string }).availability_status ?? AVAILABILITY_STATUS.OFFLINE;
        stats[status] = (stats[status] ?? 0) + 1;
      }
      return stats;
    } catch (e) {
      console.error('Error obteniendo estadísticas de disponibilidad:', e);
      return {};
    }
  }

  static getStatusDescription(status: string): string {
    const map: Record<string, string> = {
      online: 'Disponible',
      offline: 'No disponible',
      busy: 'Ocupado',
      on_break: 'En pausa',
    };
    return map[status] ?? 'Desconocido';
  }

  static getStatusColor(status: string): string {
    const map: Record<string, string> = {
      online: '#4CAF50',
      offline: '#9E9E9E',
      busy: '#FF9800',
      on_break: '#2196F3',
    };
    return map[status] ?? '#9E9E9E';
  }

  private static _isValidStatus(status: string): boolean {
    return Object.values(AVAILABILITY_STATUS).includes(status as AvailabilityStatus);
  }
}

export default WorkerAvailabilityService;
