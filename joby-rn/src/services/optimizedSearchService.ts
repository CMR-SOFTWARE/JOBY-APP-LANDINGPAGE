import { supabase } from '../config/supabase';
import { WorkerModel, workerFromRow } from '../models/WorkerModel';
import { calculateDistance } from '../models/LocationModel';
import * as GeohashUtil from '../utils/geohash';

const TABLE = 'workers';

export interface SearchOptions {
  userLat: number;
  userLon: number;
  radiusKm: number;
  profession?: string;
  category?: string;
  availabilityStatus?: string;
  limit?: number;
  onlyAvailable?: boolean;
}

export class OptimizedSearchService {
  static async findNearbyWorkersOptimized(options: SearchOptions): Promise<WorkerModel[]> {
    const {
      userLat,
      userLon,
      radiusKm,
      profession,
      category,
      availabilityStatus,
      limit: resultLimit = 20,
      onlyAvailable = true,
    } = options;

    try {
      console.log('🔍 Iniciando búsqueda optimizada de trabajadores cercanos...');
      console.log(`📍 Ubicación: ${userLat}, ${userLon}`);
      console.log(`📏 Radio: ${radiusKm}km`);

      const userGeohash = GeohashUtil.encode(userLat, userLon, 7);
      console.log(`🔢 Geohash usuario: ${userGeohash}`);

      const geohashNeighbors = GeohashUtil.neighbors(userGeohash);
      geohashNeighbors.push(userGeohash);
      console.log(`🗺️ Buscando en ${geohashNeighbors.length} geohashes`);

      let q = supabase.from(TABLE).select('*');

      if (profession) {
        q = q.eq('profession', profession);
      }
      if (category && category !== 'Todos') {
        q = q.eq('category', category);
      }
      if (availabilityStatus) {
        q = q.eq('availability_status', availabilityStatus);
      }

      const { data: snapshot, error } = await q.limit(resultLimit * 2);
      if (error) {
        console.error('❌ Error en búsqueda optimizada:', error);
        return [];
      }

      console.log(`📥 Se obtuvieron ${snapshot?.length ?? 0} documentos brutos`);

      const nearbyWorkers: WorkerModel[] = [];

      for (const row of snapshot ?? []) {
        try {
          const worker = workerFromRow(row, row.id as string);
          if (worker.status !== 'approved') continue;
          if (onlyAvailable && !worker.isAvailable) continue;

          if (worker.location.latitude === 0 && worker.location.longitude === 0) {
            continue;
          }

          const distance = calculateDistance(
            userLat,
            userLon,
            worker.location.latitude,
            worker.location.longitude
          );

          if (distance <= radiusKm && distance <= worker.maxJobDistance) {
            nearbyWorkers.push(worker);
            console.log(`✅ Trabajador encontrado: ${worker.name} - ${distance.toFixed(2)}km`);
          }
        } catch (e) {
          console.error('❌ Error procesando trabajador:', e);
          continue;
        }
      }

      nearbyWorkers.sort((a, b) => {
        const distA = calculateDistance(userLat, userLon, a.location.latitude, a.location.longitude);
        const distB = calculateDistance(userLat, userLon, b.location.latitude, b.location.longitude);
        return distA - distB;
      });

      const finalWorkers = nearbyWorkers.slice(0, resultLimit);
      console.log(`🎯 Se encontraron ${finalWorkers.length} trabajadores finales`);

      return finalWorkers;
    } catch (e) {
      console.error('❌ Error en búsqueda optimizada:', e);
      return [];
    }
  }

  static async getGeographicStats(): Promise<Record<string, any>> {
    try {
      const { data: snapshot, error } = await supabase.from(TABLE).select('*');
      if (error) return {};
      const workers = (snapshot ?? [])
        .map((row) => workerFromRow(row, row.id as string))
        .filter((w) => w.status === 'approved');

      const byCity: Record<string, number> = {};
      const byProvince: Record<string, number> = {};

      for (const w of workers) {
        if (w.city) byCity[w.city] = (byCity[w.city] ?? 0) + 1;
        if (w.province) byProvince[w.province] = (byProvince[w.province] ?? 0) + 1;
      }

      return {
        totalWorkers: workers.length,
        byCity,
        byProvince,
        onlineCount: workers.filter((w) => w.availabilityStatus === 'online').length,
      };
    } catch (e) {
      console.error('Error obteniendo estadísticas geográficas:', e);
      return {};
    }
  }
}

export default OptimizedSearchService;
