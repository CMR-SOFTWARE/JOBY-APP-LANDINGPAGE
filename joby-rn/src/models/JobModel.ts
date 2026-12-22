export interface JobModel {
  id: string;
  userId: string;
  workerId: string;
  done: boolean;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

function parseDate(v: unknown): Date {
  if (v == null) return new Date();
  if (v instanceof Date) return v;
  const any = v as { toDate?: () => Date };
  if (typeof any.toDate === 'function') return any.toDate();
  return new Date(v as string);
}

export function jobFromFirestore(data: Record<string, any>, id: string): JobModel {
  return {
    id,
    userId: data['userId'] ?? '',
    workerId: data['workerId'] ?? '',
    done: data['done'] ?? false,
    description: data['description'] ?? '',
    createdAt: parseDate(data['createdAt']),
    updatedAt: parseDate(data['updatedAt']),
  };
}

export function jobFromRow(row: Record<string, any>, id: string): JobModel {
  return {
    id,
    userId: row.user_id ?? '',
    workerId: row.worker_id ?? '',
    done: row.done ?? false,
    description: row.description ?? '',
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
    updatedAt: row.updated_at ? new Date(row.updated_at) : new Date(),
  };
}

export function jobToRow(job: JobModel): Record<string, unknown> {
  return {
    user_id: job.userId,
    worker_id: job.workerId,
    done: job.done,
    description: job.description,
    created_at: job.createdAt.toISOString(),
    updated_at: job.updatedAt.toISOString(),
  };
}
