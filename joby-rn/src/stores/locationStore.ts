import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export interface UserLocation {
  lat: number;
  lng: number;
  city?: string;
  province?: string;
}

const STORAGE_KEY = 'joby_client_location';

// Web fallback: usar localStorage en web, AsyncStorage en native
const readWebLocation = (): UserLocation | null => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserLocation;
    if (typeof parsed?.lat !== 'number' || typeof parsed?.lng !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
};

let _location: UserLocation | null = Platform.OS === 'web' ? readWebLocation() : null;

// En native, carga la ubicación persitida de forma asíncrona al arrancar
if (Platform.OS !== 'web') {
  void AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      if (!raw) return;
      const parsed = JSON.parse(raw) as UserLocation;
      if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
        _location = parsed;
      }
    })
    .catch(() => {});
}

export const locationStore = {
  get: (): UserLocation | null => _location,
  set: (loc: UserLocation) => {
    _location = loc;
    if (Platform.OS === 'web') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
      } catch {
        // no-op
      }
    } else {
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(loc)).catch(() => {});
    }
  },
  clear: () => {
    _location = null;
    if (Platform.OS === 'web') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // no-op
      }
    } else {
      void AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    }
  },
  hasLocation: (): boolean => _location !== null,
};

export default locationStore;
