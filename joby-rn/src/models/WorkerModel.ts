export interface WorkerLocation {
  latitude: number;
  longitude: number;
}

/** Premium vigente: insignia verificado para clientes. */
export function workerPremiumVigente(w: Pick<WorkerModel, 'esPro' | 'proVenceEl'>): boolean {
  return Boolean(
    w.esPro &&
      w.proVenceEl &&
      !Number.isNaN(w.proVenceEl.getTime()) &&
      w.proVenceEl > new Date()
  );
}

/** Normaliza valores legacy de Firestore (Approved, PENDING, etc.). */
export function normalizeWorkerStatus(raw: unknown): WorkerModel['status'] {
  const s = String(raw ?? 'pending').trim().toLowerCase();
  if (s === 'approved') return 'approved';
  if (s === 'rejected') return 'rejected';
  return 'pending';
}

export interface WorkerModel {
  id: string;
  uid?: string;
  name: string;
  imageUrl: string;
  rating: number;
  description: string;
  phone: string;
  email: string;
  category: string;
  isAvailable: boolean;
  areaIds: string[];
  location: WorkerLocation;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  approvedBy?: string;
  processedAt?: Date;
  createdAt?: Date;
  document?: string;
  password?: string;
  city?: string;
  province?: string;
  country?: string;
  geohash?: string;
  lastLocationUpdate?: Date;
  profession?: string;
  availabilityStatus: 'online' | 'offline' | 'busy' | 'on_break';
  lastSeen?: Date;
  maxJobDistance: number;
  /** Joby Premium */
  esPro?: boolean;
  proPlan?: string | null;
  proVenceEl?: Date | null;
  visitasMes?: number;
  contactosMes?: number;
  identidadVerificada?: boolean;
  matriculaVerificada?: boolean;
  tiempoRespuestaHrs?: number;
  rankingRubro?: number | null;
  /** Solo locales: la persona que se registró. No la ven los clientes. */
  ownerName?: string;
  /** Cuenta deshabilitada por ser menor de edad. Solo la cambia el servidor. */
  isMinor?: boolean;
}

function parseDate(v: unknown): Date | undefined {
  if (v == null) return undefined;
  const any = v as { toDate?: () => Date };
  if (typeof any.toDate === 'function') return any.toDate();
  if (v instanceof Date) return v;
  return new Date(v as string | number);
}

function parseLocation(data: Record<string, unknown> | undefined): WorkerLocation {
  if (!data) return { latitude: 0, longitude: 0 };
  const lat =
    typeof data.latitude === 'number'
      ? data.latitude
      : typeof (data as { _latitude?: number })._latitude === 'number'
        ? (data as { _latitude: number })._latitude
        : 0;
  const lng =
    typeof data.longitude === 'number'
      ? data.longitude
      : typeof (data as { _longitude?: number })._longitude === 'number'
        ? (data as { _longitude: number })._longitude
        : 0;
  return { latitude: lat, longitude: lng };
}

export function workerFromFirestore(data: Record<string, any>, id: string): WorkerModel {
  let workerImageUrl = data['imageUrl'] ?? '';
  if (!workerImageUrl && data['image']) {
    const imageMap = data['image'] as Record<string, any>;
    workerImageUrl = imageMap['imageUrl'] ?? imageMap['url'] ?? '';
  }

  const locRaw = data['location'];
  const location: WorkerLocation =
    locRaw && typeof locRaw === 'object'
      ? parseLocation(locRaw as Record<string, unknown>)
      : { latitude: 0, longitude: 0 };

  return {
    id,
    uid: data['uid'] ?? undefined,
    name: data['name'] ?? '',
    imageUrl: workerImageUrl,
    rating:
      typeof data['rating'] === 'string' ? parseFloat(data['rating']) || 0 : (data['rating'] ?? 0),
    description: data['description'] ?? '',
    phone: data['phone'] ?? '',
    email: data['email'] ?? '',
    category: data['category'] ?? 'Particular',
    areaIds: Array.isArray(data['areaIds']) ? data['areaIds'] : [],
    location,
    isAvailable: data['isAvailable'] ?? true,
    status: normalizeWorkerStatus(data['status']),
    rejectionReason: data['rejectionReason'] ?? undefined,
    approvedBy: data['approvedBy'] ?? undefined,
    processedAt: parseDate(data['processedAt']),
    createdAt: parseDate(data['createdAt']),
    document: data['document'] ?? undefined,
    password: data['password'] ?? undefined,
    city: data['city'] ?? undefined,
    province: data['province'] ?? undefined,
    country: data['country'] ?? undefined,
    geohash: data['geohash'] ?? undefined,
    lastLocationUpdate: parseDate(data['lastLocationUpdate']),
    profession: data['profession'] ?? undefined,
    availabilityStatus: data['availabilityStatus'] ?? 'offline',
    lastSeen: parseDate(data['lastSeen']),
    maxJobDistance: data['maxJobDistance'] ?? 20,
  };
}

/** Fila de Postgres (snake_case) desde Supabase */
export function workerFromRow(row: Record<string, any>, id: string): WorkerModel {
  let workerImageUrl = row.image_url ?? '';
  if (!workerImageUrl && row.image) {
    const imageMap = row.image as Record<string, any>;
    workerImageUrl = imageMap.image_url ?? imageMap.url ?? '';
  }

  return {
    id,
    uid: row.uid ?? undefined,
    name: row.name ?? '',
    imageUrl: workerImageUrl,
    rating: typeof row.rating === 'string' ? parseFloat(row.rating) || 0 : (row.rating ?? 0),
    description: row.description ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    category: row.category ?? 'Particular',
    areaIds: Array.isArray(row.area_ids) ? row.area_ids : [],
    location: {
      latitude: row.location_lat ?? 0,
      longitude: row.location_lng ?? 0,
    },
    isAvailable: row.is_available ?? true,
    status: normalizeWorkerStatus(row.status),
    rejectionReason: row.rejection_reason ?? undefined,
    approvedBy: row.approved_by ?? undefined,
    processedAt: row.processed_at ? new Date(row.processed_at) : undefined,
    createdAt: row.created_at ? new Date(row.created_at) : undefined,
    document: row.document ?? undefined,
    password: row.password ?? undefined,
    city: row.city ?? undefined,
    province: row.province ?? undefined,
    country: row.country ?? undefined,
    geohash: row.geohash ?? undefined,
    lastLocationUpdate: row.last_location_update ? new Date(row.last_location_update) : undefined,
    profession: row.profession ?? undefined,
    availabilityStatus: row.availability_status ?? 'offline',
    lastSeen: row.last_seen ? new Date(row.last_seen) : undefined,
    maxJobDistance: row.max_job_distance ?? 20,
    esPro: row.es_pro ?? false,
    proPlan: row.pro_plan ?? null,
    proVenceEl: row.pro_vence_el ? new Date(row.pro_vence_el) : null,
    visitasMes: row.visitas_mes ?? 0,
    contactosMes: row.contactos_mes ?? 0,
    identidadVerificada: row.identidad_verificada ?? false,
    matriculaVerificada: row.matricula_verificada ?? false,
    tiempoRespuestaHrs: row.tiempo_respuesta_hrs != null ? Number(row.tiempo_respuesta_hrs) : 24,
    rankingRubro: row.ranking_rubro ?? null,
    ownerName: row.owner_name ?? undefined,
    isMinor: row.is_minor ?? false,
  };
}

export function workerToRow(worker: WorkerModel): Record<string, unknown> {
  return {
    uid: worker.uid ?? null,
    name: worker.name,
    image_url: worker.imageUrl,
    rating: worker.rating,
    description: worker.description,
    phone: worker.phone,
    email: worker.email,
    category: worker.category,
    area_ids: worker.areaIds,
    location_lat: worker.location.latitude,
    location_lng: worker.location.longitude,
    is_available: worker.isAvailable,
    status: worker.status,
    rejection_reason: worker.rejectionReason ?? null,
    approved_by: worker.approvedBy ?? null,
    processed_at: worker.processedAt?.toISOString() ?? null,
    created_at: worker.createdAt?.toISOString() ?? null,
    document: worker.document ?? null,
    password: worker.password ?? null,
    city: worker.city ?? null,
    province: worker.province ?? null,
    country: worker.country ?? null,
    geohash: worker.geohash ?? null,
    last_location_update: worker.lastLocationUpdate?.toISOString() ?? null,
    profession: worker.profession ?? null,
    availability_status: worker.availabilityStatus,
    last_seen: worker.lastSeen?.toISOString() ?? null,
    max_job_distance: worker.maxJobDistance,
    es_pro: worker.esPro ?? false,
    pro_plan: worker.proPlan ?? null,
    pro_vence_el: worker.proVenceEl?.toISOString() ?? null,
    visitas_mes: worker.visitasMes ?? 0,
    contactos_mes: worker.contactosMes ?? 0,
    identidad_verificada: worker.identidadVerificada ?? false,
    matricula_verificada: worker.matriculaVerificada ?? false,
    tiempo_respuesta_hrs: worker.tiempoRespuestaHrs ?? 24,
    ranking_rubro: worker.rankingRubro ?? null,
  };
}
