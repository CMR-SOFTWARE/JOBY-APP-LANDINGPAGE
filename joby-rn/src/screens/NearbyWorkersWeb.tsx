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
} from 'react-native';
import { useRouter } from 'expo-router';
import { Worker } from '../types/user';
import locationServiceWeb from '../services/locationServiceWeb';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import SearchBar from '../components/ui/SearchBar';
import CategoryChip from '../components/ui/CategoryChip';
import TabBar from '../components/ui/TabBar';
import Theme from '../constants/theme';
import { BackButton } from '../components/ui/BackButton';

interface LocationData {
  latitude: number;
  longitude: number;
}

const NearbyWorkersWeb: React.FC = () => {
  const [workers, setWorkers] = useState<(Worker & { distance: number })[]>([]);
  const [userLocation, setUserLocation] = useState<LocationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('repairing');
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
      // En web, simulamos ubicación y cargamos workers de ejemplo
      const mockLocation = await locationServiceWeb.getCurrentLocation();
      setUserLocation(mockLocation);

      // Mock data para web
      const mockWorkers: (Worker & { distance: number; hourlyRate?: number; experience?: number })[] = [
        {
          uid: '1',
          name: 'James Carter',
          email: 'james@example.com',
          phone: '+1234567890',
          areas: ['Plumbing'],
          rating: 4.9,
          isAvailable: true,
          createdAt: new Date(),
          distance: 500,
          hourlyRate: 159,
          experience: 8,
        },
        {
          uid: '2',
          name: 'Liam Johnson',
          email: 'liam@example.com',
          phone: '+1234567891',
          areas: ['Electricity'],
          rating: 4.8,
          isAvailable: true,
          createdAt: new Date(),
          distance: 800,
          hourlyRate: 200,
          experience: 10,
        },
        {
          uid: '3',
          name: 'Noah Wilson',
          email: 'noah@example.com',
          phone: '+1234567892',
          areas: ['Plumbing'],
          rating: 4.7,
          isAvailable: true,
          createdAt: new Date(),
          distance: 1200,
          hourlyRate: 175,
          experience: 6,
        },
        {
          uid: '4',
          name: 'Lucas Bennett',
          email: 'lucas@example.com',
          phone: '+1234567893',
          areas: ['Electricity'],
          rating: 5.0,
          isAvailable: true,
          createdAt: new Date(),
          distance: 1500,
          hourlyRate: 220,
          experience: 12,
        },
      ];

      setWorkers(mockWorkers);
    } catch (error) {
      console.error('Error loading nearby workers:', error);
    } finally {
      setLoading(false);
    }
  };

  const renderWorkerCard = ({ item }: { item: Worker & { distance: number; hourlyRate?: number; experience?: number } }) => (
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
            {(item as any).experience || 8} years of experience
          </Text>
          <View style={styles.workerMeta}>
            <Text style={styles.workerRating}>⭐ {item.rating.toFixed(1)} (4k)</Text>
            <View style={styles.hourlyRateContainer}>
              <Text style={styles.hourlyRate}>${(item as any).hourlyRate || 159}/hrs</Text>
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

  const renderMapPlaceholder = () => (
    <Card style={styles.mapCard}>
      <View style={styles.mapPlaceholder}>
        <Text style={styles.mapPlaceholderIcon}>🗺️</Text>
        <Text style={styles.mapPlaceholderText}>Map View</Text>
        <Text style={styles.mapPlaceholderSubtext}>
          {workers.length} workers found near you
        </Text>
        <Text style={styles.mapPlaceholderSubtext}>
          Your location: {userLocation ? `${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}` : 'Detecting...'}
        </Text>
      </View>
    </Card>
  );

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <BackButton tone="light" fallback="/client/home" />
        
        <SearchBar
          placeholder="Q Search..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          showFilter={false}
        />
        
        <TouchableOpacity>
          <Text style={styles.uploadIcon}>📤</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.categoriesContainer}>
        {categories.map((category) => (
          <CategoryChip
            key={category.id}
            title={category.label}
            active={selectedCategory === category.id}
            onPress={() => setSelectedCategory(category.id)}
          />
        ))}
      </View>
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
        
        {renderMapPlaceholder()}
        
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
    backgroundColor: '#F8F9FA',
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
    backgroundColor: '#FF7A22',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  uploadIcon: {
    fontSize: 20,
    color: '#FFFFFF',
  },
  categoriesContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  mapCard: {
    margin: 24,
    height: 200,
    borderRadius: 24,
    overflow: 'hidden',
  },
  mapPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F3F4',
  },
  mapPlaceholderIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  mapPlaceholderText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  mapPlaceholderSubtext: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  listContainer: {
    paddingHorizontal: 24,
    paddingBottom: 100,
  },
  workerCard: {
    marginBottom: 16,
  },
  workerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  workerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  workerAvatarImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  workerAvatarText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FF7A22',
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
    fontSize: 12,
    color: '#6B7280',
  },
  shareButton: {
    padding: 4,
  },
  shareIcon: {
    fontSize: 16,
    color: '#6B7280',
  },
  workerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 2,
  },
  workerExperience: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 4,
  },
  workerMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workerRating: {
    fontSize: 14,
    color: '#1F2937',
  },
  hourlyRateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hourlyRate: {
    fontSize: 14,
    color: '#1F2937',
    fontWeight: '600',
    marginRight: 8,
  },
  addButton: {
    width: 28,
    height: 28,
    borderRadius: 24,
    backgroundColor: '#FF7A22',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addIcon: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: 'bold',
    lineHeight: 20,
  },
  menuButton: {
    padding: 8,
  },
  menuIcon: {
    fontSize: 20,
    color: '#6B7280',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
  },
});

export default NearbyWorkersWeb;
