// ClientLocationService — Supabase

import { supabase } from '../config/supabase';
import { workerFromRow } from '../models/WorkerModel';
import LocationServiceFlutter, { LocationData, CityLocation, AVAILABLE_CITIES } from './locationServiceFlutter';

export interface ClientLocationModel {
  uid: string;
  email: string;
  latitude: number;
  longitude: number;
  city?: string;
  province?: string;
  country?: string;
  address?: string;
  geohash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkerSearchResult {
  uid: string;
  name: string;
  email: string;
  areas: string[];
  rating: number;
  hourlyRate?: number;
  experience?: number;
  distance: number;
  availability?: 'available' | 'busy' | 'offline';
  lastLocation?: {
    latitude: number;
    longitude: number;
  };
}

/// Servicio para gestionar la ubicación de clientes - exactamente como Flutter
export class ClientLocationServiceFlutter {
  private static instance: ClientLocationServiceFlutter;
  private readonly collection = 'client_locations';
  private readonly workersCollection = 'workers';

  static getInstance(): ClientLocationServiceFlutter {
    if (!ClientLocationServiceFlutter.instance) {
      ClientLocationServiceFlutter.instance = new ClientLocationServiceFlutter();
    }
    return ClientLocationServiceFlutter.instance;
  }

  /// Ciudades disponibles para selección manual - exactamente como Flutter
  getAvailableCities(): CityLocation[] {
    return AVAILABLE_CITIES;
  }

  /// Busca ciudades por nombre
  searchCities(query: string): CityLocation[] {
    const lowerQuery = query.toLowerCase();
    return AVAILABLE_CITIES.filter(city => 
      city.name.toLowerCase().includes(lowerQuery) ||
      city.province.toLowerCase().includes(lowerQuery)
    );
  }

  /// Verifica y solicita permisos de ubicación - exactamente como Flutter
  async requestLocationPermission(): Promise<boolean> {
    return await LocationServiceFlutter.requestLocationPermission();
  }

  /// Obtiene la ubicación actual del cliente - exactamente como Flutter
  async getCurrentLocation(): Promise<LocationData | null> {
    try {
      console.log('🔍 Obteniendo ubicación del cliente...');
      
      const location = await LocationServiceFlutter.getCurrentLocation();
      
      if (location) {
        console.log(`📍 Ubicación cliente obtenida: ${location.latitude}, ${location.longitude}`);
      }
      
      return location;
    } catch (error) {
      console.error('❌ Error obteniendo ubicación del cliente:', error);
      return null;
    }
  }

  /// Obtiene información de la ubicación a partir de coordenadas - exactamente como Flutter
  async getLocationFromCoordinates(latitude: number, longitude: number): Promise<{
    city: string;
    province: string;
    country: string;
    address?: string;
  } | null> {
    try {
      console.log(`🔍 Geocoding inverso para cliente: ${latitude}, ${longitude}`);
      
      const locationModel = await LocationServiceFlutter.getLocationFromCoordinates(latitude, longitude);
      
      if (locationModel) {
        return {
          city: locationModel.city || 'Desconocida',
          province: locationModel.province || 'Desconocida',
          country: locationModel.country || 'Argentina',
          address: locationModel.address,
        };
      }
      
      return null;
    } catch (error) {
      console.error('❌ Error en geocoding inverso de cliente:', error);
      return null;
    }
  }

  /// Guarda la ubicación del cliente en Firestore - exactamente como Flutter
  async saveClientLocation(
    uid: string,
    email: string,
    location: LocationData,
    locationInfo?: { city: string; province: string; country: string; address?: string }
  ): Promise<boolean> {
    try {
      console.log('💾 Guardando ubicación del cliente...');

      const clientLocation: ClientLocationModel = {
        uid,
        email,
        latitude: location.latitude,
        longitude: location.longitude,
        city: locationInfo?.city,
        province: locationInfo?.province,
        country: locationInfo?.country,
        address: locationInfo?.address,
        geohash: this.generateGeohash(location.latitude, location.longitude),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await supabase.from(this.collection).upsert({
        uid,
        email,
        latitude: clientLocation.latitude,
        longitude: clientLocation.longitude,
        city: clientLocation.city,
        province: clientLocation.province,
        country: clientLocation.country,
        address: clientLocation.address,
        geohash: clientLocation.geohash,
        created_at: clientLocation.createdAt.toISOString(),
        updated_at: clientLocation.updatedAt.toISOString(),
      });
      
      console.log('✅ Ubicación del cliente guardada exitosamente');
      return true;
    } catch (error) {
      console.error('❌ Error guardando ubicación del cliente:', error);
      return false;
    }
  }

  /// Obtiene la ubicación guardada del cliente - exactamente como Flutter
  async getClientLocation(uid: string): Promise<ClientLocationModel | null> {
    try {
      console.log('🔍 Obteniendo ubicación guardada del cliente...');
      
      const { data, error } = await supabase.from(this.collection).select('*').eq('uid', uid).maybeSingle();
      if (error) throw error;
      if (data) {
        const row = data as Record<string, unknown>;
        console.log('✅ Ubicación del cliente encontrada');
        return {
          uid: row.uid as string,
          email: (row.email as string) ?? '',
          latitude: (row.latitude as number) ?? 0,
          longitude: (row.longitude as number) ?? 0,
          city: row.city as string | undefined,
          province: row.province as string | undefined,
          country: row.country as string | undefined,
          address: row.address as string | undefined,
          geohash: row.geohash as string | undefined,
          createdAt: row.created_at ? new Date(row.created_at as string) : new Date(),
          updatedAt: row.updated_at ? new Date(row.updated_at as string) : new Date(),
        };
      }
      
      console.log('ℹ️ No hay ubicación guardada para este cliente');
      return null;
    } catch (error) {
      console.error('❌ Error obteniendo ubicación del cliente:', error);
      return null;
    }
  }

  /// Busca trabajadores cercanos - exactamente como Flutter
  private normalizeAvailability(
    value: 'online' | 'offline' | 'busy' | 'on_break' | 'available' | undefined
  ): 'available' | 'busy' | 'offline' {
    if (value === 'online' || value === 'available') return 'available';
    if (value === 'busy' || value === 'on_break') return 'busy';
    return 'offline';
  }

  async findNearbyWorkers(
    clientLatitude: number,
    clientLongitude: number,
    maxRadiusKm: number = 50,
    areas?: string[]
  ): Promise<WorkerSearchResult[]> {
    try {
      console.log(`🔍 Buscando trabajadores cercanos (${maxRadiusKm}km radio)...`);

      const { data: workerRows, error } = await supabase
        .from(this.workersCollection)
        .select('*')
        .eq('status', 'approved');

      if (error) throw error;

      const nearbyWorkers: WorkerSearchResult[] = [];

      for (const row of workerRows ?? []) {
        const workerData = workerFromRow(row, row.id as string);

        if (areas && areas.length > 0) {
          const workerAreas = workerData.areaIds || [];
          const hasMatchingArea = areas.some((area) => workerAreas.includes(area));
          if (!hasMatchingArea) continue;
        }

        const workerLocation = workerData.location;
        if (workerLocation) {
          const distance = LocationServiceFlutter.calculateDistance(
            clientLatitude,
            clientLongitude,
            workerLocation.latitude,
            workerLocation.longitude
          );

          if (distance <= maxRadiusKm * 1000) {
            nearbyWorkers.push({
              uid: workerData.id,
              name: workerData.name || 'Sin nombre',
              email: workerData.email || '',
              areas: workerData.areaIds || [],
              rating: workerData.rating || 0,
              hourlyRate: undefined,
              experience: undefined,
              distance: distance,
              availability: this.normalizeAvailability(workerData.availabilityStatus),
              lastLocation: {
                latitude: workerLocation.latitude,
                longitude: workerLocation.longitude,
              },
            });
          }
        }
      }

      // Ordenar por distancia (más cercano primero)
      nearbyWorkers.sort((a, b) => a.distance - b.distance);

      console.log(`✅ Encontrados ${nearbyWorkers.length} trabajadores cercanos`);
      return nearbyWorkers;
    } catch (error) {
      console.error('❌ Error buscando trabajadores cercanos:', error);
      return [];
    }
  }

  /// Actualiza la ubicación del cliente
  async updateClientLocation(
    uid: string,
    location: LocationData,
    locationInfo?: { city: string; province: string; country: string; address?: string }
  ): Promise<boolean> {
    try {
      console.log('🔄 Actualizando ubicación del cliente...');

      const { data: existing } = await supabase.from(this.collection).select('uid').eq('uid', uid).maybeSingle();
      if (!existing) {
        console.log('ℹ️ Cliente no encontrado para actualizar');
        return false;
      }

      const { error } = await supabase
        .from(this.collection)
        .update({
          latitude: location.latitude,
          longitude: location.longitude,
          city: locationInfo?.city,
          province: locationInfo?.province,
          country: locationInfo?.country,
          address: locationInfo?.address,
          geohash: this.generateGeohash(location.latitude, location.longitude),
          updated_at: new Date().toISOString(),
        })
        .eq('uid', uid);

      if (error) throw error;
      console.log('✅ Ubicación del cliente actualizada');
      return true;
    } catch (error) {
      console.error('❌ Error actualizando ubicación del cliente:', error);
      return false;
    }
  }

  /// Elimina la ubicación del cliente
  async deleteClientLocation(uid: string): Promise<boolean> {
    try {
      console.log('🗑️ Eliminando ubicación del cliente...');

      const { error } = await supabase.from(this.collection).delete().eq('uid', uid);
      if (error) throw error;

      console.log('✅ Ubicación del cliente eliminada');
      return true;
    } catch (error) {
      console.error('❌ Error eliminando ubicación del cliente:', error);
      return false;
    }
  }

  /// Obtiene todos los clientes con ubicación - para admin
  async getAllClientsWithLocation(): Promise<ClientLocationModel[]> {
    try {
      console.log('🔍 Obteniendo todos los clientes con ubicación...');

      const { data: rows, error } = await supabase.from(this.collection).select('*');
      if (error) throw error;

      const clients: ClientLocationModel[] = (rows ?? []).map((row) => {
        const r = row as Record<string, unknown>;
        return {
          uid: r.uid as string,
          email: (r.email as string) ?? '',
          latitude: (r.latitude as number) ?? 0,
          longitude: (r.longitude as number) ?? 0,
          city: r.city as string | undefined,
          province: r.province as string | undefined,
          country: r.country as string | undefined,
          address: r.address as string | undefined,
          geohash: r.geohash as string | undefined,
          createdAt: r.created_at ? new Date(r.created_at as string) : new Date(),
          updatedAt: r.updated_at ? new Date(r.updated_at as string) : new Date(),
        };
      });

      console.log(`✅ Encontrados ${clients.length} clientes con ubicación`);
      return clients;
    } catch (error) {
      console.error('❌ Error obteniendo clientes con ubicación:', error);
      return [];
    }
  }

  /// Genera un geohash simple para búsquedas geográficas
  private generateGeohash(latitude: number, longitude: number): string {
    // Geohash simplificado para compatibilidad
    // En producción, usar una librería como 'ngeohash'
    const lat = latitude.toString().substring(0, 6);
    const lon = longitude.toString().substring(0, 6);
    return `${lat}_${lon}`;
  }

  /// Verifica si un cliente tiene ubicación guardada
  async hasClientLocation(uid: string): Promise<boolean> {
    try {
      const location = await this.getClientLocation(uid);
      return location !== null;
    } catch (error) {
      console.error('❌ Error verificando ubicación del cliente:', error);
      return false;
    }
  }

  /// Obtiene estadísticas de ubicación de clientes
  async getLocationStats(): Promise<{
    totalClients: number;
    clientsByCity: Record<string, number>;
    clientsByProvince: Record<string, number>;
  }> {
    try {
      console.log('📊 Obteniendo estadísticas de ubicación...');
      
      const clients = await this.getAllClientsWithLocation();
      const clientsByCity: Record<string, number> = {};
      const clientsByProvince: Record<string, number> = {};

      clients.forEach(client => {
        const city = client.city || 'Desconocida';
        const province = client.province || 'Desconocida';

        clientsByCity[city] = (clientsByCity[city] || 0) + 1;
        clientsByProvince[province] = (clientsByProvince[province] || 0) + 1;
      });

      const stats = {
        totalClients: clients.length,
        clientsByCity,
        clientsByProvince,
      };

      console.log('✅ Estadísticas de ubicación obtenidas');
      return stats;
    } catch (error) {
      console.error('❌ Error obteniendo estadísticas de ubicación:', error);
      return {
        totalClients: 0,
        clientsByCity: {},
        clientsByProvince: {},
      };
    }
  }

  /// Para web - simula ubicación basada en selección de ciudad
  async getWebLocation(cityName?: string): Promise<LocationData | null> {
    try {
      if (cityName) {
        const city = AVAILABLE_CITIES.find(c => 
          c.name.toLowerCase() === cityName.toLowerCase()
        );
        
        if (city) {
          return {
            latitude: city.latitude,
            longitude: city.longitude,
            accuracy: 1000,
          };
        }
      }

      // Ubicación por defecto para web (Buenos Aires)
      return {
        latitude: -34.6037,
        longitude: -58.3816,
        accuracy: 1000,
      };
    } catch (error) {
      console.error('❌ Error obteniendo ubicación web:', error);
      return null;
    }
  }
}

export default ClientLocationServiceFlutter.getInstance();
