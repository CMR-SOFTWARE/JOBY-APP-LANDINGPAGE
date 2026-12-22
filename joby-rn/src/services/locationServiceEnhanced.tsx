// Versión MEJORADA de locationService - con optimizaciones avanzadas

import * as Location from 'expo-location';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LocationServiceFlutter, LocationData } from './locationServiceFlutter';

export interface EnhancedLocationData extends LocationData {
  timestamp: number;
  accuracyLevel: 'high' | 'medium' | 'low' | 'poor';
  speedCategory: 'stationary' | 'walking' | 'driving' | 'fast';
  indoorProbability: number;
  address?: {
    formatted: string;
    street: string;
    city: string;
    province: string;
    country: string;
    postalCode?: string;
  };
}

export interface LocationCache {
  location: EnhancedLocationData;
  timestamp: number;
  expiresAt: number;
}

export interface GeofenceRegion {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number; // en metros
  type: 'home' | 'work' | 'favorite' | 'restricted';
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
}

export interface LocationHistory {
  timestamp: number;
  latitude: number;
  longitude: number;
  accuracy: number;
  purpose: 'user_request' | 'background' | 'geofence' | 'emergency';
  batteryLevel?: number;
  networkType?: 'wifi' | 'cellular' | 'none';
}

const LOCATION_CACHE_KEY = 'cached_location';
const LOCATION_HISTORY_KEY = 'location_history';
const GEOFENCES_KEY = 'saved_geofences';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutos
const MAX_HISTORY_ENTRIES = 1000;

export class LocationServiceEnhanced {
  private static instance: LocationServiceEnhanced;
  private locationCache: LocationCache | null = null;
  private isTracking = false;
  private trackingSubscription: Location.LocationSubscription | null = null;
  private geofences: GeofenceRegion[] = [];
  private lastKnownLocation: EnhancedLocationData | null = null;

  static getInstance(): LocationServiceEnhanced {
    if (!LocationServiceEnhanced.instance) {
      LocationServiceEnhanced.instance = new LocationServiceEnhanced();
    }
    return LocationServiceEnhanced.instance;
  }

  constructor() {
    this.loadGeofences();
  }

  /// MEJORA 1: Sistema de caché inteligente
  async getCachedLocation(): Promise<EnhancedLocationData | null> {
    try {
      const cached = await AsyncStorage.getItem(LOCATION_CACHE_KEY);
      if (cached) {
        const cache: LocationCache = JSON.parse(cached);
        
        // Verificar si el caché aún es válido
        if (cache.expiresAt > Date.now()) {
          console.log('📍 Usando ubicación cacheada');
          return cache.location;
        } else {
          // Limpiar caché expirado
          await AsyncStorage.removeItem(LOCATION_CACHE_KEY);
        }
      }
    } catch (error) {
      console.error('❌ Error leyendo caché:', error);
    }
    return null;
  }

  /// MEJORA 2: Guardar en caché con análisis de calidad
  async cacheLocation(location: EnhancedLocationData): Promise<void> {
    try {
      const cache: LocationCache = {
        location,
        timestamp: Date.now(),
        expiresAt: Date.now() + CACHE_DURATION,
      };

      await AsyncStorage.setItem(LOCATION_CACHE_KEY, JSON.stringify(cache));
      console.log('💾 Ubicación cacheada exitosamente');
    } catch (error) {
      console.error('❌ Error cacheando ubicación:', error);
    }
  }

  /// MEJORA 3: Obtener ubicación con múltiples intentos y calidad mejorada
  async getCurrentLocationEnhanced(
    maxAttempts: number = 3,
    timeoutMs: number = 15000
  ): Promise<EnhancedLocationData | null> {
    console.log(`🔍 Obteniendo ubicación mejorada (${maxAttempts} intentos)...`);

    // Primero verificar caché
    const cached = await this.getCachedLocation();
    if (cached && this.isLocationRecentEnough(cached.timestamp)) {
      return cached;
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        console.log(`📍 Intento ${attempt}/${maxAttempts}...`);

        const location = await this.getLocationWithTimeout(timeoutMs);
        
        if (location) {
          const enhancedLocation = await this.enhanceLocationData(location);
          
          // Evaluar calidad de la ubicación
          if (this.isLocationQualityGood(enhancedLocation)) {
            await this.cacheLocation(enhancedLocation);
            await this.addToLocationHistory(enhancedLocation, 'user_request');
            this.lastKnownLocation = enhancedLocation;
            return enhancedLocation;
          } else if (attempt < maxAttempts) {
            console.log(`⚠️ Calidad baja, reintentando...`);
            await this.delay(1000); // Esperar 1 segundo entre intentos
          }
        }
      } catch (error) {
        console.error(`❌ Intento ${attempt} fallido:`, error);
        if (attempt === maxAttempts) {
          // Último intento: usar última ubicación conocida
          if (this.lastKnownLocation) {
            console.log('📍 Usando última ubicación conocida');
            return this.lastKnownLocation;
          }
        }
      }
    }

    console.log('❌ No se pudo obtener ubicación después de todos los intentos');
    return null;
  }

  /// MEJORA 4: Obtener ubicación con timeout específico
  private async getLocationWithTimeout(timeoutMs: number): Promise<LocationData | null> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timeout obteniendo ubicación'));
      }, timeoutMs);

      LocationServiceFlutter.getInstance().getCurrentLocation()
        .then((location: LocationData | null) => {
          clearTimeout(timeout);
          resolve(location);
        })
        .catch((error: unknown) => {
          clearTimeout(timeout);
          reject(error);
        });
    });
  }

  /// MEJORA 5: Enriquecer datos de ubicación con análisis avanzado
  private async enhanceLocationData(location: LocationData): Promise<EnhancedLocationData> {
    const enhanced: EnhancedLocationData = {
      ...location,
      timestamp: Date.now(),
      accuracyLevel: this.calculateAccuracyLevel(location.accuracy || 0),
      speedCategory: this.categorizeSpeed(location.speed || 0),
      indoorProbability: this.calculateIndoorProbability(location),
    };

    // Agregar información de dirección si está disponible
    try {
      const addressInfo = await LocationServiceFlutter.getInstance()
        .getLocationFromCoordinates(location.latitude, location.longitude);
      
      if (addressInfo) {
        enhanced.address = {
          formatted: addressInfo.address || '',
          street: '',
          city: addressInfo.city || '',
          province: addressInfo.province || '',
          country: addressInfo.country || '',
        };
      }
    } catch (error) {
      console.log('ℹ️ No se pudo obtener información de dirección');
    }

    return enhanced;
  }

  /// MEJORA 6: Análisis de calidad de ubicación
  private isLocationQualityGood(location: EnhancedLocationData): boolean {
    // Factores de calidad:
    const accuracyGood = (location.accuracy || 0) < 50; // < 50 metros
    const accuracyLevelGood = location.accuracyLevel === 'high' || location.accuracyLevel === 'medium';
    const timestampRecent = (Date.now() - location.timestamp) < 30000; // < 30 segundos
    
    return accuracyGood && accuracyLevelGood && timestampRecent;
  }

  /// MEJORA 7: Calcular nivel de precisión
  private calculateAccuracyLevel(accuracy: number): 'high' | 'medium' | 'low' | 'poor' {
    if (accuracy < 5) return 'high';
    if (accuracy < 20) return 'medium';
    if (accuracy < 100) return 'low';
    return 'poor';
  }

  /// MEJORA 8: Categorizar velocidad
  private categorizeSpeed(speed: number): 'stationary' | 'walking' | 'driving' | 'fast' {
    if (speed < 0.5) return 'stationary';
    if (speed < 2) return 'walking';
    if (speed < 15) return 'driving';
    return 'fast';
  }

  /// MEJORA 9: Calcular probabilidad de estar en interiores
  private calculateIndoorProbability(location: LocationData): number {
    // Lógica simplificada para determinar probabilidad de estar en interiores
    const accuracy = location.accuracy || 0;
    const speed = location.speed || 0;
    
    let probability = 0;
    
    // Alta precisión y velocidad baja sugiere interiores
    if (accuracy < 10 && speed < 0.5) probability += 0.7;
    else if (accuracy < 20 && speed < 1) probability += 0.4;
    
    // Si no hay velocidad de GPS, mayor probabilidad de interiores
    if (speed === 0) probability += 0.3;
    
    return Math.min(probability, 1);
  }

  /// MEJORA 10: Sistema de geofencing avanzado
  async addGeofence(geofence: Omit<GeofenceRegion, 'id'>): Promise<string> {
    const id = `geofence_${Date.now()}`;
    const newGeofence: GeofenceRegion = { ...geofence, id };
    
    this.geofences.push(newGeofence);
    await this.saveGeofences();
    
    console.log(`📍 Geofence agregado: ${geofence.name}`);
    return id;
  }

  /// MEJORA 11: Verificar geofences
  async checkGeofences(location: EnhancedLocationData): Promise<void> {
    for (const geofence of this.geofences) {
      const distance = this.calculateDistance(
        location.latitude,
        location.longitude,
        geofence.latitude,
        geofence.longitude
      );

      const isInside = distance <= geofence.radius;
      const wasInside = this.wasInsideGeofence(geofence.id);

      if (isInside && !wasInside && geofence.notifyOnEnter) {
        this.handleGeofenceEnter(geofence, location);
      } else if (!isInside && wasInside && geofence.notifyOnExit) {
        this.handleGeofenceExit(geofence, location);
      }

      this.updateGeofenceStatus(geofence.id, isInside);
    }
  }

  /// MEJORA 12: Historial de ubicaciones completo
  async addToLocationHistory(
    location: EnhancedLocationData,
    purpose: LocationHistory['purpose']
  ): Promise<void> {
    try {
      const historyJson = await AsyncStorage.getItem(LOCATION_HISTORY_KEY);
      let history: LocationHistory[] = historyJson ? JSON.parse(historyJson) : [];

      const newEntry: LocationHistory = {
        timestamp: location.timestamp,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy || 0,
        purpose,
        batteryLevel: await this.getBatteryLevel(),
        networkType: await this.getNetworkType(),
      };

      history.unshift(newEntry);

      // Mantener solo las entradas más recientes
      if (history.length > MAX_HISTORY_ENTRIES) {
        history = history.slice(0, MAX_HISTORY_ENTRIES);
      }

      await AsyncStorage.setItem(LOCATION_HISTORY_KEY, JSON.stringify(history));
      console.log('📊 Entrada agregada al historial');
    } catch (error) {
      console.error('❌ Error agregando al historial:', error);
    }
  }

  /// MEJORA 13: Análisis de patrones de ubicación
  async analyzeLocationPatterns(): Promise<{
    frequentLocations: Array<{ latitude: number; longitude: number; count: number }>;
    averageAccuracy: number;
    timePatterns: Array<{ hour: number; count: number }>;
  }> {
    try {
      const historyJson = await AsyncStorage.getItem(LOCATION_HISTORY_KEY);
      const history: LocationHistory[] = historyJson ? JSON.parse(historyJson) : [];

      // Analizar ubicaciones frecuentes (clustering simple)
      const locationClusters = new Map<string, number>();
      let totalAccuracy = 0;
      const hourPatterns = new Array(24).fill(0);

      history.forEach(entry => {
        // Clustering por coordenadas aproximadas
        const key = `${Math.round(entry.latitude * 1000)},${Math.round(entry.longitude * 1000)}`;
        locationClusters.set(key, (locationClusters.get(key) || 0) + 1);

        totalAccuracy += entry.accuracy;

        // Patrones por hora
        const hour = new Date(entry.timestamp).getHours();
        hourPatterns[hour]++;
      });

      const frequentLocations = Array.from(locationClusters.entries())
        .map(([key, count]) => {
          const [lat, lon] = key.split(',').map(Number);
          return { latitude: lat / 1000, longitude: lon / 1000, count };
        })
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      const timePatterns = hourPatterns.map((count, hour) => ({ hour, count }));

      return {
        frequentLocations,
        averageAccuracy: history.length > 0 ? totalAccuracy / history.length : 0,
        timePatterns,
      };
    } catch (error) {
      console.error('❌ Error analizando patrones:', error);
      return {
        frequentLocations: [],
        averageAccuracy: 0,
        timePatterns: [],
      };
    }
  }

  /// MEJORA 14: Optimización de batería
  async startOptimizedTracking(
    intervalMs: number = 30000, // 30 segundos por defecto
    accuracy: Location.Accuracy = Location.Accuracy.Balanced
  ): Promise<void> {
    if (this.isTracking) {
      console.log('ℹ️ Ya se está realizando seguimiento');
      return;
    }

    console.log('📍 Iniciando seguimiento optimizado...');
    
    this.trackingSubscription = await Location.watchPositionAsync(
      {
        accuracy,
        timeInterval: intervalMs,
        distanceInterval: 50, // 50 metros mínimo
      },
      async (location) => {
        const enhancedLocation = await this.enhanceLocationData({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy ?? undefined,
          altitude: location.coords.altitude || undefined,
          heading: location.coords.heading || undefined,
          speed: location.coords.speed || undefined,
        });

        await this.addToLocationHistory(enhancedLocation, 'background');
        await this.checkGeofences(enhancedLocation);
        this.lastKnownLocation = enhancedLocation;
      }
    );

    this.isTracking = true;
  }

  /// MEJORA 15: Detener seguimiento con cleanup
  async stopTracking(): Promise<void> {
    if (this.trackingSubscription) {
      await this.trackingSubscription.remove();
      this.trackingSubscription = null;
      this.isTracking = false;
      console.log('📍 Seguimiento detenido');
    }
  }

  /// Métodos helper
  private isLocationRecentEnough(timestamp: number): boolean {
    return (Date.now() - timestamp) < CACHE_DURATION;
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async saveGeofences(): Promise<void> {
    await AsyncStorage.setItem(GEOFENCES_KEY, JSON.stringify(this.geofences));
  }

  private async loadGeofences(): Promise<void> {
    try {
      const geofencesJson = await AsyncStorage.getItem(GEOFENCES_KEY);
      if (geofencesJson) {
        this.geofences = JSON.parse(geofencesJson);
      }
    } catch (error) {
      console.error('❌ Error cargando geofences:', error);
    }
  }

  private wasInsideGeofence(geofenceId: string): boolean {
    // Implementar lógica para verificar estado anterior del geofence
    return false; // Simplificado para ejemplo
  }

  private updateGeofenceStatus(geofenceId: string, isInside: boolean): void {
    // Implementar lógica para actualizar estado del geofence
  }

  private handleGeofenceEnter(geofence: GeofenceRegion, location: EnhancedLocationData): void {
    console.log(`📍 Entrando en geofence: ${geofence.name}`);
    // Aquí se podría enviar notificación, ejecutar acción, etc.
  }

  private handleGeofenceExit(geofence: GeofenceRegion, location: EnhancedLocationData): void {
    console.log(`📍 Saliendo de geofence: ${geofence.name}`);
    // Aquí se podría enviar notificación, ejecutar acción, etc.
  }

  private async getBatteryLevel(): Promise<number | undefined> {
    try {
      if (Platform.OS === 'ios') {
        // En iOS, se necesitaría una librería adicional
        return undefined;
      }
      // Android battery level (requiere permisos adicionales)
      return undefined;
    } catch (error) {
      return undefined;
    }
  }

  private async getNetworkType(): Promise<'wifi' | 'cellular' | 'none'> {
    try {
      // Esto requeriría @react-native-community/netinfo
      return 'wifi'; // Simplificado
    } catch (error) {
      return 'none';
    }
  }

  /// Exportar historial para análisis
  async exportLocationHistory(): Promise<LocationHistory[]> {
    try {
      const historyJson = await AsyncStorage.getItem(LOCATION_HISTORY_KEY);
      return historyJson ? JSON.parse(historyJson) : [];
    } catch (error) {
      console.error('❌ Error exportando historial:', error);
      return [];
    }
  }

  /// Limpiar datos antiguos
  async cleanupOldData(daysToKeep: number = 30): Promise<void> {
    try {
      const historyJson = await AsyncStorage.getItem(LOCATION_HISTORY_KEY);
      const history: LocationHistory[] = historyJson ? JSON.parse(historyJson) : [];

      const cutoffTime = Date.now() - (daysToKeep * 24 * 60 * 60 * 1000);
      const filteredHistory = history.filter(entry => entry.timestamp > cutoffTime);

      await AsyncStorage.setItem(LOCATION_HISTORY_KEY, JSON.stringify(filteredHistory));
      console.log(`🧹 Limpieza completada: ${history.length - filteredHistory.length} entradas eliminadas`);
    } catch (error) {
      console.error('❌ Error en limpieza:', error);
    }
  }
}

export default LocationServiceEnhanced.getInstance();
