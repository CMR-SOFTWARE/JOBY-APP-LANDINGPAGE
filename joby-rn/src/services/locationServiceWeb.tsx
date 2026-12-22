// Versión web de locationService - sin componentes nativos

interface LocationData {
  latitude: number;
  longitude: number;
}

export class LocationServiceWeb {
  private static instance: LocationServiceWeb;

  static getInstance(): LocationServiceWeb {
    if (!LocationServiceWeb.instance) {
      LocationServiceWeb.instance = new LocationServiceWeb();
    }
    return LocationServiceWeb.instance;
  }

  // Simular obtención de ubicación para web
  async getCurrentLocation(): Promise<LocationData | null> {
    try {
      // Simular ubicación de NYC para pruebas web
      return {
        latitude: 40.7128,
        longitude: -74.0060
      };
    } catch (error) {
      console.error('Error getting location:', error);
      return null;
    }
  }

  // Simular cálculo de distancia
  async getDistanceBetweenPoints(
    point1: LocationData,
    point2: LocationData
  ): Promise<number> {
    // Fórmula Haversine simplificada
    const R = 6371000; // Radio de la Tierra en metros
    const dLat = this.toRadians(point2.latitude - point1.latitude);
    const dLon = this.toRadians(point2.longitude - point1.longitude);
    
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(point1.latitude)) * Math.cos(this.toRadians(point2.latitude)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // Simular watch position
  async watchPosition(callback: (location: LocationData) => void): Promise<string> {
    // Simular actualización de posición cada 5 segundos
    const interval = setInterval(() => {
      const mockLocation: LocationData = {
        latitude: 40.7128 + (Math.random() - 0.5) * 0.01,
        longitude: -74.0060 + (Math.random() - 0.5) * 0.01
      };
      callback(mockLocation);
    }, 5000);

    return interval.toString();
  }

  // Simular stop watching
  async stopWatching(watchId: string): Promise<void> {
    clearInterval(parseInt(watchId));
  }

  // Simular request permissions
  async requestPermissions(): Promise<boolean> {
    return true; // Simular permisos concedidos
  }

  // Helper function
  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  // Simular check permissions
  async checkPermissions(): Promise<'granted' | 'denied' | 'prompt'> {
    return 'granted';
  }

  // Simular is location enabled
  async isLocationEnabled(): Promise<boolean> {
    return true;
  }
}

export default LocationServiceWeb.getInstance();
