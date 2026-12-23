import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type Place = { latitude: number; longitude: number; city: string; province: string };

async function readWebPlace(latitude: number, longitude: number): Promise<Place> {
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`);
  if (!response.ok) throw new Error('sin respuesta del mapa');
  const address = (await response.json())?.address ?? {};
  return {
    latitude,
    longitude,
    city: address.city || address.town || address.village || address.municipality || address.county || '',
    province: address.state || address.region || '',
  };
}

/** Lee la posición y la convierte en localidad y provincia. El permiso ya tiene que estar dado. */
export async function readCurrentPlace(): Promise<Place> {
  if (Platform.OS === 'web') {
    const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation
        ? navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 12000 })
        : reject(new Error('sin geolocalización'))
    );
    return readWebPlace(coords.latitude, coords.longitude);
  }
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const [found] = await Location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude });
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    city: found?.city || found?.district || found?.subregion || '',
    province: found?.region || '',
  };
}
