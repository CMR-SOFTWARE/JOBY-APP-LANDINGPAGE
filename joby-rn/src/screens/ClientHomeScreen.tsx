import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Image,
  ActivityIndicator,
  TextInput,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getAuthUser } from '../auth/session';
import { locationStore } from './client/ClientLoginScreen';
import { AreaModel } from '../models/AreaModel';
import { AdvertisementModel } from '../models/AdvertisementModel';
import { AreaService } from '../services/areaService';
import { AdvertisementService } from '../services/advertisementService';
import AuthServiceClient from '../services/authServiceClient';
import { COLORS } from '../utils/constants';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const AD_WIDTH = SCREEN_WIDTH - 32;

const ClientHomeScreen: React.FC = () => {
  const router = useRouter();
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [ads, setAds] = useState<AdvertisementModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [activeAdIndex, setActiveAdIndex] = useState(0);

  useEffect(() => {
    setIsLoggedIn(!!getAuthUser());

    const unsubAreas = AreaService.getAreas((loadedAreas) => {
      setAreas(loadedAreas);
      setIsLoading(false);
    });

    const unsubAds = AdvertisementService.getAdvertisements((loadedAds) => {
      setAds(loadedAds);
    });

    return () => {
      unsubAreas();
      unsubAds();
    };
  }, []);

  const handleAreaPress = (area: AreaModel) => {
    router.push({
      pathname: '/client/workers-by-area' as any,
      params: { areaId: area.id, areaName: area.name },
    });
  };

  const handleSearchWorkers = () => {
    const loc = locationStore.get();
    if (loc) {
      router.push({
        pathname: '/(user)/nearby-workers' as any,
        params: { lat: loc.lat, lng: loc.lng },
      });
    } else {
      router.push('/(user)/nearby-workers');
    }
  };

  const handleLogin = () => {
    router.push('/(auth)/login');
  };

  const handleSignUp = () => {
    router.push('/(auth)/signup');
  };

  const handleLogout = async () => {
    await AuthServiceClient.signOut();
    setIsLoggedIn(false);
    router.replace('/');
  };

  const handleViewAllAreas = () => {
    router.push('/(user)/list-area');
  };

  const onAdScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = e.nativeEvent.contentOffset.x;
    const idx = Math.round(offset / (AD_WIDTH + 16));
    setActiveAdIndex(Math.max(0, Math.min(idx, ads.length - 1)));
  }, [ads.length]);

  const filteredAreas = searchText
    ? areas.filter((a) => a.name.toLowerCase().includes(searchText.toLowerCase()))
    : areas;

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Cargando...</Text>
      </View>
    );
  }

  // Build 3-column rows from areas
  const areaRows: AreaModel[][] = [];
  const displayAreas = filteredAreas.slice(0, 9);
  for (let i = 0; i < displayAreas.length; i += 3) {
    areaRows.push(displayAreas.slice(i, i + 3));
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Joby</Text>
          <Text style={styles.headerSubtitle}>
            {isLoggedIn
              ? `Hola, ${getAuthUser()?.email?.split('@')[0]}`
              : locationStore.get()?.city
              ? `📍 ${locationStore.get()?.city}`
              : 'Encuentra profesionales cerca tuyo'}
          </Text>
        </View>
        {isLoggedIn ? (
          <TouchableOpacity onPress={handleLogout} style={styles.headerButton}>
            <Text style={styles.headerButtonText}>Salir</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={handleLogin} style={styles.headerButton}>
            <Text style={styles.headerButtonText}>Ingresar</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Search Bar */}
        <View style={styles.searchSection}>
          <View style={styles.searchBar}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Buscar un rubro..."
              placeholderTextColor="#9CA3AF"
            />
          </View>
          <TouchableOpacity style={styles.nearbyButton} onPress={handleSearchWorkers}>
            <Text style={styles.nearbyButtonText}>📍 Cercanos</Text>
          </TouchableOpacity>
        </View>

        {/* Ads Carousel with dots */}
        {ads.length > 0 && (
          <View style={styles.adsSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={AD_WIDTH + 16}
              decelerationRate="fast"
              onScroll={onAdScroll}
              scrollEventThrottle={16}
              contentContainerStyle={styles.adsContainer}
              pagingEnabled={false}
            >
              {ads.map((item) => (
                <TouchableOpacity key={item.id} style={styles.adBanner} activeOpacity={0.85}>
                  {item.imageUrl ? (
                    <Image
                      source={{ uri: item.imageUrl }}
                      style={styles.adImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.adPlaceholder}>
                      <Text style={styles.adPlaceholderIcon}>📷</Text>
                      <Text style={styles.adPlaceholderText}>{item.name}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            {/* Dots */}
            {ads.length > 1 && (
              <View style={styles.dotsContainer}>
                {ads.map((_, idx) => (
                  <View key={idx} style={[styles.dot, idx === activeAdIndex && styles.dotActive]} />
                ))}
              </View>
            )}
          </View>
        )}

        {/* Categories Title */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>¿Qué servicio necesitas?</Text>
          <TouchableOpacity onPress={handleViewAllAreas}>
            <Text style={styles.viewAllText}>Ver todos ▶</Text>
          </TouchableOpacity>
        </View>

        {/* 3-column grid */}
        <View style={styles.areasGrid}>
          {areaRows.map((row, rIdx) => (
            <View key={rIdx} style={styles.areaRow}>
              {row.map((area) => (
                <TouchableOpacity
                  key={area.id}
                  style={styles.areaCard}
                  onPress={() => handleAreaPress(area)}
                  activeOpacity={0.7}
                >
                  {area.imageUrl ? (
                    <Image source={{ uri: area.imageUrl }} style={styles.areaCardImage} />
                  ) : (
                    <View style={styles.areaCardImagePlaceholder}>
                      <Text style={styles.areaCardIcon}>{area.icon || '🔧'}</Text>
                    </View>
                  )}
                  <Text style={styles.areaCardName} numberOfLines={2}>{area.name}</Text>
                </TouchableOpacity>
              ))}
              {/* Fill empty slots */}
              {row.length < 3 && Array.from({ length: 3 - row.length }).map((_, i) => (
                <View key={`empty-${i}`} style={styles.areaCardEmpty} />
              ))}
            </View>
          ))}
        </View>

        {/* Auth section when not logged in */}
        {!isLoggedIn && (
          <View style={styles.authSection}>
            <Text style={styles.authTitle}>Inicia sesión o registrate</Text>
            <Text style={styles.authSubtitle}>Para contactar trabajadores y guardar favoritos</Text>
            <View style={styles.authRow}>
              <TouchableOpacity style={styles.loginBtn} onPress={handleLogin}>
                <Text style={styles.loginBtnText}>Iniciar Sesión</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.registerBtn} onPress={handleSignUp}>
                <Text style={styles.registerBtnText}>Registrarse</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Worker CTA */}
        {!isLoggedIn && (
          <View style={styles.ctaSection}>
            <Text style={styles.ctaTitle}>¿Sos trabajador?</Text>
            <Text style={styles.ctaText}>Registrate y empezá a recibir clientes</Text>
            <TouchableOpacity style={styles.ctaButton} onPress={() => router.push('/worker-signup')}>
              <Text style={styles.ctaButtonText}>Registrarse como trabajador</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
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
    backgroundColor: '#F8F9FA',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6B7280',
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
  },
  headerButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 24,
  },
  headerButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  content: {
    flex: 1,
  },
  searchSection: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1F2937',
  },
  nearbyButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  nearbyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  // Ads
  adsSection: {
    marginBottom: 16,
  },
  adsContainer: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  adBanner: {
    width: AD_WIDTH,
    height: 160,
    borderRadius: 16,
    marginRight: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  adImage: {
    width: '100%',
    height: '100%',
  },
  adPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
  },
  adPlaceholderIcon: { fontSize: 32, marginBottom: 8 },
  adPlaceholderText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.primary,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D1D5DB',
  },
  dotActive: {
    backgroundColor: COLORS.primary,
    width: 20,
  },
  // Section
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  viewAllText: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '600',
  },
  // 3-column grid
  areasGrid: {
    paddingHorizontal: 16,
  },
  areaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  areaCard: {
    width: '31%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  areaCardEmpty: {
    width: '31%',
  },
  areaCardImage: {
    width: 48,
    height: 48,
    borderRadius: 10,
    marginBottom: 8,
  },
  areaCardImagePlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  areaCardIcon: {
    fontSize: 24,
  },
  areaCardName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    textAlign: 'center',
  },
  // Auth section
  authSection: {
    marginHorizontal: 16, marginTop: 8, marginBottom: 8,
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 3,
  },
  authTitle: { fontSize: 17, fontWeight: 'bold', color: '#1F2937', marginBottom: 4 },
  authSubtitle: { fontSize: 13, color: '#6B7280', marginBottom: 16 },
  authRow: { flexDirection: 'row', gap: 12 },
  loginBtn: {
    flex: 1, backgroundColor: COLORS.primary, paddingVertical: 13,
    borderRadius: 24, alignItems: 'center',
  },
  loginBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  registerBtn: {
    flex: 1, backgroundColor: '#FFFFFF', paddingVertical: 13,
    borderRadius: 24, alignItems: 'center',
    borderWidth: 1.5, borderColor: COLORS.primary,
  },
  registerBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 15 },

  ctaSection: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  ctaTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 8,
  },
  ctaText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 16,
  },
  ctaButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 15,
  },
});

export default ClientHomeScreen;
