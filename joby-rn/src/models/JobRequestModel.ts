export interface JobRequestModel {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  description: string;
  category: string;
  urgency: 'low' | 'medium' | 'high' | 'urgent';
  clientLat: number;
  clientLon: number;
  clientAddress: string;
  createdAt: Date;
  expiresAt?: Date;
  status: 'pending' | 'accepted' | 'completed' | 'cancelled' | 'expired';
  acceptedByWorkerId?: string;
  acceptedAt?: Date;
  offeredPrice?: number;
  notifiedWorkers: string[];
  maxDistance: number;
}

function parseDate(v: unknown): Date | undefined {
  if (v == null) return undefined;
  if (v instanceof Date) return v;
  const any = v as { toDate?: () => Date };
  if (typeof any.toDate === 'function') return any.toDate();
  return new Date(v as string);
}

export function jobRequestFromFirestore(data: Record<string, any>, id: string): JobRequestModel {
  return {
    id,
    clientId: data['clientId'] ?? '',
    clientName: data['clientName'] ?? '',
    clientPhone: data['clientPhone'] ?? '',
    clientEmail: data['clientEmail'] ?? '',
    description: data['description'] ?? '',
    category: data['category'] ?? '',
    urgency: data['urgency'] ?? 'low',
    clientLat: data['clientLat'] ?? 0,
    clientLon: data['clientLon'] ?? 0,
    clientAddress: data['clientAddress'] ?? '',
    createdAt: parseDate(data['createdAt']) ?? new Date(),
    expiresAt: parseDate(data['expiresAt']),
    status: data['status'] ?? 'pending',
    acceptedByWorkerId: data['acceptedByWorkerId'] ?? undefined,
    acceptedAt: parseDate(data['acceptedAt']),
    offeredPrice: data['offeredPrice'] ?? undefined,
    notifiedWorkers: Array.isArray(data['notifiedWorkers']) ? data['notifiedWorkers'] : [],
    maxDistance: data['maxDistance'] ?? 20,
  };
}

export function jobRequestFromRow(row: Record<string, any>, id: string): JobRequestModel {
  return {
    id,
    clientId: row.client_id ?? '',
    clientName: row.client_name ?? '',
    clientPhone: row.client_phone ?? '',
    clientEmail: row.client_email ?? '',
    description: row.description ?? '',
    category: row.category ?? '',
    urgency: row.urgency ?? 'low',
    clientLat: row.client_lat ?? 0,
    clientLon: row.client_lon ?? 0,
    clientAddress: row.client_address ?? '',
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
    expiresAt: row.expires_at ? new Date(row.expires_at) : undefined,
    status: row.status ?? 'pending',
    acceptedByWorkerId: row.accepted_by_worker_id ?? undefined,
    acceptedAt: row.accepted_at ? new Date(row.accepted_at) : undefined,
    offeredPrice: row.offered_price ?? undefined,
    notifiedWorkers: Array.isArray(row.notified_workers) ? row.notified_workers : [],
    maxDistance: row.max_distance ?? 20,
  };
}

export function jobRequestToRow(request: JobRequestModel): Record<string, unknown> {
  return {
    client_id: request.clientId,
    client_name: request.clientName,
    client_phone: request.clientPhone,
    client_email: request.clientEmail,
    description: request.description,
    category: request.category,
    urgency: request.urgency,
    client_lat: request.clientLat,
    client_lon: request.clientLon,
    client_address: request.clientAddress,
    created_at: request.createdAt.toISOString(),
    expires_at: request.expiresAt?.toISOString() ?? null,
    status: request.status,
    accepted_by_worker_id: request.acceptedByWorkerId ?? null,
    accepted_at: request.acceptedAt?.toISOString() ?? null,
    offered_price: request.offeredPrice ?? null,
    notified_workers: request.notifiedWorkers,
    max_distance: request.maxDistance,
  };
}

export const URGENCY = {
  LOW: 'low' as const,
  MEDIUM: 'medium' as const,
  HIGH: 'high' as const,
  URGENT: 'urgent' as const,
};

export const REQUEST_STATUS = {
  PENDING: 'pending' as const,
  ACCEPTED: 'accepted' as const,
  COMPLETED: 'completed' as const,
  CANCELLED: 'cancelled' as const,
  EXPIRED: 'expired' as const,
};

export function getUrgencyDescription(urgency: string): string {
  const map: Record<string, string> = {
    low: 'Baja',
    medium: 'Media',
    high: 'Alta',
    urgent: 'Urgente',
  };
  return map[urgency] ?? 'Normal';
}

export function getUrgencyColor(urgency: string): string {
  const map: Record<string, string> = {
    low: '#4CAF50',
    medium: '#FF9800',
    high: '#F44336',
    urgent: '#9C27B0',
  };
  return map[urgency] ?? '#2196F3';
}

export function getRequestStatusDescription(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pendiente',
    accepted: 'Aceptado',
    completed: 'Completado',
    cancelled: 'Cancelado',
    expired: 'Expirado',
  };
  return map[status] ?? 'Desconocido';
}
