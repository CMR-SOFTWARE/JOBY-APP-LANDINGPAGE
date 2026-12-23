import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Alert, Linking, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PREMIUM_ENABLED } from '../../constants/features';
import { LocationModal } from '../../components/LocationModal';
import { getAuthUser, refreshAuthUser } from '../../auth/session';
import AdsCarousel from '../../components/AdsCarousel';
import { PressableScale } from '../../components/ui/PressableScale';
import { Skeleton } from '../../components/ui/Skeleton';
import { Entrance } from '../../components/ui/Entrance';
import { Icon } from '../../components/ui/Icon';
import { RotatingHint } from '../../components/ui/RotatingHint';
import { AreaTile } from '../../components/ui/AreaTile';
import { useClientLocation } from '../../stores/locationStore';
import { AreaModel } from '../../models/AreaModel';
import { AdvertisementModel } from '../../models/AdvertisementModel';
import { AreaService } from '../../services/areaService';
import { AdvertisementService } from '../../services/advertisementService';
import { NotificationService } from '../../services/notificationService';
import AuthServiceClient from '../../services/authServiceClient';
import { AGE_GATE_ROUTE, isAdultConfirmed } from '../../auth/clientProfile';
import { LinearGradient } from 'expo-linear-gradient';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Sheet } from '../../components/ui/Sheet';
import { C, FONT, GRADIENT, GRADIENT_DIRECTION, RADIUS, SHADOW } from '../../constants/design';
import { HelpButton } from '../../components/ui/HelpButton';

const SEARCH_HINTS = ['un rubro...', 'plomería...', 'electricidad...', 'albañilería...', 'jardinería...', 'carpintería...'];

let askedForLocation = false;

const ClientHomeScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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
  const [activeBottomTab, setActiveBottomTab] = useState<'inicio' | 'buscar' | 'premium'>('inicio');
  const { location, ready: locationReady } = useClientLocation();

  // Se pide una vez al entrar; si la rechaza, cada rubro la vuelve a pedir.
  useEffect(() => {
    if (!locationReady || location?.city || askedForLocation) return;
    askedForLocation = true;
    setShowLocationModal(true);
  }, [locationReady, location?.city]);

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
    router.push({
      pathname: '/client/workers-by-area' as any,
      params: {
        areaId: area.id,
        areaName: area.name,
        city: location?.city || '',
        province: location?.province || '',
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
      const digits = NotificationService.normalizePhone(ad.phoneNumber);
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

  const adTargets = (ad: AdvertisementModel) => {
    const link = normalizeAdLink(ad);
    const whatsapp = buildWhatsAppUrl(ad, link);
    return { whatsapp, web: link && link !== whatsapp ? link : null };
  };

  /** Con un solo destino se abre directo; con dos, se pregunta. */
  const handleAdPress = (ad: AdvertisementModel) => {
    const { whatsapp, web } = adTargets(ad);
    if (whatsapp && web) {
      setSelectedAd(ad);
      setShowAdActionModal(true);
      return;
    }
    void openAdDestination(whatsapp ?? web, 'Este anuncio no tiene datos de contacto.');
  };

  const handleOpenAdOption = (option: 'whatsapp' | 'web') => {
    setShowAdActionModal(false);
    if (selectedAd) void openAdDestination(adTargets(selectedAd)[option], 'Este anuncio no tiene datos de contacto.');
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

  const locationLabel = [location?.city, location?.province].filter(Boolean).join(', ') || 'Activá tu ubicación';

  const filteredAreas = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return query ? areas.filter((a) => a.name.toLowerCase().includes(query)) : areas;
  }, [areas, searchText]);

  const columns = width >= 1000 ? 6 : width >= 640 ? 4 : 3;
  const displayAreas = filteredAreas.slice(0, columns === 3 ? 9 : 12);
  const areaRows: AreaModel[][] = [];
  for (let i = 0; i < displayAreas.length; i += columns) areaRows.push(displayAreas.slice(i, i + columns));

  const tabs = [
    { id: 'inicio' as const, label: 'Inicio', icon: 'home-outline' as const, onPress: handleBottomInicio },
    { id: 'buscar' as const, label: 'Buscar', icon: 'magnify' as const, onPress: handleBottomBuscar },
    ...(PREMIUM_ENABLED
      ? [{ id: 'premium' as const, label: 'Premium', icon: 'star-outline' as const, onPress: handleBottomPremium }]
      : []),
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />

      <LocationModal visible={showLocationModal} onClose={() => setShowLocationModal(false)} />

      <Sheet
        visible={showAdActionModal}
        onClose={() => setShowAdActionModal(false)}
        title="¿A dónde querés ir?"
        text="Este anuncio tiene dos formas de contacto."
      >
        <ActionButton label="WhatsApp" icon="whatsapp" variant="whatsapp" onPress={() => handleOpenAdOption('whatsapp')} />
        <ActionButton label="Página web o redes" icon="open-in-new" variant="secondary" onPress={() => handleOpenAdOption('web')} />
        <ActionButton label="Cancelar" variant="plain" onPress={() => setShowAdActionModal(false)} />
      </Sheet>

      <ScrollView
        ref={contentScrollRef}
        style={styles.content}
        contentContainerStyle={{ paddingBottom: 112 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          onBack={() => router.replace('/')}
          title={
            <Image
              source={require('../../../assets/images/logo-transparent.png')}
              style={styles.logo}
              contentFit="contain"
              accessibilityLabel="Joby"
            />
          }
          right={
            <PressableScale onPress={isLoggedIn ? handleLogout : handleLogin} style={styles.session}>
              <Text style={styles.sessionText}>{isLoggedIn ? 'Salir' : 'Ingresar'}</Text>
            </PressableScale>
          }
          style={styles.header}
        >
          <Text style={styles.question} accessibilityRole="header" aria-level={1}>¿Qué servicio necesitás?</Text>
          <PressableScale
            style={styles.place}
            onPress={() => setShowLocationModal(true)}
            accessibilityLabel={location?.city ? `Tu localidad: ${locationLabel}. Cambiar` : 'Activar tu ubicación'}
          >
            <Icon name="map-marker" size={18} color="#FFFFFF" />
            <Text style={styles.placeText} numberOfLines={1}>{locationLabel}</Text>
            <Icon name="chevron-down" size={18} color="#FFFFFF" />
          </PressableScale>
        </ScreenHeader>

        <View style={styles.mainColumn}>
          <View style={styles.searchBar}>
            <Icon name="magnify" size={22} color={C.action} />
            <View style={styles.searchField}>
              {searchText ? null : <RotatingHint prefix="Buscar" words={SEARCH_HINTS} />}
              <TextInput
                ref={searchInputRef}
                style={styles.searchInput}
                value={searchText}
                onChangeText={setSearchText}
                accessibilityLabel="Buscar un rubro"
              />
            </View>
            {searchText ? (
              <PressableScale style={styles.clear} onPress={() => setSearchText('')} accessibilityLabel="Borrar la búsqueda">
                <Icon name="close" size={20} color={C.muted} />
              </PressableScale>
            ) : null}
          </View>

          {searchText ? null : <AdsCarousel ads={ads} onPressAd={handleAdPress} />}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header" aria-level={2}>Rubros</Text>
            <PressableScale onPress={handleViewAllAreas} style={styles.viewAll}>
              <Text style={styles.viewAllText}>Ver todos</Text>
              <Icon name="arrow-right" size={18} color={C.action} />
            </PressableScale>
          </View>

          <View style={styles.areasGrid}>
            {areaRows.map((row, rowIndex) => (
              <Entrance key={row[0].id} index={rowIndex} style={styles.areaRow}>
                {row.map((area) => (
                  <PressableScale key={area.id} style={styles.areaCard} onPress={() => handleAreaPress(area)}>
                    <AreaTile name={area.name} imageUrl={area.imageUrl} size={56} />
                    <Text style={styles.areaCardName} numberOfLines={2}>{area.name}</Text>
                  </PressableScale>
                ))}
                {Array.from({ length: columns - row.length }).map((_, i) => (
                  <View key={`empty-${i}`} style={styles.areaCardEmpty} />
                ))}
              </Entrance>
            ))}
            {isLoading
              ? [0, 1, 2].map((r) => (
                  <View key={r} style={styles.areaRow} accessibilityLabel={r === 0 ? 'Cargando rubros' : undefined}>
                    {Array.from({ length: columns }).map((_, i) => (
                      <Skeleton key={i} style={styles.areaSkeleton} />
                    ))}
                  </View>
                ))
              : null}
            {!isLoading && loadFailed && areas.length === 0 ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>No pudimos cargar los rubros. Revisá tu conexión.</Text>
                <ActionButton
                  label="Reintentar"
                  icon="refresh"
                  onPress={() => {
                    setIsLoading(true);
                    setReloadKey((k) => k + 1);
                  }}
                />
              </View>
            ) : null}
            {!isLoading && areas.length > 0 && filteredAreas.length === 0 ? (
              <Text style={styles.noticeText}>No hay rubros que coincidan con tu búsqueda.</Text>
            ) : null}
          </View>

          <LinearGradient colors={GRADIENT.dark} {...GRADIENT_DIRECTION} style={styles.cta}>
            <View style={styles.ctaCopy}>
              <Text style={styles.ctaTitle} accessibilityRole="header" aria-level={2}>¿Sos trabajador?</Text>
              <Text style={styles.ctaText}>Registrate gratis y empezá a recibir clientes de tu zona.</Text>
            </View>
            <ActionButton label="Registrarme" icon="toolbox-outline" onPress={() => router.push('/worker-signup')} />
          </LinearGradient>

          <HelpButton label="Ayuda, seguridad y cuenta" onPress={() => router.push('/seguridad')} style={styles.safetyLink} />
        </View>
      </ScrollView>

      <View style={[styles.dock, { bottom: insets.bottom + 14 }]} pointerEvents="box-none">
        <View style={styles.dockBar}>
          {tabs.map((tab) => {
            const active = tab.id === activeBottomTab;
            return (
              <PressableScale key={tab.id} style={[styles.dockItem, active && styles.dockItemActive]} onPress={tab.onPress} aria-selected={active}>
                <Icon name={tab.icon} size={22} color={active ? C.action : C.muted} />
                <Text style={[styles.dockText, active && styles.dockTextActive]}>{tab.label}</Text>
              </PressableScale>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  content: { flex: 1 },
  header: { paddingBottom: 48 },
  logo: { width: 116, height: 44 },
  session: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(28,20,16,0.22)' },
  sessionText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  question: { marginTop: 18, fontSize: 26, lineHeight: 32, fontFamily: FONT.extraBold, color: '#FFFFFF' },
  place: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  placeText: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  mainColumn: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  searchBar: {
    marginTop: -28, marginHorizontal: 16, marginBottom: 20, minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingLeft: 18, paddingRight: 6, borderRadius: 20, backgroundColor: C.surface, ...SHADOW.floating,
  },
  searchField: { flex: 1, minWidth: 0 },
  searchInput: { width: '100%', minHeight: 56, fontSize: 16, color: C.ink, outlineWidth: 0 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 8 },
  sectionTitle: { fontSize: 22, lineHeight: 28, fontFamily: FONT.bold, color: C.ink },
  viewAll: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewAllText: { fontSize: 15, color: C.action, fontWeight: '700' },
  areasGrid: { paddingHorizontal: 16, gap: 12 },
  areaRow: { flexDirection: 'row', gap: 12 },
  areaCard: {
    flex: 1, minHeight: 124, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 6,
    borderRadius: RADIUS.card, backgroundColor: C.surface, ...SHADOW.card,
  },
  areaCardEmpty: { flex: 1, paddingHorizontal: 6 },
  areaCardName: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: C.text, textAlign: 'center' },
  areaSkeleton: { flex: 1, height: 124, borderRadius: RADIUS.card },
  notice: { alignItems: 'center', gap: 12, paddingVertical: 16 },
  noticeText: { fontSize: 15, lineHeight: 22, color: C.muted, textAlign: 'center', paddingVertical: 8 },
  cta: { marginHorizontal: 16, marginTop: 28, padding: 22, borderRadius: 24, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18 },
  ctaCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 6 },
  ctaTitle: { fontSize: 21, lineHeight: 27, fontFamily: FONT.bold, color: '#FFFFFF' },
  ctaText: { fontSize: 15, lineHeight: 22, color: '#D9CFC9' },
  safetyLink: { marginTop: 12 },
  dock: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  dockBar: { width: '100%', maxWidth: 340, flexDirection: 'row', gap: 6, padding: 6, borderRadius: 26, backgroundColor: C.surface, ...SHADOW.floating },
  dockItem: { flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 20 },
  dockItemActive: { backgroundColor: C.tint },
  dockText: { fontSize: 15, fontWeight: '600', color: C.muted },
  dockTextActive: { color: C.action, fontWeight: '700' },
});

export default ClientHomeScreen;
