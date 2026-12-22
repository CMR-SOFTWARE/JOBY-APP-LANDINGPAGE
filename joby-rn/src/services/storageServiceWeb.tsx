// Versión web de storageService - usando localStorage en lugar de MMKV

export class StorageServiceWeb {
  private static instance: StorageServiceWeb;

  static getInstance(): StorageServiceWeb {
    if (!StorageServiceWeb.instance) {
      StorageServiceWeb.instance = new StorageServiceWeb();
    }
    return StorageServiceWeb.instance;
  }

  // Guardar datos
  set<T>(key: string, value: T): void {
    try {
      if (typeof value === 'object' && value !== null) {
        localStorage.setItem(key, JSON.stringify(value));
      } else {
        localStorage.setItem(key, String(value));
      }
    } catch (error) {
      console.error(`Error saving data for key ${key}:`, error);
    }
  }

  // Obtener datos
  get<T>(key: string, defaultValue?: T): T | undefined {
    try {
      const value = localStorage.getItem(key);
      if (value === null) {
        return defaultValue;
      }

      // Intentar parsear como JSON
      try {
        return JSON.parse(value) as T;
      } catch {
        // Si no es JSON, devolver el valor directamente
        return value as T;
      }
    } catch (error) {
      console.error(`Error reading data for key ${key}:`, error);
      return defaultValue;
    }
  }

  // Eliminar dato
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error(`Error removing data for key ${key}:`, error);
    }
  }

  // Limpiar todos los datos
  clear(): void {
    try {
      localStorage.clear();
    } catch (error) {
      console.error('Error clearing storage:', error);
    }
  }

  // Verificar si existe una clave
  contains(key: string): boolean {
    try {
      return localStorage.getItem(key) !== null;
    } catch (error) {
      console.error(`Error checking key ${key}:`, error);
      return false;
    }
  }

  // Obtener todas las claves
  getAllKeys(): string[] {
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) keys.push(key);
      }
      return keys;
    } catch (error) {
      console.error('Error getting all keys:', error);
      return [];
    }
  }

  // Métodos específicos para Joby
  saveUserPreferences(preferences: {
    theme?: 'light' | 'dark' | 'auto';
    language?: string;
    notifications?: boolean;
    locationSharing?: boolean;
  }): void {
    this.set('user_preferences', preferences);
  }

  getUserPreferences(): {
    theme: 'light' | 'dark' | 'auto';
    language: string;
    notifications: boolean;
    locationSharing: boolean;
  } {
    const prefs = this.get('user_preferences');
    return (prefs as any) || {
      theme: 'auto',
      language: 'es',
      notifications: true,
      locationSharing: true
    };
  }

  saveLastLogin(email: string): void {
    this.set('last_login', {
      email,
      timestamp: Date.now()
    });
  }

  getLastLogin(): { email: string; timestamp: number } | undefined {
    return this.get('last_login');
  }

  saveSearchHistory(searches: string[]): void {
    this.set('search_history', searches.slice(-10)); // Guardar solo los últimos 10
  }

  getSearchHistory(): string[] {
    const history = this.get('search_history');
    return (history as any) || [];
  }

  saveFavoriteWorkers(workerIds: string[]): void {
    this.set('favorite_workers', workerIds);
  }

  getFavoriteWorkers(): string[] {
    const favorites = this.get('favorite_workers');
    return (favorites as any) || [];
  }

  saveAppSettings(settings: {
    firstLaunch?: boolean;
    onboardingCompleted?: boolean;
    termsAccepted?: boolean;
    privacyAccepted?: boolean;
  }): void {
    this.set('app_settings', settings);
  }

  getAppSettings(): {
    firstLaunch: boolean;
    onboardingCompleted: boolean;
    termsAccepted: boolean;
    privacyAccepted: boolean;
  } {
    const settings = this.get('app_settings');
    return (settings as any) || {
      firstLaunch: true,
      onboardingCompleted: false,
      termsAccepted: false,
      privacyAccepted: false
    };
  }

  // Cache de datos para mejorar rendimiento
  cacheData<T>(key: string, data: T, ttlMinutes: number = 30): void {
    const cacheItem = {
      data,
      timestamp: Date.now(),
      ttl: ttlMinutes * 60 * 1000 // Convertir a milisegundos
    };
    this.set(`cache_${key}`, cacheItem);
  }

  getCachedData<T>(key: string): T | null {
    const cacheItem = this.get<{ data: T; timestamp: number; ttl: number }>(`cache_${key}`);
    
    if (!cacheItem) {
      return null;
    }

    // Verificar si el cache ha expirado
    if (Date.now() - cacheItem.timestamp > cacheItem.ttl) {
      this.remove(`cache_${key}`);
      return null;
    }

    return cacheItem.data;
  }

  // Estadísticas de uso
  saveUsageStats(stats: {
    appOpens: number;
    lastOpenTime: number;
    totalUsageTime: number;
  }): void {
    this.set('usage_stats', stats);
  }

  getUsageStats(): {
    appOpens: number;
    lastOpenTime: number;
    totalUsageTime: number;
  } {
    const stats = this.get('usage_stats');
    return (stats as any) || {
      appOpens: 0,
      lastOpenTime: 0,
      totalUsageTime: 0
    };
  }
}

export default StorageServiceWeb.getInstance();
