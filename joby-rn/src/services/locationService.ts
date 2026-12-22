import * as Location from 'expo-location';
import { Alert } from 'react-native';
import { requestForegroundLocationPermission } from '../utils/requestForegroundLocationPermission';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp: number;
}

export class LocationService {
  private static instance: LocationService;
  private watchId: Location.LocationSubscription | null = null;
  private isTracking = false;

  static getInstance(): LocationService {
    if (!LocationService.instance) {
      LocationService.instance = new LocationService();
    }
    return LocationService.instance;
  }

  async requestPermissions(): Promise<boolean> {
    try {
      const granted = await requestForegroundLocationPermission();
      if (!granted) {
        Alert.alert(
          'Permiso denegado',
          'Joby necesita acceso a tu ubicación para conectarte con trabajadores cercanos.'
        );
        return false;
      }
      return true;
    } catch (error) {
      console.error('Error requesting location permissions:', error);
      return false;
    }
  }

  async getCurrentLocation(): Promise<LocationData | null> {
    try {
      const hasPermission = await this.requestPermissions();
      if (!hasPermission) {
        return null;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        altitude: location.coords.altitude,
        altitudeAccuracy: location.coords.altitudeAccuracy,
        heading: location.coords.heading,
        speed: location.coords.speed,
        timestamp: location.timestamp,
      };
    } catch (error) {
      console.error('Error getting current location:', error);
      Alert.alert('Error', 'No se pudo obtener tu ubicación actual');
      return null;
    }
  }

  async startLocationTracking(
    onLocationUpdate: (location: LocationData) => void,
    options: {
      accuracy?: Location.Accuracy;
      timeInterval?: number;
      distanceInterval?: number;
    } = {}
  ): Promise<boolean> {
    try {
      const hasPermission = await this.requestPermissions();
      if (!hasPermission) {
        return false;
      }

      if (this.isTracking) {
        console.log('Location tracking already started');
        return true;
      }

      const {
        accuracy = Location.Accuracy.Balanced,
        timeInterval = 5000, // 5 segundos
        distanceInterval = 10, // 10 metros
      } = options;

      this.watchId = await Location.watchPositionAsync(
        {
          accuracy,
          timeInterval,
          distanceInterval,
        },
        (location) => {
          const locationData: LocationData = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy,
            altitude: location.coords.altitude,
            altitudeAccuracy: location.coords.altitudeAccuracy,
            heading: location.coords.heading,
            speed: location.coords.speed,
            timestamp: location.timestamp,
          };
          onLocationUpdate(locationData);
        }
      );

      this.isTracking = true;
      console.log('Location tracking started');
      return true;
    } catch (error) {
      console.error('Error starting location tracking:', error);
      Alert.alert('Error', 'No se pudo iniciar el seguimiento de ubicación');
      return false;
    }
  }

  async stopLocationTracking(): Promise<void> {
    try {
      if (this.watchId !== null) {
        this.watchId.remove();
        this.watchId = null;
      }
      this.isTracking = false;
      console.log('Location tracking stopped');
    } catch (error) {
      console.error('Error stopping location tracking:', error);
    }
  }

  isCurrentlyTracking(): boolean {
    return this.isTracking;
  }

  async getDistanceBetweenPoints(
    point1: { latitude: number; longitude: number },
    point2: { latitude: number; longitude: number }
  ): Promise<number> {
    try {
      // Fórmula de Haversine para calcular distancia entre dos puntos
      const R = 6371e3; // Radio de la Tierra en metros
      const φ1 = (point1.latitude * Math.PI) / 180;
      const φ2 = (point2.latitude * Math.PI) / 180;
      const Δφ = ((point2.latitude - point1.latitude) * Math.PI) / 180;
      const Δλ = ((point2.longitude - point1.longitude) * Math.PI) / 180;

      const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

      return R * c;
    } catch (error) {
      console.error('Error calculating distance:', error);
      return 0;
    }
  }

  async isLocationServicesEnabled(): Promise<boolean> {
    try {
      const providerStatus = await Location.getProviderStatusAsync();
      return providerStatus.locationServicesEnabled;
    } catch (error) {
      console.error('Error checking location services:', error);
      return false;
    }
  }

  async enableLocationServices(): Promise<void> {
    try {
      const enabled = await this.isLocationServicesEnabled();
      if (!enabled) {
        Alert.alert(
          'Servicios de ubicación desactivados',
          'Por favor, activa los servicios de ubicación en tu dispositivo para usar Joby.',
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Configuración',
              onPress: () => {
                // En iOS no se puede abrir directamente la configuración
                // En Android se podría usar Intent, pero es mejor mostrar instrucciones
                Alert.alert(
                  'Instrucciones',
                  'Ve a Configuración > Ubicación y activa los servicios de ubicación.'
                );
              },
            },
          ]
        );
      }
    } catch (error) {
      console.error('Error enabling location services:', error);
    }
  }
}

export default LocationService.getInstance();
