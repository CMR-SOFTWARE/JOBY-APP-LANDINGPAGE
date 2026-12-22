/**
 * Google Directions API Service
 * Uses EXPO_PUBLIC_GOOGLE_DIRECTIONS_API_KEY from .env
 */

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_DIRECTIONS_API_KEY || '';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface DirectionsStep {
  distance: { text: string; value: number };
  duration: { text: string; value: number };
  instruction: string;
  startLocation: LatLng;
  endLocation: LatLng;
}

export interface DirectionsResult {
  distance: { text: string; value: number };
  duration: { text: string; value: number };
  polylinePoints: LatLng[];
  steps: DirectionsStep[];
  startAddress: string;
  endAddress: string;
}

// Decode Google's encoded polyline string into LatLng array
function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }

  return points;
}

export class GoogleDirectionsService {
  /**
   * Get driving directions between two points
   */
  static async getDirections(
    origin: LatLng,
    destination: LatLng,
    mode: 'driving' | 'walking' | 'bicycling' | 'transit' = 'driving'
  ): Promise<DirectionsResult | null> {
    if (!API_KEY) {
      console.warn('[Directions] No API key configured');
      return null;
    }

    try {
      const url =
        `https://maps.googleapis.com/maps/api/directions/json` +
        `?origin=${origin.latitude},${origin.longitude}` +
        `&destination=${destination.latitude},${destination.longitude}` +
        `&mode=${mode}` +
        `&language=es` +
        `&key=${API_KEY}`;

      console.log('[Directions] Fetching route...');
      const response = await fetch(url);
      const data = await response.json();

      if (data.status !== 'OK' || !data.routes?.length) {
        console.warn('[Directions] API response:', data.status, data.error_message);
        return null;
      }

      const route = data.routes[0];
      const leg = route.legs[0];

      const steps: DirectionsStep[] = leg.steps.map((step: any) => ({
        distance: step.distance,
        duration: step.duration,
        instruction: step.html_instructions?.replace(/<[^>]*>/g, '') || '',
        startLocation: {
          latitude: step.start_location.lat,
          longitude: step.start_location.lng,
        },
        endLocation: {
          latitude: step.end_location.lat,
          longitude: step.end_location.lng,
        },
      }));

      const polylinePoints = decodePolyline(route.overview_polyline.points);

      return {
        distance: leg.distance,
        duration: leg.duration,
        polylinePoints,
        steps,
        startAddress: leg.start_address,
        endAddress: leg.end_address,
      };
    } catch (error) {
      console.error('[Directions] Error:', error);
      return null;
    }
  }

  /**
   * Get a Google Maps static image URL showing the route
   */
  static getStaticMapUrl(
    origin: LatLng,
    destination: LatLng,
    width = 600,
    height = 300
  ): string {
    if (!API_KEY) return '';
    return (
      `https://maps.googleapis.com/maps/api/staticmap` +
      `?size=${width}x${height}` +
      `&markers=color:green|label:A|${origin.latitude},${origin.longitude}` +
      `&markers=color:red|label:B|${destination.latitude},${destination.longitude}` +
      `&path=color:0xFF7A22ff|weight:4|${origin.latitude},${origin.longitude}|${destination.latitude},${destination.longitude}` +
      `&key=${API_KEY}`
    );
  }

  /**
   * Get a Google Maps embed URL for an iframe (web)
   */
  static getEmbedDirectionsUrl(origin: LatLng, destination: LatLng): string {
    if (!API_KEY) return '';
    return (
      `https://www.google.com/maps/embed/v1/directions` +
      `?origin=${origin.latitude},${origin.longitude}` +
      `&destination=${destination.latitude},${destination.longitude}` +
      `&mode=driving` +
      `&key=${API_KEY}`
    );
  }
}

export default GoogleDirectionsService;
