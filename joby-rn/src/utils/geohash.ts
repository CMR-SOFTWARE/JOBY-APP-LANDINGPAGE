// Implementación de Geohash para búsquedas geográficas optimizadas
// Replicado exactamente desde Flutter (dart_geohash)

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export function encode(latitude: number, longitude: number, precision: number = 9): string {
  let latRange = [-90.0, 90.0];
  let lonRange = [-180.0, 180.0];
  let isEven = true;
  let bit = 0;
  let ch = 0;
  let geohash = '';

  while (geohash.length < precision) {
    if (isEven) {
      const mid = (lonRange[0] + lonRange[1]) / 2;
      if (longitude >= mid) {
        ch |= (1 << (4 - bit));
        lonRange[0] = mid;
      } else {
        lonRange[1] = mid;
      }
    } else {
      const mid = (latRange[0] + latRange[1]) / 2;
      if (latitude >= mid) {
        ch |= (1 << (4 - bit));
        latRange[0] = mid;
      } else {
        latRange[1] = mid;
      }
    }

    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      geohash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return geohash;
}

export function decode(geohash: string): { latitude: number; longitude: number } {
  let latRange = [-90.0, 90.0];
  let lonRange = [-180.0, 180.0];
  let isEven = true;

  for (const c of geohash) {
    const cd = BASE32.indexOf(c);
    for (let j = 4; j >= 0; j--) {
      const mask = 1 << j;
      if (isEven) {
        if (cd & mask) {
          lonRange[0] = (lonRange[0] + lonRange[1]) / 2;
        } else {
          lonRange[1] = (lonRange[0] + lonRange[1]) / 2;
        }
      } else {
        if (cd & mask) {
          latRange[0] = (latRange[0] + latRange[1]) / 2;
        } else {
          latRange[1] = (latRange[0] + latRange[1]) / 2;
        }
      }
      isEven = !isEven;
    }
  }

  return {
    latitude: (latRange[0] + latRange[1]) / 2,
    longitude: (lonRange[0] + lonRange[1]) / 2,
  };
}

export function neighbors(geohash: string): string[] {
  const directions = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  const center = decode(geohash);
  const precision = geohash.length;

  // Estimar el tamaño de celda basado en la precisión
  const latDelta = 180 / Math.pow(2, Math.ceil((precision * 5) / 2));
  const lonDelta = 360 / Math.pow(2, Math.floor((precision * 5) / 2));

  return directions.map(([dLat, dLon]) => {
    const newLat = center.latitude + dLat * latDelta;
    const newLon = center.longitude + dLon * lonDelta;
    return encode(newLat, newLon, precision);
  });
}

// Obtener el prefijo de geohash para un radio dado
export function getGeohashPrefixForRadius(radiusKm: number): number {
  // Precisión de geohash según radio de búsqueda
  if (radiusKm <= 0.5) return 7;
  if (radiusKm <= 2) return 6;
  if (radiusKm <= 10) return 5;
  if (radiusKm <= 50) return 4;
  if (radiusKm <= 200) return 3;
  return 2;
}
