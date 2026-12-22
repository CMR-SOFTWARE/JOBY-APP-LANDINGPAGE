import { supabase } from '../config/supabase';
import {
  JobRequestModel,
  jobRequestFromRow,
  jobRequestToRow,
  REQUEST_STATUS,
} from '../models/JobRequestModel';

const TABLE = 'job_requests';

function subscribeTable(onChange: () => void): () => void {
  const channel = supabase
    .channel(`jr_${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => onChange())
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

export class JobRequestService {
  static async createJobRequest(
    request: Omit<JobRequestModel, 'id' | 'createdAt' | 'status' | 'notifiedWorkers'>
  ): Promise<string> {
    try {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const fullRequest: JobRequestModel = {
        ...request,
        id: '',
        createdAt: now,
        expiresAt,
        status: 'pending',
        notifiedWorkers: [],
      };

      const { data, error } = await supabase.from(TABLE).insert(jobRequestToRow(fullRequest)).select('id').single();
      if (error) throw error;
      console.log('✅ Solicitud de trabajo creada:', data!.id);
      return data!.id as string;
    } catch (e) {
      console.error('❌ Error al crear solicitud de trabajo:', e);
      throw e;
    }
  }

  static async acceptJobRequest(requestId: string, workerId: string): Promise<boolean> {
    try {
      const { data: row, error: fetchErr } = await supabase.from(TABLE).select('*').eq('id', requestId).maybeSingle();
      if (fetchErr || !row) {
        console.error('❌ Solicitud no encontrada:', requestId);
        return false;
      }

      const request = jobRequestFromRow(row, row.id as string);
      if (request.status !== 'pending') {
        console.error('❌ Solicitud ya no está pendiente:', request.status);
        return false;
      }

      const { error } = await supabase
        .from(TABLE)
        .update({
          status: REQUEST_STATUS.ACCEPTED,
          accepted_by_worker_id: workerId,
          accepted_at: new Date().toISOString(),
        })
        .eq('id', requestId);

      if (error) throw error;
      console.log('✅ Solicitud aceptada por trabajador:', workerId);
      return true;
    } catch (e) {
      console.error('❌ Error al aceptar solicitud:', e);
      return false;
    }
  }

  static async declineJobRequest(requestId: string, workerId: string): Promise<boolean> {
    try {
      const { data: row, error: fetchErr } = await supabase.from(TABLE).select('*').eq('id', requestId).maybeSingle();
      if (fetchErr || !row) return false;

      const request = jobRequestFromRow(row, row.id as string);
      const notified = [...request.notifiedWorkers];
      if (!notified.includes(workerId)) {
        notified.push(workerId);
      }

      const { error } = await supabase.from(TABLE).update({ notified_workers: notified }).eq('id', requestId);
      if (error) throw error;
      console.log('✅ Solicitud rechazada por trabajador:', workerId);
      return true;
    } catch (e) {
      console.error('❌ Error al rechazar solicitud:', e);
      return false;
    }
  }

  static async completeJobRequest(requestId: string): Promise<boolean> {
    try {
      const { error } = await supabase.from(TABLE).update({ status: REQUEST_STATUS.COMPLETED }).eq('id', requestId);
      if (error) throw error;
      console.log('✅ Solicitud completada:', requestId);
      return true;
    } catch (e) {
      console.error('❌ Error al completar solicitud:', e);
      return false;
    }
  }

  static async cancelJobRequest(requestId: string): Promise<boolean> {
    try {
      const { error } = await supabase.from(TABLE).update({ status: REQUEST_STATUS.CANCELLED }).eq('id', requestId);
      if (error) throw error;
      console.log('✅ Solicitud cancelada:', requestId);
      return true;
    } catch (e) {
      console.error('❌ Error al cancelar solicitud:', e);
      return false;
    }
  }

  static getClientJobRequests(clientId: string, callback: (requests: JobRequestModel[]) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false });
      if (error) {
        callback([]);
        return;
      }
      callback((data ?? []).map((row) => jobRequestFromRow(row, row.id as string)));
    };
    void load();
    return subscribeTable(() => void load());
  }

  static getWorkerJobRequests(workerId: string, callback: (requests: JobRequestModel[]) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) {
        callback([]);
        return;
      }
      const requests = (data ?? [])
        .map((row) => jobRequestFromRow(row, row.id as string))
        .filter((r) => !r.notifiedWorkers.includes(workerId));
      callback(requests);
    };
    void load();
    return subscribeTable(() => void load());
  }

  static getAcceptedByWorker(workerId: string, callback: (requests: JobRequestModel[]) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .eq('accepted_by_worker_id', workerId)
        .eq('status', 'accepted');
      if (error) {
        callback([]);
        return;
      }
      callback((data ?? []).map((row) => jobRequestFromRow(row, row.id as string)));
    };
    void load();
    return subscribeTable(() => void load());
  }

  static async getJobRequestById(requestId: string): Promise<JobRequestModel | null> {
    try {
      const { data, error } = await supabase.from(TABLE).select('*').eq('id', requestId).maybeSingle();
      if (error || !data) return null;
      return jobRequestFromRow(data, data.id as string);
    } catch (e) {
      console.error('❌ Error al obtener solicitud:', e);
      return null;
    }
  }

  static async getRequestStats(): Promise<Record<string, number>> {
    try {
      const { data, error } = await supabase.from(TABLE).select('status');
      if (error) return {};
      const stats: Record<string, number> = {
        pending: 0,
        accepted: 0,
        completed: 0,
        cancelled: 0,
        expired: 0,
        total: 0,
      };
      for (const row of data ?? []) {
        const status = (row as { status: string }).status ?? 'pending';
        stats[status] = (stats[status] ?? 0) + 1;
        stats.total++;
      }
      return stats;
    } catch (e) {
      console.error('Error obteniendo estadísticas de solicitudes:', e);
      return {};
    }
  }

  static async cleanupExpiredRequests(): Promise<number> {
    try {
      const now = new Date();
      const { data, error } = await supabase.from(TABLE).select('*').eq('status', 'pending');
      if (error) return 0;
      let cleaned = 0;
      for (const row of data ?? []) {
        const expiresAt = row.expires_at ? new Date(row.expires_at as string) : null;
        if (expiresAt && expiresAt < now) {
          await supabase.from(TABLE).update({ status: REQUEST_STATUS.EXPIRED }).eq('id', row.id);
          cleaned++;
        }
      }
      console.log(`🧹 Se limpiaron ${cleaned} solicitudes expiradas`);
      return cleaned;
    } catch (e) {
      console.error('Error limpiando solicitudes expiradas:', e);
      return 0;
    }
  }
}

export default JobRequestService;
