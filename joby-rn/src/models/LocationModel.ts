export interface LocationModel {
  latitude: number;
  longitude: number;
  geohash: string;
  address: string;
  city: string;
  province: string;
  country: string;
  updatedAt: Date;
}

function parseDate(v: unknown): Date {
  if (v == null) return new Date();
  if (v instanceof Date) return v;
  const any = v as { toDate?: () => Date };
  if (typeof any.toDate === 'function') return any.toDate();
  return new Date(v as string);
}

export function locationFromFirestore(data: Record<string, any>): LocationModel {
  return {
    latitude: data['latitude'] ?? 0,
    longitude: data['longitude'] ?? 0,
    geohash: data['geohash'] ?? '',
    address: data['address'] ?? '',
    city: data['city'] ?? '',
    province: data['province'] ?? '',
    country: data['country'] ?? '',
    updatedAt: parseDate(data['updatedAt']),
  };
}

export function locationToFirestore(location: LocationModel): Record<string, unknown> {
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    geohash: location.geohash,
    address: location.address,
    city: location.city,
    province: location.province,
    country: location.country,
    updated_at: location.updatedAt.toISOString(),
  };
}

export function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const earthRadius = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadius * c;
}

function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}
