import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Dimensions,
  Image,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../config/supabase';
import { workerFromRow } from '../models/WorkerModel';
import { Worker } from '../types/user';
import locationService from '../services/locationService';
import CrossPlatformMap, { MapMarker } from '../components/CrossPlatformMap';
import { GoogleDirectionsService, DirectionsResult, LatLng } from '../services/googleDirectionsService';

interface LocationData {
  latitude: number;
  longitude: number;
}

const { width, height } = Dimensions.get('window');

const NearbyWorkersScreen = () => {
  const [workers, setWorkers] = useState<(Worker & { distance: number })[]>([]);
  const [userLocation, setUserLocation] = useState<LocationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [mapRegion, setMapRegion] = useState<any>(null);
  const [directions, setDirections] = useState<DirectionsResult | null>(null);
  const [selectedWorker, setSelectedWorker] = useState<(Worker & { distance: number }) | null>(null);
  const [loadingDirections, setLoadingDirections] = useState(false);
  const router = useRouter();

  useEffect(() => {
    loadNearbyWorkers();
  }, []);

  const loadNearbyWorkers = async () => {
    setLoading(true);
    try {
      // Obtener ubicación actual del usuario
      const location = await locationService.getCurrentLocation();
      if (!location) {
        Alert.alert('Error', 'No se pudo obtener tu ubicación');
        return;
      }

      setUserLocation(location);
      
      // Configurar región del mapa
      setMapRegion({
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
      });

      // Buscar trabajadores cercanos (radio de 10km)
      await fetchNearbyWorkers(location);
    } catch (error) {
      console.error('Error loading nearby workers:', error);
      Alert.alert('Error', 'No se pudieron cargar los trabajadores cercanos');
    } finally {
      setLoading(false);
    }
  };

  const fetchNearbyWorkers = async (userLoc: LocationData) => {
    try {
      const { data: rows, error } = await supabase
        .from('workers')
        .select('*');

      if (error) throw error;

      const nearbyWorkers: (Worker & { distance: number })[] = [];

      for (const row of rows ?? []) {
        const wm = workerFromRow(row, row.id as string);
        if (wm.status !== 'approved' || !wm.isAvailable) continue;
        if (!wm.location) continue;

        const loc = { latitude: wm.location.latitude, longitude: wm.location.longitude };
        const distance = await locationService.getDistanceBetweenPoints(userLoc, loc);

        if (distance <= 10000) {
          nearbyWorkers.push({
            uid: wm.id,
            email: wm.email,
            name: wm.name,
            phone: wm.phone,
            areas: wm.areaIds,
            description: wm.description,
            photoURL: wm.imageUrl,
            rating: wm.rating,
            isAvailable: wm.isAvailable,
            location: loc,
            createdAt: wm.createdAt || new Date(),
            distance: Math.round(distance),
          });
        }
      }

      nearbyWorkers.sort((a, b) => a.distance - b.distance);
      setWorkers(nearbyWorkers);
    } catch (error) {
      console.error('Error fetching workers:', error);
      throw error;
    }
  };

  const handleGetDirections = async (worker: Worker & { distance: number }) => {
    if (!userLocation || !worker.location) return;
    setSelectedWorker(worker);
    setLoadingDirections(true);
    try {
      const result = await GoogleDirectionsService.getDirections(
        { latitude: userLocation.latitude, longitude: userLocation.longitude },
        { latitude: worker.location.latitude, longitude: worker.location.longitude },
      );
      setDirections(result);
    } catch (e) {
      console.error('[Directions] Error:', e);
    } finally {
      setLoadingDirections(false);
    }
  };

  const clearDirections = () => {
    setDirections(null);
    setSelectedWorker(null);
  };

  const renderWorkerCard = ({ item }: { item: Worker & { distance: number } }) => {
    const isSelected = selectedWorker?.uid === item.uid;
    return (
      <TouchableOpacity
        style={[styles.workerCard, isSelected && styles.workerCardSelected]}
        onPress={() => handleGetDirections(item)}
      >
        <View style={styles.workerHeader}>
          {item.photoURL ? (
            <Image source={{ uri: item.photoURL }} style={styles.workerAvatar} />
          ) : (
            <View style={styles.placeholderAvatar}>
              <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <View style={styles.workerInfo}>
            <Text style={styles.workerName}>{item.name}</Text>
            <Text style={styles.workerAreas}>{item.areas.join(', ')}</Text>
            <View style={styles.workerMeta}>
              <Text style={styles.distance}>📍 {(item as any).distance}m</Text>
              <Text style={styles.rating}>⭐ {item.rating.toFixed(1)}</Text>
              <Text style={styles.status}>
                {item.isAvailable ? '🟢 Disponible' : '🔴 Ocupado'}
              </Text>
            </View>
          </View>
        </View>
        {item.description && (
          <Text style={styles.workerDescription} numberOfLines={2}>
            {item.description}
          </Text>
        )}
        {isSelected && directions && (
          <View style={styles.directionsInfo}>
            <Text style={styles.directionsText}>🚗 {directions.distance.text} ⏱ {directions.duration.text}</Text>
          </View>
        )}
        <View style={styles.cardButtons}>
          <TouchableOpacity
            style={styles.directionsButton}
            onPress={() => handleGetDirections(item)}
          >
            <Text style={styles.directionsButtonText}>
              {loadingDirections && isSelected ? 'Cargando...' : '🗺️ Cómo llegar'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.contactButton}
            onPress={() => router.push('/nearby-workers')}
          >
            <Text style={styles.contactButtonText}>Contactar</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const renderMap = () => {
    if (!userLocation || !mapRegion) return null;

    const mapMarkers: MapMarker[] = [
      {
        id: 'user',
        coordinate: userLocation,
        title: 'Tu ubicación',
        description: 'Estás aquí',
        color: '#FFFFFF',
      },
      ...workers
        .filter((w) => w.location)
        .map((w) => ({
          id: w.uid,
          coordinate: w.location as { latitude: number; longitude: number },
          title: w.name,
          description: `${w.areas.join(', ')} - ⭐ ${w.rating}`,
          color: w.isAvailable ? '#4CAF50' : '#F44336',
        })),
    ];

    const showDirectionsEmbed = selectedWorker?.location && userLocation;

    return (
      <View style={styles.mapContainer}>
        <CrossPlatformMap
          region={mapRegion}
          markers={mapMarkers}
          circleCenter={userLocation}
          circleRadius={10000}
          routeCoords={directions?.polylinePoints}
          style={styles.map}
          showsUserLocation
          directionsOrigin={showDirectionsEmbed ? userLocation : undefined}
          directionsDestination={
            showDirectionsEmbed
              ? (selectedWorker!.location as { latitude: number; longitude: number })
              : undefined
          }
        />
        {selectedWorker && (
          <TouchableOpacity style={styles.clearDirectionsBtn} onPress={clearDirections}>
            <Text style={styles.clearDirectionsText}>�o. Cerrar ruta</Text>
          </TouchableOpacity>
        )}
        {directions && (
          <View style={styles.routeInfoOverlay}>
            <Text style={styles.routeInfoText}>
              �Ys- {directions.distance.text} �?� ⏱ {directions.duration.text}
            </Text>
          </View>
        )}
      </View>
    );
  };

  const filterByArea = (area: string) => {
    setSelectedArea(area);
    if (area === 'all') {
      loadNearbyWorkers();
    } else {
      const filtered = workers.filter(worker => 
        worker.areas.includes(area)
      );
      setWorkers(filtered);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FFFFFF" />
        <Text style={styles.loadingText}>Buscando trabajadores cercanos...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Trabajadores Cercanos</Text>
        <Text style={styles.subtitle}>
          {workers.length} trabajadores disponibles cerca de ti
        </Text>
      </View>

      {/* Mapa */}
      {renderMap()}

      {/* Filtros de área */}
      <View style={styles.filterContainer}>
        <TouchableOpacity
          style={[styles.filterButton, selectedArea === 'all' && styles.activeFilter]}
          onPress={() => filterByArea('all')}
        >
          <Text style={styles.filterText}>Todos</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, selectedArea === 'plomería' && styles.activeFilter]}
          onPress={() => filterByArea('plomería')}
        >
          <Text style={styles.filterText}>Plomería</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, selectedArea === 'electricidad' && styles.activeFilter]}
          onPress={() => filterByArea('electricidad')}
        >
          <Text style={styles.filterText}>Electricidad</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, selectedArea === 'construcción' && styles.activeFilter]}
          onPress={() => filterByArea('construcción')}
        >
          <Text style={styles.filterText}>Construcción</Text>
        </TouchableOpacity>
      </View>

      {/* Lista de trabajadores */}
      <FlatList
        data={workers}
        renderItem={renderWorkerCard}
        keyExtractor={(item) => item.uid}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              No hay trabajadores disponibles cerca de ti
            </Text>
            <TouchableOpacity style={styles.refreshButton} onPress={loadNearbyWorkers}>
              <Text style={styles.refreshButtonText}>Actualizar</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666666',
  },
  header: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    paddingTop: 60,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FF7A22',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#FF7A22',
    opacity: 0.8,
  },
  mapContainer: {
    height: 300,
    margin: 16,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  map: {
    flex: 1,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 8,
  },
  filterButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#DDDDDD',
  },
  activeFilter: {
    backgroundColor: '#FF7A22',
    borderColor: '#FF7A22',
  },
  filterText: {
    fontSize: 12,
    color: '#666666',
    fontWeight: '500',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  workerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
  },
  workerHeader: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  workerAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginRight: 12,
  },
  placeholderAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FF7A22',
  },
  workerInfo: {
    flex: 1,
  },
  workerName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 4,
  },
  workerAreas: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 8,
  },
  workerMeta: {
    flexDirection: 'row',
    gap: 12,
  },
  distance: {
    fontSize: 12,
    color: '#666666',
  },
  rating: {
    fontSize: 12,
    color: '#666666',
  },
  status: {
    fontSize: 12,
    color: '#666666',
  },
  workerDescription: {
    fontSize: 14,
    color: '#666666',
    lineHeight: 20,
    marginBottom: 12,
  },
  contactButton: {
    backgroundColor: '#FF7A22',
    borderRadius: 24,
    padding: 12,
    alignItems: 'center',
  },
  contactButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
    marginBottom: 16,
  },
  refreshButton: {
    backgroundColor: '#FF7A22',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
  },
  refreshButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  workerCardSelected: {
    borderColor: '#FF7A22',
    borderWidth: 2,
  },
  directionsInfo: {
    backgroundColor: '#FFF7ED',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    marginBottom: 4,
  },
  directionsText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#EA580C',
    textAlign: 'center',
  },
  cardButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  directionsButton: {
    flex: 1,
    backgroundColor: '#FF7A22',
    borderRadius: 24,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FB923C',
  },
  directionsButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  clearDirectionsBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  clearDirectionsText: {
    color: '#FF7A22',
    fontSize: 13,
    fontWeight: '600',
  },
  routeInfoOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(255,122,34,0.95)',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  routeInfoText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
});

export default NearbyWorkersScreen;
