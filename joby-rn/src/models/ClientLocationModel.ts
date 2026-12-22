export interface ClientLocationModel {
  id: string;
  clientId: string;
  latitude: number;
  longitude: number;
  city: string;
  province: string;
  country: string;
  geohash: string;
  lastUpdated: Date;
  isAutoDetected: boolean;
  selectedCity?: string;
}

export function clientLocationFromFirestore(data: Record<string, any>, id: string): ClientLocationModel {
  return {
    id,
    clientId: data['clientId'] ?? '',
    latitude: data['latitude'] ?? 0,
    longitude: data['longitude'] ?? 0,
    city: data['city'] ?? '',
    province: data['province'] ?? '',
    country: data['country'] ?? '',
    geohash: data['geohash'] ?? '',
    lastUpdated: data['lastUpdated'] ? new Date(data['lastUpdated'] as string) : new Date(),
    isAutoDetected: data['isAutoDetected'] ?? true,
    selectedCity: data['selectedCity'] ?? undefined,
  };
}

export function clientLocationToFirestore(location: ClientLocationModel): Record<string, unknown> {
  return {
    clientId: location.clientId,
    latitude: location.latitude,
    longitude: location.longitude,
    city: location.city,
    province: location.province,
    country: location.country,
    geohash: location.geohash,
    lastUpdated: location.lastUpdated.toISOString(),
    isAutoDetected: location.isAutoDetected,
    selectedCity: location.selectedCity ?? null,
  };
}
