import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getAuthUser } from '../auth/session';
import authService from '../services/authService';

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

const HomeScreenWeb: React.FC = () => {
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
    console.log('Navigate to profile');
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
      
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>🔍</Text>
        <Text style={styles.searchPlaceholder}>What service do you need?</Text>
        <TouchableOpacity style={styles.filterButton}>
          <Text style={styles.filterIcon}>⚙️</Text>
        </TouchableOpacity>
      </View>
      
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        style={styles.categoriesContainer}
        contentContainerStyle={styles.categoriesContent}
      >
        {categories.map((category) => (
          <TouchableOpacity
            key={category.id}
            style={[
              styles.categoryChip,
              selectedCategory === category.id && styles.activeCategoryChip
            ]}
            onPress={() => setSelectedCategory(category.id)}
          >
            <Text style={[
              styles.categoryChipText,
              selectedCategory === category.id && styles.activeCategoryChipText
            ]}>
              {category.icon} {category.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  const renderPromotionalBanner = () => (
    <View style={styles.promotionalCard}>
      <View style={styles.promotionalContent}>
        <View style={styles.promotionalText}>
          <View style={styles.popularBadge}>
            <Text style={styles.popularBadgeText}>Popular</Text>
          </View>
          <Text style={styles.promotionalTitle}>Hire a Service Man</Text>
          <Text style={styles.promotionalDescription}>
            Find the best professionals for your needs
          </Text>
          <TouchableOpacity 
            style={styles.bookNowButton}
            onPress={navigateToNearbyWorkers}
          >
            <Text style={styles.bookNowText}>Book Now</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.promotionalImage}>
          <Text style={styles.promotionalImagePlaceholder}>👷‍♂️</Text>
        </View>
      </View>
    </View>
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
          <TouchableOpacity
            key={service.id}
            style={[
              styles.serviceChip,
              service.active && styles.activeServiceChip
            ]}
            onPress={() => console.log('Service selected:', service.id)}
          >
            <Text style={[
              styles.serviceChipText,
              service.active && styles.activeServiceChipText
            ]}>
              {service.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  const renderPopularWorkers = () => (
    <View style={styles.popularWorkersSection}>
      <Text style={styles.sectionTitle}>Popular Service Providers</Text>
      {popularWorkers.map((worker) => (
        <View key={worker.uid} style={styles.workerCard}>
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
        </View>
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

    return (
      <View style={styles.tabBar}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[
              styles.tabItem,
              tab.active && styles.activeTab
            ]}
            onPress={tab.onPress}
          >
            <Text style={[
              styles.tabIcon,
              tab.active && styles.activeTabIcon
            ]}>
              {tab.icon}
            </Text>
            <Text style={[
              styles.tabLabel,
              tab.active && styles.activeTabLabel
            ]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    );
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
      <StatusBar barStyle="light-content" backgroundColor="#FFFFFF" />
      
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
    backgroundColor: '#F8F9FA',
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
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 24,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  logoContainer: {
    flex: 1,
  },
  logo: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FF7A22',
  },
  refreshButton: {
    padding: 8,
  },
  refreshIcon: {
    fontSize: 20,
    color: '#FF7A22',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: 12,
  },
  searchPlaceholder: {
    flex: 1,
    fontSize: 16,
    color: '#6B7280',
  },
  filterButton: {
    padding: 8,
  },
  filterIcon: {
    fontSize: 18,
    color: '#6B7280',
  },
  categoriesContainer: {
    marginTop: 8,
  },
  categoriesContent: {
    paddingRight: 24,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FF7A22',
    backgroundColor: 'transparent',
    marginRight: 8,
  },
  activeCategoryChip: {
    backgroundColor: '#FF7A22',
  },
  categoryChipText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#FF7A22',
  },
  activeCategoryChipText: {
    color: '#FFFFFF',
  },
  promotionalCard: {
    margin: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
  },
  promotionalContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  promotionalText: {
    flex: 1,
  },
  popularBadge: {
    backgroundColor: '#FF7A22',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  popularBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  promotionalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 4,
  },
  promotionalDescription: {
    fontSize: 14,
    color: '#6B7280',
    opacity: 0.8,
    marginBottom: 16,
  },
  bookNowButton: {
    backgroundColor: '#FF7A22',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 24,
    alignSelf: 'flex-start',
  },
  bookNowText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  promotionalImage: {
    marginLeft: 24,
  },
  promotionalImagePlaceholder: {
    fontSize: 60,
  },
  serviceTypesSection: {
    paddingHorizontal: 24,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 16,
  },
  serviceTypesContent: {
    paddingRight: 24,
  },
  serviceChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    marginRight: 8,
  },
  activeServiceChip: {
    backgroundColor: '#FF7A22',
    borderColor: '#FF7A22',
  },
  serviceChipText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1F2937',
  },
  activeServiceChipText: {
    color: '#FFFFFF',
  },
  popularWorkersSection: {
    paddingHorizontal: 24,
    paddingBottom: 100,
  },
  workerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  workerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  workerAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  workerAvatarText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FF7A22',
  },
  workerInfo: {
    flex: 1,
  },
  workerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 2,
  },
  workerAreas: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 4,
  },
  workerMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workerExperience: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  workerRating: {
    fontSize: 14,
    color: '#1F2937',
  },
  workerContactButton: {
    width: 32,
    height: 32,
    borderRadius: 24,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  workerContactIcon: {
    fontSize: 16,
    color: '#FF7A22',
    fontWeight: 'bold',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingBottom: 8,
    paddingTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: '#FFF3E8',
  },
  tabIcon: {
    fontSize: 20,
    marginBottom: 2,
    color: '#6B7280',
  },
  activeTabIcon: {
    color: '#FF7A22',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#6B7280',
  },
  activeTabLabel: {
    color: '#FF7A22',
    fontWeight: '600',
  },
});

export default HomeScreenWeb;
