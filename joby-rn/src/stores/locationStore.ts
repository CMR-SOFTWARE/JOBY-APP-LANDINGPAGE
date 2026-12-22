import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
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

type Snapshot = { location: UserLocation | null; /** Ya se leyó lo guardado en el dispositivo. */ ready: boolean };
const NOT_READY: Snapshot = { location: null, ready: false };
let snapshot: Snapshot = Platform.OS === 'web' ? { location: _location, ready: true } : NOT_READY;
const listeners = new Set<() => void>();
const publish = () => {
  snapshot = { location: _location, ready: true };
  listeners.forEach((listener) => listener());
};

// En native, carga la ubicación persitida de forma asíncrona al arrancar
if (Platform.OS !== 'web') {
  void AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      // Si ya se eligió una ubicación mientras se leía, vale la nueva.
      if (!raw || _location) return;
      const parsed = JSON.parse(raw) as UserLocation;
      if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
        _location = parsed;
      }
    })
    .catch(() => {})
    .finally(publish);
}

export const locationStore = {
  get: (): UserLocation | null => _location,
  set: (loc: UserLocation) => {
    _location = loc;
    publish();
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
    publish();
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

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Ubicación elegida; la pantalla se actualiza cuando cambia. */
export const useClientLocation = (): Snapshot => useSyncExternalStore(subscribe, () => snapshot, () => NOT_READY);

export default locationStore;
