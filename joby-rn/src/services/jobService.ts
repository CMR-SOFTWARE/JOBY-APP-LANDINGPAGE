import { supabase } from '../config/supabase';
import { JobModel, jobFromRow, jobToRow } from '../models/JobModel';

const TABLE = 'jobs';

function subscribeTable(onChange: () => void): () => void {
  const channel = supabase
    .channel(`jobs_${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => onChange())
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

export class JobService {
  static async createJob(userId: string, workerId: string): Promise<string> {
    const now = new Date();
    const jobData: JobModel = {
      id: '',
      userId,
      workerId,
      done: false,
      description: '',
      createdAt: now,
      updatedAt: now,
    };
    const { data, error } = await supabase.from(TABLE).insert(jobToRow(jobData)).select('id').single();
    if (error) throw error;
    return data!.id as string;
  }

  static async updateJobStatus(jobId: string, done: boolean, description: string): Promise<void> {
    const { error } = await supabase
      .from(TABLE)
      .update({
        done,
        description,
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId);
    if (error) throw error;
  }

  static getJobs(callback: (jobs: JobModel[]) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false });
      if (error) {
        callback([]);
        return;
      }
      callback((data ?? []).map((row) => jobFromRow(row, row.id as string)));
    };
    void load();
    return subscribeTable(() => void load());
  }
}

export default JobService;
