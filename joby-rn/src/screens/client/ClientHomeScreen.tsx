import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  TextInput,
  Modal,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { PREMIUM_ENABLED } from '../../constants/features';
import { requestForegroundLocationPermissionAfterInAppDisclosure } from '../../utils/requestForegroundLocationPermission';
import AvisoUbicacion from '../../components/AvisoUbicacion';
import { getAuthUser, refreshAuthUser } from '../../auth/session';
import AdsCarousel from '../../components/AdsCarousel';
import { PressableScale } from '../../components/ui/PressableScale';
import { Skeleton } from '../../components/ui/Skeleton';
import { Entrance } from '../../components/ui/Entrance';
import { Icon } from '../../components/ui/Icon';
import { AreaTile } from '../../components/ui/AreaTile';
import { locationStore } from '../../stores/locationStore';
import { AreaModel } from '../../models/AreaModel';
import { AdvertisementModel } from '../../models/AdvertisementModel';
import { AreaService } from '../../services/areaService';
import { AdvertisementService } from '../../services/advertisementService';
import LocationServiceFlutter from '../../services/locationServiceFlutter';
import AuthServiceClient from '../../services/authServiceClient';
import { COLORS } from '../../utils/constants';
import { AGE_GATE_ROUTE, isAdultConfirmed } from '../../auth/clientProfile';
import { BackButton } from '../../components/ui/BackButton';
import { HelpButton } from '../../components/ui/HelpButton';

const ClientHomeScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const contentScrollRef = useRef<ScrollView>(null);
  const searchInputRef = useRef<TextInput>(null);
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [ads, setAds] = useState<AdvertisementModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showAdActionModal, setShowAdActionModal] = useState(false);
  const [selectedAd, setSelectedAd] = useState<AdvertisementModel | null>(null);
  const [manualCity, setManualCity] = useState('');
  const [manualProvince, setManualProvince] = useState('');
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [activeBottomTab, setActiveBottomTab] = useState<'inicio' | 'buscar' | 'premium'>('inicio');
  const [showAvisoUbicacion, setShowAvisoUbicacion] = useState(false);
  const pendingLocationRef = useRef(false);

  useEffect(() => {
    void refreshAuthUser()
      .then((user) => {
        setIsLoggedIn(!!user);
        if (user && !isAdultConfirmed(user)) router.replace(AGE_GATE_ROUTE);
      })
      .catch(() => {});

    const unsubAreas = AreaService.getAreas((loadedAreas, error) => {
      setAreas(loadedAreas);
      setLoadFailed(Boolean(error));
      setIsLoading(false);
    });

    const unsubAds = AdvertisementService.getAdvertisements((loadedAds) => {
      setAds(loadedAds);
    });

    return () => {
      unsubAreas();
      unsubAds();
    };
  }, [reloadKey, router]);

  const handleAreaPress = (area: AreaModel) => {
    const selectedLocation = locationStore.get();
    router.push({
      pathname: '/client/workers-by-area' as any,
      params: {
        areaId: area.id,
        areaName: area.name,
        city: selectedLocation?.city || '',
        province: selectedLocation?.province || '',
      },
    });
  };

  const handleLogin = () => {
    router.push('/(auth)/client-login');
  };

  const handleLogout = async () => {
    await AuthServiceClient.signOut();
    setIsLoggedIn(false);
    router.replace('/');
  };

  const handleViewAllAreas = () => {
    router.push('/(user)/list-area');
  };

  const normalizeAdLink = (ad: AdvertisementModel): string | null => {
    if (ad.link && ad.link.trim().length > 0) {
      const raw = ad.link.trim();
      if (/^https?:\/\//i.test(raw) || /^whatsapp:/i.test(raw) || /^mailto:/i.test(raw) || /^tel:/i.test(raw)) {
        return raw;
      }
      return `https://${raw}`;
    }

    return null;
  };

  const buildWhatsAppUrl = (ad: AdvertisementModel, normalizedLink: string | null): string | null => {
    if (ad.phoneNumber && ad.phoneNumber.trim().length > 0) {
      const digits = ad.phoneNumber.replace(/\D/g, '');
      if (!digits) return null;
      return Platform.OS === 'web' ? `https://wa.me/${digits}` : `whatsapp://send?phone=${digits}`;
    }

    if (normalizedLink && /(wa\.me|whatsapp)/i.test(normalizedLink)) {
      return normalizedLink;
    }

    return null;
  };

  const openAdDestination = async (url: string | null, unavailableMessage: string) => {
    if (!url) {
      Alert.alert('Anuncio', unavailableMessage);
      return;
    }

    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') {
          window.open(url, '_blank', 'noopener,noreferrer');
          return;
        }
      } catch {
        Alert.alert('Enlace', 'No se pudo abrir el enlace del anuncio.');
        return;
      }
    }

    const canOpen = await Linking.canOpenURL(url).catch(() => false);
    if (!canOpen) {
      Alert.alert('Enlace', 'No se pudo abrir el enlace del anuncio.');
      return;
    }

    await Linking.openURL(url).catch(() => {
      Alert.alert('Enlace', 'No se pudo abrir el enlace del anuncio.');
    });
  };

  const handleAdPress = useCallback((ad: AdvertisementModel) => {
    setSelectedAd(ad);
    setShowAdActionModal(true);
  }, []);

  const handleOpenAdOption = async (option: 'whatsapp' | 'redes' | 'otro') => {
    if (!selectedAd) {
      setShowAdActionModal(false);
      return;
    }

    const normalizedLink = normalizeAdLink(selectedAd);
    const whatsappUrl = buildWhatsAppUrl(selectedAd, normalizedLink);
    const redesUrl = normalizedLink && !/(wa\.me|whatsapp|mailto:|tel:)/i.test(normalizedLink)
      ? normalizedLink
      : null;
    const otherUrl = normalizedLink;

    if (option === 'whatsapp') {
      await openAdDestination(whatsappUrl, 'Este anuncio no tiene WhatsApp configurado.');
    } else if (option === 'redes') {
      await openAdDestination(redesUrl, 'Este anuncio no tiene redes configuradas.');
    } else {
      await openAdDestination(otherUrl, 'Este anuncio no tiene otro enlace configurado.');
    }

    setShowAdActionModal(false);
  };

  const handleBottomInicio = () => {
    setActiveBottomTab('inicio');
    contentScrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleBottomBuscar = () => {
    setActiveBottomTab('buscar');
    contentScrollRef.current?.scrollTo({ y: 0, animated: true });
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 120);
  };

  const handleBottomPremium = () => {
    setActiveBottomTab('premium');
    router.push('/(user)/premium' as any);
  };

  const getLocationLabel = () => {
    const loc = locationStore.get();
    if (!loc) return 'Sin ubicación cargada';
    if (loc.city && loc.province) return `${loc.city}, ${loc.province}`;
    if (loc.city) return loc.city;
    if (loc.province) return loc.province;
    return 'Localidad no detectada';
  };

  const openLocationModal = () => {
    const loc = locationStore.get();
    setManualCity(loc?.city || '');
    setManualProvince(loc?.province || '');
    setShowLocationModal(true);
  };

  const handleUseCurrentLocation = async () => {
    setIsUpdatingLocation(true);

    if (Platform.OS === 'web') {
      if (!navigator.geolocation) {
        Alert.alert('Ubicación', 'Tu navegador no soporta geolocalización');
        setIsUpdatingLocation(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;

          let city: string | undefined;
          let province: string | undefined;

          try {
            const geo = await LocationServiceFlutter.getLocationFromCoordinates(lat, lng);
            city = geo?.city || undefined;
            province = geo?.province || undefined;
          } catch {
            // noop
          }

          locationStore.set({
            lat,
            lng,
            city,
            province,
          });
          setManualCity(city || '');
          setManualProvince(province || '');
          setShowLocationModal(false);
          setIsUpdatingLocation(false);
          Alert.alert('Ubicación actualizada', 'Se guardó tu ubicación actual');
        },
        () => {
          setIsUpdatingLocation(false);
          Alert.alert('Ubicación', 'No se pudo obtener tu ubicación actual');
        },
        { timeout: 12000 }
      );
      return;
    }

    // Verificar si ya tiene permiso; si no, mostrar aviso destacado primero.
    const { status: existing } = await Location.getForegroundPermissionsAsync();
    if (existing !== 'granted') {
      pendingLocationRef.current = true;
      setIsUpdatingLocation(false);
      setShowAvisoUbicacion(true);
      return;
    }

    await _fetchAndSaveCurrentLocation();
  };

  const _fetchAndSaveCurrentLocation = async () => {
    setIsUpdatingLocation(true);
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const [geo] = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
      locationStore.set({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        city: geo?.city || undefined,
        province: geo?.region || undefined,
      });
      setManualCity(geo?.city || '');
      setManualProvince(geo?.region || '');
      setShowLocationModal(false);
      Alert.alert('Ubicación actualizada', 'Se guardó tu ubicación actual');
    } catch {
      Alert.alert('Ubicación', 'No se pudo obtener tu ubicación actual');
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const handleAvisoAceptar = async () => {
    setShowAvisoUbicacion(false);
    if (!pendingLocationRef.current) return;
    pendingLocationRef.current = false;

    const ok = await requestForegroundLocationPermissionAfterInAppDisclosure();
    if (!ok) {
      Alert.alert('Permisos', 'No se otorgaron permisos de ubicación');
      return;
    }
    await _fetchAndSaveCurrentLocation();
  };

  const handleAvisoRechazar = () => {
    setShowAvisoUbicacion(false);
    pendingLocationRef.current = false;
    setIsUpdatingLocation(false);
  };

  const handleSaveManualLocation = () => {
    const city = manualCity.trim();
    const province = manualProvince.trim();

    if (!city && !province) {
      Alert.alert('Ubicación', 'Ingresá al menos ciudad o provincia');
      return;
    }

    const current = locationStore.get();
    locationStore.set({
      lat: current?.lat ?? 0,
      lng: current?.lng ?? 0,
      city: city || undefined,
      province: province || undefined,
    });

    setShowLocationModal(false);
    Alert.alert('Ubicación actualizada', 'Tu ubicación manual fue guardada');
  };

  const filteredAreas = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return query ? areas.filter((a) => a.name.toLowerCase().includes(query)) : areas;
  }, [areas, searchText]);

  const availableCities = LocationServiceFlutter.getAvailableCities();
  const provinceSuggestions = Array.from(new Set(availableCities.map((c) => c.province)))
    .filter((province) => province.toLowerCase().includes(manualProvince.toLowerCase()))
    .slice(0, 6);

  const citySuggestions = Array.from(
    new Set(
      availableCities
        .filter(
          (city) =>
            (!manualProvince.trim() || city.province.toLowerCase().includes(manualProvince.toLowerCase())) &&
            city.name.toLowerCase().includes(manualCity.toLowerCase())
        )
        .map((city) => city.name)
    )
  ).slice(0, 8);

  const areaRows: AreaModel[][] = [];
  const displayAreas = filteredAreas.slice(0, 9);
  for (let i = 0; i < displayAreas.length; i += 3) {
    areaRows.push(displayAreas.slice(i, i + 3));
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <BackButton onPress={() => router.replace('/')} />
        <View style={styles.headerBrandBlock}>
          <Image
            source={require('../../../assets/images/logo-transparent.png')}
            style={styles.headerLogo}
            contentFit="contain"
          />
          <Text style={styles.headerSubtitle}>
            {isLoggedIn
              ? `Hola, ${getAuthUser()?.email?.split('@')[0]}`
              : locationStore.get()?.city
              ? locationStore.get()?.city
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

      <AvisoUbicacion
        visible={showAvisoUbicacion}
        onAceptar={() => { void handleAvisoAceptar(); }}
        onRechazar={handleAvisoRechazar}
      />

      <Modal visible={showLocationModal} transparent animationType="fade" onRequestClose={() => setShowLocationModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Ubicación actual</Text>
            <Text style={styles.modalSubtitle}>Podés usar GPS o cambiar ciudad/provincia manualmente.</Text>

            <TouchableOpacity
              style={[styles.modalPrimaryBtn, isUpdatingLocation && { opacity: 0.7 }]}
              onPress={handleUseCurrentLocation}
              disabled={isUpdatingLocation}
            >
              <Text style={styles.modalPrimaryBtnText}>
                {isUpdatingLocation ? 'Actualizando...' : 'Usar mi ubicación actual'}
              </Text>
            </TouchableOpacity>

            <TextInput
              style={styles.modalInput}
              value={manualProvince}
              onChangeText={setManualProvince}
              placeholder="Provincia"
              placeholderTextColor="#9CA3AF"
            />
            {manualProvince.trim().length > 0 && provinceSuggestions.length > 0 && (
              <View style={styles.suggestionList}>
                {provinceSuggestions.map((province) => (
                  <TouchableOpacity
                    key={province}
                    style={styles.suggestionItem}
                    onPress={() => {
                      setManualProvince(province);
                      const hasCityInProvince = availableCities.some(
                        (c) => c.province === province && c.name.toLowerCase() === manualCity.toLowerCase()
                      );
                      if (!hasCityInProvince) setManualCity('');
                    }}
                  >
                    <Text style={styles.suggestionText}>{province}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TextInput
              style={styles.modalInput}
              value={manualCity}
              onChangeText={setManualCity}
              placeholder="Ciudad"
              placeholderTextColor="#9CA3AF"
            />
            {manualCity.trim().length > 0 && citySuggestions.length > 0 && (
              <View style={styles.suggestionList}>
                {citySuggestions.map((city) => (
                  <TouchableOpacity
                    key={city}
                    style={styles.suggestionItem}
                    onPress={() => {
                      setManualCity(city);
                      if (!manualProvince.trim()) {
                        const cityData = availableCities.find((c) => c.name === city);
                        if (cityData?.province) setManualProvince(cityData.province);
                      }
                    }}
                  >
                    <Text style={styles.suggestionText}>{city}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveManualLocation}>
              <Text style={styles.modalSaveBtnText}>Guardar ubicación manual</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowLocationModal(false)}>
              <Text style={styles.modalCloseBtnText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showAdActionModal} transparent animationType="fade" onRequestClose={() => setShowAdActionModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.adActionCard}>
            <Text style={styles.adActionTitle}>¿A dónde querés ir?</Text>
            <Text style={styles.adActionSubtitle}>Elegí una opción para este anuncio</Text>

            <TouchableOpacity style={styles.adActionPrimaryBtn} onPress={() => { void handleOpenAdOption('whatsapp'); }}>
              <Text style={styles.adActionPrimaryBtnText}>WhatsApp</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.adActionSecondaryBtn} onPress={() => { void handleOpenAdOption('redes'); }}>
              <Text style={styles.adActionSecondaryBtnText}>Redes</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.adActionSecondaryBtn} onPress={() => { void handleOpenAdOption('otro'); }}>
              <Text style={styles.adActionSecondaryBtnText}>Otro</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowAdActionModal(false)}>
              <Text style={styles.modalCloseBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ScrollView
        ref={contentScrollRef}
        style={styles.content}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: 88 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mainColumn}>
        <View style={styles.searchSection}>
          <View style={styles.searchBar}>
            <Icon name="magnify" size={20} color="#6B7280" style={styles.searchIcon} />
            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Buscar un rubro..."
              placeholderTextColor="#9CA3AF"
            />
          </View>
        </View>

        <View style={styles.locationSection}>
          <TouchableOpacity style={styles.locationButton} onPress={openLocationModal}>
            <View style={styles.locationTextBlock}>
              <Text style={styles.locationTitle}><Icon name="map-marker-outline" size={14} color="#C2410C" /> Ubicación actual</Text>
              <Text style={styles.locationValue} numberOfLines={2}>{getLocationLabel()}</Text>
            </View>
            <Text style={styles.locationAction}>Cambiar</Text>
          </TouchableOpacity>
        </View>

        <AdsCarousel ads={ads} onPressAd={handleAdPress} />

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>¿Qué servicio necesitas?</Text>
          <TouchableOpacity onPress={handleViewAllAreas}>
            <Text style={styles.viewAllText}>Ver mas</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.areasGrid}>
          {areaRows.map((row, rIdx) => (
            <Entrance key={row[0].id} index={rIdx} style={styles.areaRow}>
              {row.map((area) => (
                <PressableScale
                  key={area.id}
                  style={styles.areaCard}
                  onPress={() => handleAreaPress(area)}
                >
                  <AreaTile name={area.name} imageUrl={area.imageUrl} style={styles.areaCardImage} />
                  <Text style={styles.areaCardName} numberOfLines={2}>{area.name}</Text>
                </PressableScale>
              ))}
              {row.length < 3 && Array.from({ length: 3 - row.length }).map((_, i) => (
                <View key={`empty-${i}`} style={styles.areaCardEmpty} />
              ))}
            </Entrance>
          ))}
          {isLoading ? (
            <View style={styles.areaRow} accessibilityLabel="Cargando rubros">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} style={styles.areaSkeleton} />
              ))}
            </View>
          ) : null}
          {!isLoading && loadFailed && areas.length === 0 ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>No pudimos cargar los rubros. Revisá tu conexión.</Text>
              <PressableScale
                style={styles.ctaButton}
                onPress={() => {
                  setIsLoading(true);
                  setReloadKey((k) => k + 1);
                }}
              >
                <Text style={styles.ctaButtonText}>Reintentar</Text>
              </PressableScale>
            </View>
          ) : null}
          {!isLoading && areas.length > 0 && filteredAreas.length === 0 ? (
            <Text style={styles.noticeText}>No hay rubros que coincidan con tu búsqueda.</Text>
          ) : null}
        </View>

        <View style={styles.ctaSection}>
          <Text style={styles.ctaTitle}>¿Sos trabajador?</Text>
          <Text style={styles.ctaText}>Registrate y empezá a recibir clientes</Text>
          <TouchableOpacity style={styles.ctaButton} onPress={() => router.push('/worker-signup')}>
            <Text style={styles.ctaButtonText}>Registrate</Text>
          </TouchableOpacity>
        </View>

        <HelpButton label="Ayuda, seguridad y cuenta" onPress={() => router.push('/seguridad')} style={styles.safetyLink} />
        </View>
      </ScrollView>

      <View style={[styles.bottomNavBar, { height: 66 + insets.bottom, paddingBottom: 6 + insets.bottom }]}>
        <TouchableOpacity style={styles.bottomNavItem} onPress={handleBottomInicio}>
          <Icon
            name="home-outline"
            size={24}
            color={activeBottomTab === 'inicio' ? COLORS.primary : '#9CA3AF'}
          />
          <Text style={[styles.bottomNavText, activeBottomTab === 'inicio' && styles.bottomNavTextActive]}>Inicio</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.bottomNavItem} onPress={handleBottomBuscar}>
          <Icon
            name="magnify"
            size={24}
            color={activeBottomTab === 'buscar' ? COLORS.primary : '#9CA3AF'}
          />
          <Text style={[styles.bottomNavText, activeBottomTab === 'buscar' && styles.bottomNavTextActive]}>Buscar</Text>
        </TouchableOpacity>

        {PREMIUM_ENABLED && (<TouchableOpacity style={styles.bottomNavItem} onPress={handleBottomPremium}>
          <Icon
            name="star-outline"
            size={24}
            color={activeBottomTab === 'premium' ? COLORS.primary : '#9CA3AF'}
          />
          <Text style={[styles.bottomNavText, activeBottomTab === 'premium' && styles.bottomNavTextActive]}>Premium</Text>
        </TouchableOpacity>)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E5E7EB',
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    alignItems: 'center',
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerBrandBlock: {
    justifyContent: 'center',
  },
  headerLogo: {
    width: 110,
    height: 34,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 33,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  headerSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.92)',
    marginTop: 4,
  },
  headerButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  headerButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    alignItems: 'center',
    paddingBottom: 88,
  },
  mainColumn: {
    width: '100%',
    maxWidth: 1120,
  },
  searchSection: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: '#2A2A2A',
  },
  locationSection: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  locationButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  locationTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8E96A4',
    marginBottom: 4,
  },
  locationValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2A2A2A',
    flexShrink: 1,
  },
  locationTextBlock: {
    flex: 1,
    paddingRight: 10,
  },
  locationAction: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    backgroundColor: '#FFF2E7',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    alignSelf: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2937',
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 14,
  },
  modalPrimaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#1F2937',
    marginBottom: 10,
  },
  suggestionList: {
    marginTop: -4,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  suggestionItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  suggestionText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  modalSaveBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: COLORS.primary,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  modalSaveBtnText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  modalCloseBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  modalCloseBtnText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
  },
  adActionCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  adActionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
    textAlign: 'center',
  },
  adActionSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 14,
  },
  adActionPrimaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  adActionPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  adActionSecondaryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  adActionSecondaryBtnText: {
    color: '#1F2937',
    fontSize: 15,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2A2A2A',
    flex: 1,
    paddingRight: 8,
  },
  viewAllText: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '700',
  },
  areasGrid: {
    paddingHorizontal: 16,
  },
  areaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  areaCard: {
    width: '31%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E6E9EE',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  areaSkeleton: {
    width: '31%',
    height: 112,
    borderRadius: 12,
  },
  notice: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  noticeText: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    paddingVertical: 8,
  },
  safetyLink: {
    minHeight: 48,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  areaCardEmpty: {
    width: '31%',
  },
  areaCardImage: {
    marginBottom: 8,
  },
  areaCardName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#2A2A2A',
    textAlign: 'center',
    lineHeight: 16,
  },
  ctaSection: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: '#FFD6B8',
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  ctaTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2A2A2A',
    marginBottom: 8,
  },
  ctaText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 14,
  },
  ctaButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.2,
  },
  bottomNavBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 10,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bottomNavText: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  bottomNavTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});

export default ClientHomeScreen;
