// @ts-nocheck
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  StatusBar,
  SafeAreaView,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../config/supabase';
import { workerFromRow } from '../models/WorkerModel';
import { Worker } from '../types/user';
import locationService from '../services/locationService';
import CrossPlatformMap, { MapMarker } from '../components/CrossPlatformMap';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import SearchBar from '../components/ui/SearchBar';
import CategoryChip from '../components/ui/CategoryChip';
import TabBar from '../components/ui/TabBar';
import Theme from '../constants/theme';

interface LocationData {
  latitude: number;
  longitude: number;
}

const NearbyWorkersMinimalist = () => {
  const [workers, setWorkers] = useState<(Worker & { distance: number })[]>([]);
  const [userLocation, setUserLocation] = useState<LocationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('repairing');
  const [mapRegion, setMapRegion] = useState<any>(null);
  const router = useRouter();

  const categories = [
    { id: 'repairing', label: 'Repairing', active: true },
    { id: 'installation', label: 'Installation', active: false },
    { id: 'rewiring', label: 'Rewiring', active: false },
  ];

  useEffect(() => {
    loadNearbyWorkers();
  }, []);

  const loadNearbyWorkers = async () => {
    setLoading(true);
    try {
      const location = await locationService.getCurrentLocation();
      if (!location) {
        console.log('Could not get location');
        return;
      }

      setUserLocation(location);
      
      setMapRegion({
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
      });

      await fetchNearbyWorkers(location);
    } catch (error) {
      console.error('Error loading nearby workers:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchNearbyWorkers = async (userLoc: LocationData) => {
    try {
      const { data: rows, error } = await supabase
        .from('workers')
        .select('*')
        .eq('is_available', true)
        .eq('status', 'approved');

      if (error) throw error;

      const nearbyWorkers: (Worker & { distance: number })[] = [];

      for (const row of rows ?? []) {
        const wm = workerFromRow(row, row.id as string);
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
    }
  };

  const renderWorkerCard = ({ item }: { item: Worker & { distance: number } }) => (
    <Card style={styles.workerCard}>
      <View style={styles.workerContent}>
        <View style={styles.workerAvatar}>
          {item.photoURL ? (
            <Image source={{ uri: item.photoURL }} style={styles.workerAvatarImage} />
          ) : (
            <Text style={styles.workerAvatarText}>
              {item.name.charAt(0).toUpperCase()}
            </Text>
          )}
        </View>
        
        <View style={styles.workerInfo}>
          <View style={styles.workerHeader}>
            <Text style={styles.workerType}>Professional Repair Man</Text>
            <TouchableOpacity style={styles.shareButton}>
              <Text style={styles.shareIcon}>🔗</Text>
            </TouchableOpacity>
          </View>
          
          <Text style={styles.workerName}>{item.name}</Text>
          <Text style={styles.workerExperience}>
            {item.experience || 8} years of experience
          </Text>
          <View style={styles.workerMeta}>
            <Text style={styles.workerRating}>⭐ {item.rating.toFixed(1)} (4k)</Text>
            <View style={styles.hourlyRateContainer}>
              <Text style={styles.hourlyRate}>${item.hourlyRate || 159}/hrs</Text>
              <TouchableOpacity style={styles.addButton}>
                <Text style={styles.addIcon}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        
        <TouchableOpacity style={styles.menuButton}>
          <Text style={styles.menuIcon}>⋯</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );

  const renderMap = () => {
    if (!userLocation || !mapRegion) return null;

    const mapMarkers: MapMarker[] = [
      {
        id: 'user',
        coordinate: userLocation,
        title: 'Your Location',
        description: 'You are here',
        color: Theme.colors.primary,
      },
      ...workers
        .filter((w) => w.location)
        .map((w) => ({
          id: w.uid,
          coordinate: w.location as { latitude: number; longitude: number },
          title: w.name,
          description: `${w.areas.join(', ')} - ⭐ ${w.rating}`,
          color: w.isAvailable ? Theme.colors.success : Theme.colors.error,
        })),
    ];

    return (
      <Card style={styles.mapCard}>
        <CrossPlatformMap
          region={mapRegion}
          markers={mapMarkers}
          circleCenter={userLocation}
          circleRadius={10000}
          style={styles.map}
          showsUserLocation
        />
      </Card>
    );
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backIcon}>⬅</Text>
        </TouchableOpacity>
        
        <SearchBar
          placeholder="Q Search..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          showFilter={false}
          style={styles.headerSearch}
        />
        
        <TouchableOpacity>
          <Text style={styles.uploadIcon}>📤</Text>
        </TouchableOpacity>
      </View>
      
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoriesContent}
      >
        {categories.map((category) => (
          <CategoryChip
            key={category.id}
            title={category.label}
            active={selectedCategory === category.id}
            onPress={() => setSelectedCategory(category.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  const renderTabBar = () => {
    const tabs = [
      { id: 'home', label: 'Home', icon: '🏠', active: true, onPress: () => router.replace('/client/home') },
      { id: 'services', label: 'Services', icon: '🔧', active: false, onPress: () => {} },
      { id: 'booking', label: 'Booking', icon: '📅', active: false, onPress: () => {} },
      { id: 'chat', label: 'Chat', icon: '💬', active: false, onPress: () => {} },
      { id: 'profile', label: 'Profile', icon: '👤', active: false, onPress: () => {} },
    ];

    return <TabBar tabs={tabs} />;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading workers...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Theme.colors.background} />
      
      <View style={styles.content}>
        {renderHeader()}
        
        {renderMap()}
        
        <FlatList
          data={workers}
          renderItem={renderWorkerCard}
          keyExtractor={(item) => item.uid}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No workers found nearby</Text>
            </View>
          }
        />
      </View>
      
      {renderTabBar()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.backgroundSecondary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  header: {
    backgroundColor: Theme.colors.background,
    paddingHorizontal: Theme.spacing.lg,
    paddingTop: Theme.spacing.lg,
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  backIcon: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Theme.colors.text,
    marginRight: Theme.spacing.md,
  },
  headerSearch: {
    flex: 1,
    marginHorizontal: Theme.spacing.md,
  },
  uploadIcon: {
    fontSize: 20,
    color: Theme.colors.text,
  },
  categoriesContent: {
    paddingRight: Theme.spacing.lg,
  },
  mapCard: {
    margin: Theme.spacing.lg,
    height: 200,
    borderRadius: Theme.borderRadius.lg,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  listContainer: {
    paddingHorizontal: Theme.spacing.lg,
    paddingBottom: Theme.spacing.xxxl,
  },
  workerCard: {
    marginBottom: Theme.spacing.md,
  },
  workerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  workerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Theme.spacing.md,
  },
  workerAvatarImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  workerAvatarText: {
    fontSize: Theme.typography.fontSize.lg,
    fontWeight: Theme.typography.fontWeight.bold,
    color: Theme.colors.textLight,
  },
  workerInfo: {
    flex: 1,
  },
  workerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  workerType: {
    fontSize: Theme.typography.fontSize.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.fontWeight.medium,
  },
  shareButton: {
    padding: Theme.spacing.xs,
  },
  shareIcon: {
    fontSize: 16,
    color: Theme.colors.textSecondary,
  },
  workerName: {
    fontSize: Theme.typography.fontSize.base,
    fontWeight: Theme.typography.fontWeight.semibold,
    color: Theme.colors.text,
    marginBottom: 2,
  },
  workerExperience: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.xs,
  },
  workerMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workerRating: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.text,
  },
  hourlyRateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hourlyRate: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.fontWeight.semibold,
    marginRight: Theme.spacing.sm,
  },
  addButton: {
    width: 24,
    height: 24,
    borderRadius: 24,
    backgroundColor: Theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addIcon: {
    fontSize: Theme.typography.fontSize.base,
    color: Theme.colors.textLight,
    fontWeight: Theme.typography.fontWeight.bold,
    lineHeight: 20,
  },
  menuButton: {
    padding: Theme.spacing.sm,
  },
  menuIcon: {
    fontSize: 20,
    color: Theme.colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: Theme.spacing.xxxl,
  },
  emptyText: {
    fontSize: Theme.typography.fontSize.base,
    color: Theme.colors.textSecondary,
  },
});

export default NearbyWorkersMinimalist;
