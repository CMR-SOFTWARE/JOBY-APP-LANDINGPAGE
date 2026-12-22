// @ts-nocheck
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  SafeAreaView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getAuthUser } from '../auth/session';
import locationServiceWeb from '../services/locationServiceWeb';
import storageServiceWeb from '../services/storageServiceWeb';
import authService from '../services/authService';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import SearchBar from '../components/ui/SearchBar';
import CategoryChip from '../components/ui/CategoryChip';
import TabBar from '../components/ui/TabBar';
import Theme from '../constants/theme';

interface User {
  uid: string;
  email: string;
  role: 'user' | 'worker' | 'admin';
  displayName?: string;
}

interface Worker {
  uid: string;
  name: string;
  areas: string[];
  rating: number;
  experience: number;
  photoURL?: string;
  hourlyRate?: number;
}

const HomeScreenMinimalist = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [popularWorkers, setPopularWorkers] = useState<Worker[]>([]);
  const router = useRouter();

  const categories = [
    { id: 'all', label: 'All', icon: '🏠' },
    { id: 'booked', label: 'Booked', icon: '📅' },
    { id: 'plumbing', label: 'Plumbing', icon: '🔧' },
    { id: 'electricity', label: 'Electricity', icon: '⚡' },
  ];

  const serviceTypes = [
    { id: 'repairing', label: 'Repairing', active: true },
    { id: 'installation', label: 'Installation', active: false },
    { id: 'rewiring', label: 'Rewiring', active: false },
  ];

  useEffect(() => {
    loadUserData();
    loadPopularWorkers();
  }, []);

  const loadUserData = async () => {
    try {
      const cu = getAuthUser();
      if (cu) {
        const userData = await authService.getUserData(cu.id);
        setUser(userData);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadPopularWorkers = async () => {
    // Mock data - replace with actual API call
    const mockWorkers: Worker[] = [
      {
        uid: '1',
        name: 'James Carter',
        areas: ['Plumbing'],
        rating: 4.9,
        experience: 8,
        hourlyRate: 159,
      },
      {
        uid: '2',
        name: 'Ethan Brooke',
        areas: ['Electricity'],
        rating: 4.8,
        experience: 10,
        hourlyRate: 200,
      },
    ];
    setPopularWorkers(mockWorkers);
  };

  const handleLogout = async () => {
    try {
      await authService.signOut();
      router.replace('/(auth)/login');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const navigateToNearbyWorkers = () => {
    router.push('/(user)/nearby-workers');
  };

  const navigateToProfile = () => {
    router.push('/(user)/profile');
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>Joby</Text>
        </View>
        <TouchableOpacity style={styles.refreshButton}>
          <Text style={styles.refreshIcon}>🔄</Text>
        </TouchableOpacity>
      </View>
      
      <SearchBar
        placeholder="What service do you need?"
        value={searchQuery}
        onChangeText={setSearchQuery}
        onFilterPress={() => console.log('Filter pressed')}
      />
      
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        style={styles.categoriesContainer}
        contentContainerStyle={styles.categoriesContent}
      >
        {categories.map((category) => (
          <CategoryChip
            key={category.id}
            title={`${category.icon} ${category.label}`}
            active={selectedCategory === category.id}
            onPress={() => setSelectedCategory(category.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  const renderPromotionalBanner = () => (
    <Card style={styles.promotionalCard}>
      <View style={styles.promotionalContent}>
        <View style={styles.promotionalText}>
          <View style={styles.popularBadge}>
            <Text style={styles.popularBadgeText}>Popular</Text>
          </View>
          <Text style={styles.promotionalTitle}>Hire a Service Man</Text>
          <Text style={styles.promotionalDescription}>
            Find the best professionals for your needs
          </Text>
          <Button
            title="Book Now"
            onPress={navigateToNearbyWorkers}
            size="sm"
          />
        </View>
        <View style={styles.promotionalImage}>
          <Text style={styles.promotionalImagePlaceholder}>👷‍♂️</Text>
        </View>
      </View>
    </Card>
  );

  const renderServiceTypes = () => (
    <View style={styles.serviceTypesSection}>
      <Text style={styles.sectionTitle}>Our Services</Text>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.serviceTypesContent}
      >
        {serviceTypes.map((service) => (
          <CategoryChip
            key={service.id}
            title={service.label}
            active={service.active}
            onPress={() => console.log('Service selected:', service.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  const renderPopularWorkers = () => (
    <View style={styles.popularWorkersSection}>
      <Text style={styles.sectionTitle}>Popular Service Providers</Text>
      {popularWorkers.map((worker) => (
        <Card key={worker.uid} style={styles.workerCard}>
          <View style={styles.workerContent}>
            <View style={styles.workerAvatar}>
              <Text style={styles.workerAvatarText}>
                {worker.name.charAt(0)}
              </Text>
            </View>
            <View style={styles.workerInfo}>
              <Text style={styles.workerName}>{worker.name}</Text>
              <Text style={styles.workerAreas}>{worker.areas.join(', ')}</Text>
              <View style={styles.workerMeta}>
                <Text style={styles.workerExperience}>
                  {worker.experience} years of experience
                </Text>
                <Text style={styles.workerRating}>
                  ⭐ {worker.rating} (200+)
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.workerContactButton}>
              <Text style={styles.workerContactIcon}>+</Text>
            </TouchableOpacity>
          </View>
        </Card>
      ))}
    </View>
  );

  const renderTabBar = () => {
    const tabs = [
      { id: 'home', label: 'Home', icon: '🏠', active: true, onPress: () => {} },
      { id: 'services', label: 'Services', icon: '🔧', active: false, onPress: () => {} },
      { id: 'booking', label: 'Booking', icon: '📅', active: false, onPress: () => {} },
      { id: 'chat', label: 'Chat', icon: '💬', active: false, onPress: () => {} },
      { id: 'profile', label: 'Profile', icon: '👤', active: false, onPress: navigateToProfile },
    ];

    return <TabBar tabs={tabs} />;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={Theme.colors.primary} />
      
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {renderHeader()}
        {renderPromotionalBanner()}
        {renderServiceTypes()}
        {renderPopularWorkers()}
      </ScrollView>
      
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
  scrollView: {
    flex: 1,
  },
  header: {
    backgroundColor: Theme.colors.primary,
    paddingHorizontal: Theme.spacing.lg,
    paddingTop: Theme.spacing.xl,
    paddingBottom: Theme.spacing.lg,
    borderBottomLeftRadius: Theme.borderRadius.xl,
    borderBottomRightRadius: Theme.borderRadius.xl,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.lg,
  },
  logoContainer: {
    flex: 1,
  },
  logo: {
    fontSize: Theme.typography.fontSize.xxxl,
    fontWeight: Theme.typography.fontWeight.bold,
    color: Theme.colors.textLight,
  },
  refreshButton: {
    padding: Theme.spacing.sm,
  },
  refreshIcon: {
    fontSize: 20,
    color: Theme.colors.textLight,
  },
  categoriesContainer: {
    marginTop: Theme.spacing.md,
  },
  categoriesContent: {
    paddingRight: Theme.spacing.lg,
  },
  promotionalCard: {
    margin: Theme.spacing.lg,
    backgroundColor: Theme.colors.primary,
  },
  promotionalContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  promotionalText: {
    flex: 1,
  },
  popularBadge: {
    backgroundColor: Theme.colors.background,
    alignSelf: 'flex-start',
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: Theme.spacing.xs,
    borderRadius: Theme.borderRadius.sm,
    marginBottom: Theme.spacing.sm,
  },
  popularBadgeText: {
    fontSize: Theme.typography.fontSize.xs,
    fontWeight: Theme.typography.fontWeight.semibold,
    color: Theme.colors.primary,
  },
  promotionalTitle: {
    fontSize: Theme.typography.fontSize.xl,
    fontWeight: Theme.typography.fontWeight.bold,
    color: Theme.colors.textLight,
    marginBottom: Theme.spacing.xs,
  },
  promotionalDescription: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.textLight,
    opacity: 0.8,
    marginBottom: Theme.spacing.md,
  },
  promotionalImage: {
    marginLeft: Theme.spacing.lg,
  },
  promotionalImagePlaceholder: {
    fontSize: 60,
  },
  serviceTypesSection: {
    paddingHorizontal: Theme.spacing.lg,
    marginBottom: Theme.spacing.lg,
  },
  sectionTitle: {
    fontSize: Theme.typography.fontSize.lg,
    fontWeight: Theme.typography.fontWeight.semibold,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.md,
  },
  serviceTypesContent: {
    paddingRight: Theme.spacing.lg,
  },
  popularWorkersSection: {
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
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Theme.spacing.md,
  },
  workerAvatarText: {
    fontSize: Theme.typography.fontSize.xl,
    fontWeight: Theme.typography.fontWeight.bold,
    color: Theme.colors.textLight,
  },
  workerInfo: {
    flex: 1,
  },
  workerName: {
    fontSize: Theme.typography.fontSize.base,
    fontWeight: Theme.typography.fontWeight.semibold,
    color: Theme.colors.text,
    marginBottom: 2,
  },
  workerAreas: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.xs,
  },
  workerMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workerExperience: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.textTertiary,
  },
  workerRating: {
    fontSize: Theme.typography.fontSize.sm,
    color: Theme.colors.text,
  },
  workerContactButton: {
    width: 32,
    height: 32,
    borderRadius: 24,
    backgroundColor: Theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  workerContactIcon: {
    fontSize: Theme.typography.fontSize.lg,
    color: Theme.colors.textLight,
    fontWeight: Theme.typography.fontWeight.bold,
  },
});

export default HomeScreenMinimalist;
