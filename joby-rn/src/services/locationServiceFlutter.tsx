// Versión completa de locationService - replicando Flutter exactamente

import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { requestForegroundLocationPermission } from '../utils/requestForegroundLocationPermission';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  altitude?: number;
  heading?: number;
  speed?: number;
}

export interface LocationModel {
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  province?: string;
  country?: string;
}

export interface CityLocation {
  name: string;
  province: string;
  country: string;
  latitude: number;
  longitude: number;
}

// Ciudades disponibles - exactamente como en Flutter
export const AVAILABLE_CITIES: CityLocation[] = [
  // Buenos Aires
  {
    name: 'San Nicolás de los Arroyos',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -33.3359,
    longitude: -60.2351
  },
  {
    name: 'Ramallo',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -33.4900,
    longitude: -60.0500
  },
  {
    name: 'San Pedro',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -33.6833,
    longitude: -59.6667
  },
  {
    name: 'Pergamino',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -33.8996,
    longitude: -60.5731
  },
  {
    name: 'Junín',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -34.5833,
    longitude: -60.9500
  },
  {
    name: 'Mar del Plata',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -38.0055,
    longitude: -57.5426
  },
  {
    name: 'Bahía Blanca',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -38.7183,
    longitude: -62.2663
  },
  {
    name: 'Tandil',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -37.3217,
    longitude: -59.1332
  },
  {
    name: 'Olavarría',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -36.8927,
    longitude: -60.3222
  },
  {
    name: 'Azul',
    province: 'Buenos Aires',
    country: 'Argentina',
    latitude: -36.7834,
    longitude: -59.8585
  },
  // CABA
  {
    name: 'Buenos Aires',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.6037,
    longitude: -58.3816
  },
  {
    name: 'Palermo',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.5751,
    longitude: -58.4376
  },
  {
    name: 'Recoleta',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.5951,
    longitude: -58.3960
  },
  {
    name: 'Belgrano',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.5632,
    longitude: -58.4525
  },
  {
    name: 'Caballito',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.6087,
    longitude: -58.4341
  },
  {
    name: 'Villa Urquiza',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.5649,
    longitude: -58.4953
  },
  {
    name: 'Flores',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.6296,
    longitude: -58.4637
  },
  {
    name: 'Constitución',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.6271,
    longitude: -58.3797
  },
  {
    name: 'San Telmo',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.6107,
    longitude: -58.3715
  },
  {
    name: 'La Boca',
    province: 'CABA',
    country: 'Argentina',
    latitude: -34.6351,
    longitude: -58.3630
  },
  // Córdoba
  {
    name: 'Córdoba',
    province: 'Córdoba',
    country: 'Argentina',
    latitude: -31.4201,
    longitude: -64.1888
  },
  {
    name: 'Villa Carlos Paz',
    province: 'Córdoba',
    country: 'Argentina',
    latitude: -31.4245,
    longitude: -64.4995
  },
  {
    name: 'Río Cuarto',
    province: 'Córdoba',
    country: 'Argentina',
    latitude: -33.1307,
    longitude: -64.3499
  },
  {
    name: 'San Francisco',
    province: 'Córdoba',
    country: 'Argentina',
    latitude: -31.4283,
    longitude: -62.0837
  },
  // Santa Fe
  {
    name: 'Santa Fe',
    province: 'Santa Fe',
    country: 'Argentina',
    latitude: -31.6333,
    longitude: -60.7000
  },
  {
    name: 'Rosario',
    province: 'Santa Fe',
    country: 'Argentina',
    latitude: -32.9442,
    longitude: -60.6392
  },
  {
    name: 'Rafaela',
    province: 'Santa Fe',
    country: 'Argentina',
    latitude: -31.2509,
    longitude: -61.4867
  },
  {
    name: 'Villa Constitución',
    province: 'Santa Fe',
    country: 'Argentina',
    latitude: -33.2285,
    longitude: -60.3353
  },
  // Mendoza
  {
    name: 'Mendoza',
    province: 'Mendoza',
    country: 'Argentina',
    latitude: -32.8895,
    longitude: -68.8458
  },
  {
    name: 'San Rafael',
    province: 'Mendoza',
    country: 'Argentina',
    latitude: -34.6175,
    longitude: -68.3300
  },
];

export class LocationServiceFlutter {
  private static instance: LocationServiceFlutter;

  static getInstance(): LocationServiceFlutter {
    if (!LocationServiceFlutter.instance) {
      LocationServiceFlutter.instance = new LocationServiceFlutter();
    }
    return LocationServiceFlutter.instance;
  }

  /// Verifica y solicita permisos de ubicación (solo primer plano; aviso destacado antes del diálogo del sistema).
  async requestLocationPermission(): Promise<boolean> {
    try {
      console.log('🔍 Verificando permisos de ubicación...');
      const ok = await requestForegroundLocationPermission();
      if (!ok) {
        console.log('🚫 Permiso de ubicación denegado');
        return false;
      }
      console.log('✅ Permiso de ubicación concedido');
      return true;
    } catch (error) {
      console.error('❌ Error al solicitar permisos:', error);
      return false;
    }
  }

  /// Obtiene la ubicación actual del dispositivo - exactamente como Flutter
  async getCurrentLocation(): Promise<LocationData | null> {
    try {
      console.log('🔍 Obteniendo ubicación actual...');

      if (!await this.requestLocationPermission()) {
        return null;
      }

      // Verificar si el servicio de ubicación está habilitado
      let serviceEnabled = await Location.hasServicesEnabledAsync();
      if (!serviceEnabled) {
        console.log('🚫 Servicio de ubicación desactivado');
        return null;
      }

      // Configuración de ubicación - igual que Flutter
      const locationOptions: Location.LocationOptions = {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 5000, // 5 segundos
        mayShowUserSettingsDialog: true,
      };

      const location = await Location.getCurrentPositionAsync(locationOptions);
      
      console.log(`📍 Ubicación obtenida: ${location.coords.latitude}, ${location.coords.longitude}`);
      
      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy ?? undefined,
        altitude: location.coords.altitude || undefined,
        heading: location.coords.heading || undefined,
        speed: location.coords.speed || undefined,
      };
    } catch (error) {
      console.error('❌ Error al obtener ubicación:', error);
      return null;
    }
  }

  /// Convierte coordenadas a dirección (geocoding inverso) - simulado para web
  async getLocationFromCoordinates(lat: number, lon: number): Promise<LocationModel | null> {
    try {
      console.log(`🔍 Geocoding inverso para: ${lat}, ${lon}`);
      
      // Para web, simulamos geocoding basado en coordenadas conocidas
      const city = this.findNearestCity(lat, lon);
      
      if (city) {
        console.log(`🏙️ Ubicación detectada: ${city.name}, ${city.province}`);
        
        return {
          latitude: lat,
          longitude: lon,
          city: city.name,
          province: city.province,
          country: city.country,
          address: `${city.name}, ${city.province}, ${city.country}`,
        };
      }

      return {
        latitude: lat,
        longitude: lon,
        city: 'Desconocida',
        province: 'Desconocida',
        country: 'Argentina',
        address: 'Ubicación desconocida',
      };
    } catch (error) {
      console.error('❌ Error en geocoding inverso:', error);
      return null;
    }
  }

  /// Encuentra la ciudad más cercana a las coordenadas
  private findNearestCity(lat: number, lon: number): CityLocation | null {
    let nearestCity: CityLocation | null = null;
    let minDistance = Infinity;

    for (const city of AVAILABLE_CITIES) {
      const distance = this.calculateDistance(lat, lon, city.latitude, city.longitude);
      if (distance < minDistance) {
        minDistance = distance;
        nearestCity = city;
      }
    }

    // Si la distancia es muy grande, consideramos que no hay ciudad cercana
    return minDistance < 100000 ? nearestCity : null; // 100km máximo
  }

  /// Calcula distancia entre dos puntos - Fórmula Haversine
  calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Radio de la Tierra en metros
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /// Watch position - monitorea cambios en la ubicación
  async watchPosition(callback: (location: LocationData) => void): Promise<string> {
    try {
      console.log('🔍 Iniciando monitoreo de ubicación...');
      
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 10000, // 10 segundos
          distanceInterval: 100, // 100 metros
        },
        (location) => {
          const locationData: LocationData = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy ?? undefined,
            altitude: location.coords.altitude || undefined,
            heading: location.coords.heading || undefined,
            speed: location.coords.speed || undefined,
          };
          callback(locationData);
        }
      );

      return subscription.toString();
    } catch (error) {
      console.error('❌ Error iniciando monitoreo:', error);
      throw error;
    }
  }

  /// Detiene el monitoreo de ubicación
  async stopWatching(watchId: string): Promise<void> {
    try {
      console.log('🔍 Deteniendo monitoreo de ubicación...');
      // En expo-location, no hay un método directo para detener por ID
      // Esto sería manejado por el estado del componente
    } catch (error) {
      console.error('❌ Error deteniendo monitoreo:', error);
    }
  }

  /// Verifica si el servicio de ubicación está habilitado
  async isLocationEnabled(): Promise<boolean> {
    try {
      return await Location.hasServicesEnabledAsync();
    } catch (error) {
      console.error('❌ Error verificando servicio de ubicación:', error);
      return false;
    }
  }

  /// Obtiene ciudades disponibles para selección manual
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

  /// Helper function - convertir grados a radianes
  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /// Para web - simula ubicación basada en IP o selección manual
  async getWebLocation(): Promise<LocationData | null> {
    try {
      // Simular ubicación de Buenos Aires para web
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

export default LocationServiceFlutter.getInstance();
