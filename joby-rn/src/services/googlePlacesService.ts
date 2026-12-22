const FUNCTIONS_URL =
  (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '') +
  '/functions/v1/places-proxy';

const ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export interface GoogleGeocodeResult {
  formattedAddress: string;
  lat: number;
  lng: number;
}

type NearbySearchParams = {
  lat: number;
  lng: number;
  /** Categoría de Google. Si el rubro no tiene una, se manda `area` y el servidor busca por palabra. */
  type?: string;
  area?: string;
  radius?: number;
};

export interface GooglePlaceResult {
  placeId: string;
  name: string;
  address: string;
  rating: number;
  userRatingsTotal: number;
  openNow?: boolean;
  photoReference?: string;
  location: { lat: number; lng: number };
}

export interface PlacesSearchResponse {
  results: GooglePlaceResult[];
  error?: string;
  status?: string;
}

interface PlacesPhoto {
  photo_reference?: string;
}

interface PlacesResult {
  place_id?: string;
  name?: string;
  vicinity?: string;
  rating?: number;
  user_ratings_total?: number;
  opening_hours?: { open_now?: boolean };
  photos?: PlacesPhoto[];
  types?: string[];
  geometry?: { location?: { lat?: number; lng?: number } };
}

// Solo en memoria: las reglas de Google no permiten guardar los datos de los locales.
const searches = new Map<string, Promise<PlacesSearchResponse>>();
const photoUrls = new Map<string, Promise<string>>();

/** Llama a la Edge Function places-proxy usando fetch directo con anon key. */
async function callProxy(body: Record<string, unknown>): Promise<{ payload: any; httpStatus: number }> {
  const response = await fetch(FUNCTIONS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ANON_KEY}`,
      'apikey': ANON_KEY,
    },
    body: JSON.stringify(body),
  });

  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  return { payload, httpStatus: response.status };
}

export class GooglePlacesService {
  static hasApiKey(): boolean {
    return true;
  }

  static async geocodeAddress(address: string): Promise<GoogleGeocodeResult | null> {
    try {
      const { payload, httpStatus } = await callProxy({ action: 'geocode', address });
      if (httpStatus !== 200 || !payload?.data) return null;
      const data = payload.data;
      if (data.status !== 'OK' || !data.results?.length) return null;

      const first = data.results[0];
      return {
        formattedAddress: first.formatted_address,
        lat: first.geometry.location.lat,
        lng: first.geometry.location.lng,
      };
    } catch {
      return null;
    }
  }

  static async nearbySearch(params: NearbySearchParams): Promise<GooglePlaceResult[]> {
    const response = await this.nearbySearchWithMeta(params);
    return response.results;
  }

  /** Repetir la misma búsqueda mientras la app está abierta no gasta otra consulta. */
  static async nearbySearchWithMeta(params: NearbySearchParams): Promise<PlacesSearchResponse> {
    const key = JSON.stringify([params.lat, params.lng, params.type, params.area, params.radius]);
    const known = searches.get(key);
    if (known) return known;
    const search = this.fetchNearby(params);
    searches.set(key, search);
    const response = await search;
    if (response.error) searches.delete(key);
    return response;
  }

  private static async fetchNearby(params: NearbySearchParams): Promise<PlacesSearchResponse> {
    try {
      const { payload, httpStatus } = await callProxy({
        action: 'nearby',
        lat: params.lat,
        lng: params.lng,
        type: params.type,
        area: params.area,
        radius: params.radius ?? 5000,
      });

      if (httpStatus !== 200) {
        return {
          results: [],
          error: `Error en places-proxy (HTTP ${httpStatus}): ${payload?.error ?? 'sin detalle'}`,
        };
      }

      if (payload?.error) {
        return { results: [], error: String(payload.error) };
      }

      const data = payload?.data;
      if (!data?.status) {
        return { results: [], error: 'Respuesta inválida de places-proxy.' };
      }
      if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
        return {
          results: [],
          status: data.status,
          error: data.error_message || `Google Places devolvió ${data.status}.`,
        };
      }

      const results: PlacesResult[] = data.results ?? [];
      return {
        status: data.status,
        results: results
          .filter(
            (item) =>
              item.place_id &&
              item.name &&
              item.geometry?.location?.lat &&
              item.geometry?.location?.lng
          )
          .map((item) => ({
            placeId: item.place_id as string,
            name: item.name as string,
            address: item.vicinity || 'Dirección no disponible',
            rating: item.rating ?? 0,
            userRatingsTotal: item.user_ratings_total ?? 0,
            openNow: item.opening_hours?.open_now,
            photoReference: item.photos?.[0]?.photo_reference,
            location: {
              lat: item.geometry?.location?.lat as number,
              lng: item.geometry?.location?.lng as number,
            },
          })),
      };
    } catch (e: any) {
      return { results: [], error: `Fallo la consulta de locales: ${e?.message ?? e}` };
    }
  }

  /** Dirección de la foto. La pide el servidor para no exponer la clave; '' si no hay o se llegó al tope. */
  static getPhotoUrl(photoReference: string): Promise<string> {
    let url = photoUrls.get(photoReference);
    if (!url) {
      url = callProxy({ action: 'photo', ref: photoReference })
        .then(({ payload }) => (typeof payload?.url === 'string' ? payload.url : ''))
        .catch(() => '');
      photoUrls.set(photoReference, url);
    }
    return url;
  }
}

export default GooglePlacesService;
