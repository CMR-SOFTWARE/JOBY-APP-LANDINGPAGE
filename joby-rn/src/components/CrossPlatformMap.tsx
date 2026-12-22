/**
 * CrossPlatformMap - renders Google Maps JS API on web, react-native-maps on native.
 *
 * Props:
 *   region        – { latitude, longitude, latitudeDelta, longitudeDelta }
 *   markers       – [{ id, coordinate, title, description, color }]
 *   routeCoords   – LatLng[] polyline to draw (optional)
 *   circleCenter  – LatLng + radius for a search-radius circle (optional)
 *   style         – ViewStyle
 *   showsUserLocation – boolean
 *   directionsOrigin / directionsDestination – for web embed directions
 */
import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';

// ── Types ──────────────────────────────────────────────
export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface MapMarker {
  id: string;
  coordinate: { latitude: number; longitude: number };
  title?: string;
  description?: string;
  color?: string;
}

export interface CrossPlatformMapProps {
  region: MapRegion;
  markers?: MapMarker[];
  routeCoords?: { latitude: number; longitude: number }[];
  circleCenter?: { latitude: number; longitude: number };
  circleRadius?: number;
  style?: any;
  showsUserLocation?: boolean;
  directionsOrigin?: { latitude: number; longitude: number };
  directionsDestination?: { latitude: number; longitude: number };
}

// ── Web implementation ─────────────────────────────────
const WebMap: React.FC<CrossPlatformMapProps> = ({
  region,
  markers = [],
  routeCoords,
  circleCenter,
  circleRadius,
  style,
  directionsOrigin,
  directionsDestination,
}) => {
  if (!API_KEY) {
    return (
      <View style={[styles.fallback, style]}>
        <Text style={styles.fallbackText}>
          Configura EXPO_PUBLIC_GOOGLE_MAPS_API_KEY en .env para ver el mapa
        </Text>
      </View>
    );
  }

  // If we have directions origin+dest, use the Embed Directions API
  if (directionsOrigin && directionsDestination) {
    const src =
      `https://www.google.com/maps/embed/v1/directions` +
      `?origin=${directionsOrigin.latitude},${directionsOrigin.longitude}` +
      `&destination=${directionsDestination.latitude},${directionsDestination.longitude}` +
      `&mode=driving&key=${API_KEY}`;

    return (
      <View style={[styles.container, style]}>
        <iframe
          src={src}
          style={{ width: '100%', height: '100%', border: 0, borderRadius: 12 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </View>
    );
  }

  // Otherwise use the Embed Places/View API to show the map with markers
  const center = `${region.latitude},${region.longitude}`;
  const zoom = Math.round(Math.log2(360 / region.longitudeDelta));

  // Build a static map URL with markers
  let staticUrl =
    `https://maps.googleapis.com/maps/api/staticmap` +
    `?center=${center}&zoom=${zoom}` +
    `&size=640x400&scale=2&maptype=roadmap` +
    `&key=${API_KEY}`;

  // Add user location marker
  staticUrl += `&markers=color:orange|label:T|${center}`;

  // Add worker markers
  markers.forEach((m, i) => {
    const c = m.color === '#4CAF50' || m.color === 'green' ? 'green' : 'red';
    staticUrl += `&markers=color:${c}|label:${(i + 1)}|${m.coordinate.latitude},${m.coordinate.longitude}`;
  });

  // Add route path
  if (routeCoords && routeCoords.length > 1) {
    const pathPoints = routeCoords
      .filter((_, i) => i % Math.max(1, Math.floor(routeCoords.length / 50)) === 0)
      .map((p) => `${p.latitude},${p.longitude}`)
      .join('|');
    staticUrl += `&path=color:0xFF7A22ff|weight:4|${pathPoints}`;
  }

  // Add circle as a path approximation
  if (circleCenter && circleRadius) {
    // Approximate circle with polygon points
    const R = 6371000; // Earth radius in meters
    const points: string[] = [];
    for (let angle = 0; angle <= 360; angle += 30) {
      const rad = (angle * Math.PI) / 180;
      const lat = circleCenter.latitude + (circleRadius / R) * (180 / Math.PI) * Math.cos(rad);
      const lng =
        circleCenter.longitude +
        ((circleRadius / R) * (180 / Math.PI) * Math.sin(rad)) /
          Math.cos((circleCenter.latitude * Math.PI) / 180);
      points.push(`${lat.toFixed(5)},${lng.toFixed(5)}`);
    }
    staticUrl += `&path=color:0xFF7A2280|weight:2|fillcolor:0xFF7A2220|${points.join('|')}`;
  }

  return (
    <View style={[styles.container, style]}>
      <img
        src={staticUrl}
        alt="Map"
        style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12 }}
      />
    </View>
  );
};

// ── Native implementation ──────────────────────────────
let NativeMap: React.FC<CrossPlatformMapProps> | null = null;

if (Platform.OS !== 'web') {
  // Only require react-native-maps on native
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const RNMaps = require('react-native-maps');
    const MapView = RNMaps.default;
    const { Marker, Circle, Polyline, PROVIDER_GOOGLE } = RNMaps;

    const NativeMapComponent: React.FC<CrossPlatformMapProps> = ({
      region,
      markers = [],
      routeCoords,
      circleCenter,
      circleRadius = 10000,
      style,
      showsUserLocation = true,
    }) => (
      <View style={[styles.container, style]}>
        <MapView
          provider={PROVIDER_GOOGLE}
          style={{ flex: 1 }}
          region={region}
          showsUserLocation={showsUserLocation}
          showsMyLocationButton
        >
          {markers.map((m) => (
            <Marker
              key={m.id}
              coordinate={m.coordinate}
              title={m.title}
              description={m.description}
              pinColor={m.color || '#FFFFFF'}
            />
          ))}
          {circleCenter && (
            <Circle
              center={circleCenter}
              radius={circleRadius}
              strokeColor="rgba(255,255,255, 0.5)"
              fillColor="rgba(255,255,255, 0.1)"
            />
          )}
          {routeCoords && routeCoords.length > 1 && (
            <Polyline
              coordinates={routeCoords}
              strokeColor="#FFFFFF"
              strokeWidth={4}
            />
          )}
        </MapView>
      </View>
    );
    NativeMapComponent.displayName = 'NativeMapComponent';
    NativeMap = NativeMapComponent;
  } catch {
    // react-native-maps not installed
    NativeMap = null;
  }
}

// ── Export ──────────────────────────────────────────────
const CrossPlatformMap: React.FC<CrossPlatformMapProps> = (props) => {
  if (Platform.OS === 'web') {
    return <WebMap {...props} />;
  }
  if (NativeMap) {
    return <NativeMap {...props} />;
  }
  return (
    <View style={[styles.fallback, props.style]}>
      <Text style={styles.fallbackText}>Mapa no disponible</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderRadius: 12,
  },
  fallback: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    minHeight: 200,
  },
  fallbackText: {
    color: '#6B7280',
    fontSize: 14,
    textAlign: 'center',
  },
});

export default CrossPlatformMap;
