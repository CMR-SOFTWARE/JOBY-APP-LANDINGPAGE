import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
  TextInput,
  Platform,
  Linking,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Photo } from '../components/ui/Photo';
import { PressableScale } from '../components/ui/PressableScale';
import { SkeletonRows } from '../components/ui/Skeleton';
import { Entrance } from '../components/ui/Entrance';
import { Icon } from '../components/ui/Icon';
import { displayImageUrl } from '../utils/displayImageUrl';
import { WorkerModel, workerPremiumVigente } from '../models/WorkerModel';
import { WorkerService, type GetWorkersByAreaMeta } from '../services/workerService';
import { useClientLocation } from '../stores/locationStore';
import { LocationModal } from '../components/LocationModal';
import { COLORS } from '../utils/constants';
import { AVAILABLE_CITIES } from '../services/locationServiceFlutter';
import { getAuthUser } from '../auth/session';
import { RegisterPrompt } from '../components/RegisterPrompt';
import GooglePlacesService, { GooglePlaceResult } from '../services/googlePlacesService';
import { BackButton } from '../components/ui/BackButton';

const FILTERS = ['Todos', 'Particular', 'Local'] as const;
type FilterType = typeof FILTERS[number];
const MANUAL_DEFAULT_CITY = 'San Nicolás de los Arroyos';
const MANUAL_DEFAULT_PROVINCE = 'Buenos Aires';
const DEFAULT_RADIUS_METERS = 5000;
/** Cada foto de un local gasta una consulta a Google: se muestran de a pocos. */
const PLACES_STEP = 5;

const PLACES_UNAVAILABLE = 'Por ahora no podemos mostrar los locales de la zona. Probá de nuevo más tarde.';

const AREA_GOOGLE_TYPE_RULES: { keys: string[]; type: string }[] = [
  // Mapeos exactos — Google tiene un tipo específico para estos rubros
  { keys: ['plom', 'sanitari', 'fontaner'], type: 'plumber' },
  { keys: ['gasist'], type: 'plumber' },
  { keys: ['electric'], type: 'electrician' },
  { keys: ['cerraj'], type: 'locksmith' },
  { keys: ['ferreter'], type: 'hardware_store' },
  { keys: ['mudan', 'flete'], type: 'moving_company' },
  { keys: ['abog', 'abogac'], type: 'lawyer' },
  { keys: ['contab', 'contable'], type: 'accounting' },
  { keys: ['inmobil'], type: 'real_estate_agency' },
  { keys: ['odont', 'dent'], type: 'dentist' },
  { keys: ['medic', 'clinica'], type: 'doctor' },
  { keys: ['veterin'], type: 'veterinary_care' },
  { keys: ['farmac'], type: 'pharmacy' },
  { keys: ['peluquer'], type: 'hair_care' },
  { keys: ['barber'], type: 'hair_care' },
  { keys: ['belleza', 'estet'], type: 'beauty_salon' },
  { keys: ['mecan', 'taller', 'automotr'], type: 'car_repair' },
  { keys: ['gastronom', 'restaurant'], type: 'restaurant' },
  { keys: ['hosteleria', 'turismo'], type: 'lodging' },
  { keys: ['indumentar', 'calzado'], type: 'clothing_store' },
  { keys: ['muebler', 'amobl'], type: 'furniture_store' },
  { keys: ['farmac'], type: 'pharmacy' },
  { keys: ['educac'], type: 'school' },
  { keys: ['spa', 'bienestar'], type: 'spa' },
];

const normalizeText = (value?: string | null): string =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/** Si la URL es vieja (Firebase) o rota, onError muestra inicial en lugar de círculo gris vacío. */
function WorkerListAvatar({
  imageUrl,
  name,
  imageStyle,
  placeholderStyle,
  initialStyle,
}: {
  imageUrl?: string;
  name?: string;
  imageStyle: object;
  placeholderStyle: object;
  initialStyle: object;
}) {
  const [failed, setFailed] = useState(false);
  const initial = name?.trim()?.charAt(0).toUpperCase() || '?';
  const uri = (imageUrl || '').trim();
  if (!uri || failed) {
    return (
      <View style={placeholderStyle}>
        <Text style={initialStyle}>{initial}</Text>
      </View>
    );
  }
  return (
    <Photo source={uri} style={imageStyle} onError={() => setFailed(true)} />
  );
}

/** Foto de un local de Google. Muestra la inicial hasta que llega, o si no hay. */
function PlaceAvatar({ photoReference, name }: { photoReference?: string; name: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!photoReference) return;
    let active = true;
    void GooglePlacesService.getPhotoUrl(photoReference).then((u) => active && setUrl(u));
    return () => {
      active = false;
    };
  }, [photoReference]);
  return (
    <WorkerListAvatar
      imageUrl={url}
      name={name}
      imageStyle={styles.workerImage}
      placeholderStyle={styles.workerImagePlaceholder}
      initialStyle={styles.workerInitial}
    />
  );
}

/** Ciudades que la app ya conoce: no hace falta preguntarle a Google dónde quedan. */
const findKnownCity = (city?: string, province?: string) =>
  AVAILABLE_CITIES.find(
    (c) => normalizeText(c.name) === normalizeText(city) && (!province || normalizeText(c.province) === normalizeText(province))
  );

const getFirstParam = (value?: string | string[]): string =>
  Array.isArray(value) ? (value[0] || '') : (value || '');

/** undefined si Google no tiene una categoría para el rubro: ahí se busca por palabra. */
const resolveGooglePlaceType = (areaName: string): string | undefined => {
  const normalized = normalizeText(areaName);
  const matched = AREA_GOOGLE_TYPE_RULES.find((rule) =>
    rule.keys.some((k) => normalized.includes(normalizeText(k)))
  );
  return matched?.type;
};

const buildLocationQuery = (city?: string, province?: string): string => {
  const c = (city || '').trim();
  const p = (province || '').trim();
  // Sin ciudad ni provincia Google devolvería el centro del país.
  return c || p ? [c, p, 'Argentina'].filter(Boolean).join(', ') : '';
};

/** Orden de tarjetas: Pro+activo → normal+activo → Pro+desconectado → normal+desconectado */
function workerListingSortRank(w: WorkerModel): number {
  const pro = workerPremiumVigente(w);
  const activo = w.availabilityStatus === 'online';
  if (pro && activo) return 0;
  if (!pro && activo) return 1;
  if (pro && !activo) return 2;
  return 3;
}

const partialMatch = (selected: string, candidate: string): boolean => {
  if (!selected) return true;
  if (!candidate) return false;

  if (candidate === selected) return true;
  if (candidate.includes(selected) || selected.includes(candidate)) return true;

  const selectedWords = selected.split(/\s+/).filter(Boolean);
  const candidateWords = candidate.split(/\s+/).filter(Boolean);
  if (selectedWords.length === 0 || candidateWords.length === 0) return false;

  const overlapCount = selectedWords.filter((word) => candidateWords.includes(word)).length;
  return overlapCount >= Math.min(2, selectedWords.length);
};

const ListWorkerScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ areaId: string; areaName: string; city?: string | string[]; province?: string | string[] }>();
  const [workers, setWorkers] = useState<WorkerModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [areaLoadMeta, setAreaLoadMeta] = useState<GetWorkersByAreaMeta | null>(null);
  const [places, setPlaces] = useState<GooglePlaceResult[]>([]);
  const [placesShown, setPlacesShown] = useState(PLACES_STEP);
  const [reloadKey, setReloadKey] = useState(0);
  const [askRegister, setAskRegister] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('Todos');

  const { location, ready: locationReady } = useClientLocation();
  const [showLocationModal, setShowLocationModal] = useState(false);
  // Vale la elegida en la app; la de la dirección es para enlaces compartidos.
  const city = location?.city || getFirstParam(params.city);
  const province = location?.city ? location.province : getFirstParam(params.province);
  const needsLocation = !city;

  // Sin localidad no hay nada para mostrar: el aviso se abre solo al entrar al rubro.
  useEffect(() => {
    if (locationReady && needsLocation) setShowLocationModal(true);
  }, [locationReady, needsLocation]);

  useEffect(() => {
    if (!params.areaId) return;
    const unsubscribe = WorkerService.getWorkersByArea(params.areaId, (loadedWorkers, meta) => {
      setWorkers(loadedWorkers);
      setAreaLoadMeta(meta);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [params.areaId, reloadKey]);

  useEffect(() => {
    let active = true;
    const loadPlaces = async () => {
      setPlacesError(null);
      setPlacesShown(PLACES_STEP);
      if (!city) return;
      const areaName = params.areaName || '';
      const googleType = resolveGooglePlaceType(areaName);

      let lat: number | undefined;
      let lng: number | undefined;

      // Siempre geocodear desde city/province para respetar la ubicación elegida por el usuario.
      // El locationStore puede tener coordenadas de una ciudad distinta (ej: GPS detectó San Nicolás
      // pero el usuario eligió Rosario en el selector).
      const query = buildLocationQuery(city, province);
      const known = findKnownCity(city, province);
      if (known) {
        lat = known.latitude;
        lng = known.longitude;
      } else if (query) {
        const geocoded = await GooglePlacesService.geocodeAddress(query);
        lat = geocoded?.lat;
        lng = geocoded?.lng;
        if (!active) return;
      }

      // Si no se encontró por el nombre, sirven las coordenadas del GPS.
      if ((!lat || !lng) && location?.lat && location?.lng) {
        lat = location.lat;
        lng = location.lng;
      }

      if (!lat || !lng) {
        setPlaces([]);
        setPlacesError(PLACES_UNAVAILABLE);
        return;
      }

      const placesResponse = await GooglePlacesService.nearbySearchWithMeta({
        lat,
        lng,
        ...(googleType ? { type: googleType } : { area: areaName }),
        radius: DEFAULT_RADIUS_METERS,
      });
      // Cambió la localidad mientras Google respondía.
      if (!active) return;
      setPlaces(placesResponse.results);
      if (placesResponse.status === 'UNKNOWN_AREA') {
        setPlacesError('Todavía no mostramos locales para este rubro.');
      } else if (placesResponse.error) {
        // El detalle técnico (clave, cuota, red) es para nosotros, no para el cliente.
        console.warn('[Locales de Google]', placesResponse.status ?? '', placesResponse.error);
        setPlacesError(PLACES_UNAVAILABLE);
      } else if (placesResponse.results.length === 0) {
        setPlacesError('No encontramos locales de este rubro en tu zona.');
      }
    };

    void loadPlaces();
    return () => {
      active = false;
    };
  }, [params.areaName, city, province, location?.lat, location?.lng]);

  const handleWorkerPress = (worker: WorkerModel) => {
    router.push({
      pathname: '/client/worker-profile' as any,
      params: { workerId: worker.id },
    });
  };


  const selectedProvince = normalizeText(province);
  const selectedCity = normalizeText(city);
  const isSelectedDefaultLocation =
    selectedCity === normalizeText(MANUAL_DEFAULT_CITY) &&
    selectedProvince === normalizeText(MANUAL_DEFAULT_PROVINCE);

  // Filter + search; orden Pro/activo → normal/activo → Pro/offline → normal/offline; luego rating y nombre
  const filteredWorkers = useMemo(() => {
    const filtered = workers.filter((w) => {
      const matchSearch = w.name.toLowerCase().includes(searchText.toLowerCase());
      const matchCategory = activeFilter === 'Todos' || w.category?.toLowerCase() === activeFilter.toLowerCase();

      const workerProvince = normalizeText(w.province || (isSelectedDefaultLocation ? MANUAL_DEFAULT_PROVINCE : ''));
      const workerCity = normalizeText(w.city || (isSelectedDefaultLocation ? MANUAL_DEFAULT_CITY : ''));

      const matchProvince = !selectedProvince || partialMatch(selectedProvince, workerProvince);
      const matchCity = !selectedCity || partialMatch(selectedCity, workerCity);

      return matchSearch && matchCategory && matchProvince && matchCity;
    });

    return [...filtered].sort((a, b) => {
      const rankA = workerListingSortRank(a);
      const rankB = workerListingSortRank(b);
      if (rankA !== rankB) return rankA - rankB;
      const rA = a.rating ?? 0;
      const rB = b.rating ?? 0;
      if (rB !== rA) return rB - rA;
      return (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' });
    });
  }, [
    workers,
    searchText,
    activeFilter,
    selectedProvince,
    selectedCity,
    isSelectedDefaultLocation,
  ]);

  const filteredPlaces = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    if (!search) return places;
    return places.filter((p) => p.name.toLowerCase().includes(search));
  }, [places, searchText]);

  const renderWorkerItem = ({ item }: { item: WorkerModel }) => {
    const isOnline = item.availabilityStatus === 'online';
    const premium = workerPremiumVigente(item);
    const workerCity = item.city || MANUAL_DEFAULT_CITY;
    const workerProvince = item.province || MANUAL_DEFAULT_PROVINCE;
    return (
      <PressableScale style={styles.workerCard} onPress={() => handleWorkerPress(item)}>
        <View style={styles.cardLeft}>
          <WorkerListAvatar
            imageUrl={displayImageUrl(item.imageUrl)}
            name={item.name}
            imageStyle={styles.workerImage}
            placeholderStyle={styles.workerImagePlaceholder}
            initialStyle={styles.workerInitial}
          />
          {/* Online dot */}
          <View style={[styles.onlineDot, { backgroundColor: isOnline ? '#10B981' : '#9CA3AF' }]} />
        </View>

        <View style={styles.workerInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.workerName} numberOfLines={1}>
              {item.name}
            </Text>
            {premium ? (
              <View style={styles.verifiedBadge}>
                <Text style={styles.verifiedText}><Icon name="star" size={12} color="#1D4ED8" /> Premium</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.workerCategory}>{item.category}</Text>
          <Text style={styles.workerLocation}><Icon name="map-marker-outline" size={14} color="#6B7280" /> {workerCity}{workerProvince ? `, ${workerProvince}` : ''}</Text>
          <View style={styles.ratingRow}>
            <Text style={styles.ratingText}><Icon name="star" size={16} color="#F59E0B" /> {item.rating.toFixed(1)}</Text>
            {isOnline && (
              <View style={styles.onlineBadge}>
                <Text style={styles.onlineText}>Disponible</Text>
              </View>
            )}
          </View>
        </View>

        <Icon name="chevron-right" size={24} color="#9CA3AF" style={styles.arrowIcon} />
      </PressableScale>
    );
  };

  const handlePlacePress = async (place: GooglePlaceResult) => {
    if (!getAuthUser()) return setAskRegister(true);
    const url = `https://www.google.com/maps/search/?api=1&query=${place.location.lat},${place.location.lng}&query_place_id=${place.placeId}`;
    const canOpen = await Linking.canOpenURL(url).catch(() => false);
    if (!canOpen) return;
    await Linking.openURL(url).catch(() => {});
  };

  const renderPlaceItem = ({ item }: { item: GooglePlaceResult }) => {
    return (
      <PressableScale style={styles.workerCard} onPress={() => void handlePlacePress(item)}>
        <View style={styles.cardLeft}>
          <PlaceAvatar photoReference={item.photoReference} name={item.name} />
        </View>
        <View style={styles.workerInfo}>
          <Text style={styles.workerName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.workerCategory}>Local</Text>
          <Text style={styles.workerLocation} numberOfLines={2}><Icon name="map-marker-outline" size={14} color="#6B7280" /> {item.address}</Text>
          <View style={styles.ratingRow}>
            <Text style={styles.ratingText}><Icon name="star" size={16} color="#F59E0B" /> {item.rating.toFixed(1)}</Text>
            <Text style={styles.workerLocation}>({item.userRatingsTotal})</Text>
          </View>
        </View>
        <Icon name="chevron-right" size={24} color="#9CA3AF" style={styles.arrowIcon} />
      </PressableScale>
    );
  };

  type ListItem =
    | { kind: 'worker'; id: string; worker: WorkerModel }
    | { kind: 'place'; id: string; place: GooglePlaceResult };

  const listItems = useMemo<ListItem[]>(() => {
    if (activeFilter === 'Particular') {
      return filteredWorkers.map((worker) => ({ kind: 'worker', id: worker.id, worker }));
    }
    return [
      ...filteredWorkers.map((worker) => ({ kind: 'worker' as const, id: worker.id, worker })),
      ...filteredPlaces.slice(0, placesShown).map((place) => ({ kind: 'place' as const, id: place.placeId, place })),
    ];
  }, [activeFilter, filteredWorkers, filteredPlaces, placesShown]);

  const hiddenPlaces = activeFilter === 'Particular' ? 0 : Math.max(filteredPlaces.length - placesShown, 0);
  const total = listItems.length + hiddenPlaces;
  // Con la lista vacía el aviso ya sale en el centro.
  const placesHint = activeFilter !== 'Particular' && places.length === 0 && listItems.length > 0 ? placesError : null;

  const header = (
    <View style={styles.header}>
      <BackButton fallback="/client/home" />
      <Text style={styles.headerTitle}>{params.areaName || 'Trabajadores'}</Text>
      <View style={styles.placeholder} />
    </View>
  );

  if (needsLocation) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
        {header}
        {locationReady ? (
          <View style={styles.locationGate}>
            <Icon name="map-marker-radius-outline" size={56} color="#C2410C" />
            <Text style={styles.emptyTitle}>Activá tu ubicación</Text>
            <Text style={styles.emptyText}>
              Sin tu localidad no podemos mostrarte resultados, porque los particulares y los locales se filtran por zona.
            </Text>
            <PressableScale style={styles.locationGateBtn} onPress={() => setShowLocationModal(true)}>
              <Text style={styles.locationGateBtnText}>Activar ubicación</Text>
            </PressableScale>
          </View>
        ) : (
          <SkeletonRows />
        )}
        <LocationModal visible={showLocationModal} onClose={() => setShowLocationModal(false)} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      {header}

      {/* Search */}
      <View style={styles.searchContainer}>
        <Icon name="magnify" size={20} color="#6B7280" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar trabajador..."
          placeholderTextColor="#9CA3AF"
          value={searchText}
          onChangeText={setSearchText}
        />
      </View>

      {/* Filter tabs */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterBtn, activeFilter === f && styles.filterBtnActive]}
            onPress={() => setActiveFilter(f)}
          >
            <Text style={[styles.filterBtnText, activeFilter === f && styles.filterBtnTextActive]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.resultCount}>
        {isLoading
          ? 'Buscando...'
          : `${total} ${total === 1 ? 'resultado encontrado' : 'resultados encontrados'}`}
      </Text>

      <RegisterPrompt
        visible={askRegister}
        onClose={() => setAskRegister(false)}
        text="Es gratis. Después vas a poder ver el contacto y cómo llegar a los locales."
      />

      <Entrance style={styles.list}>
        <FlatList
          data={listItems}
          renderItem={({ item }) =>
            item.kind === 'worker' ? renderWorkerItem({ item: item.worker }) : renderPlaceItem({ item: item.place })
          }
          keyExtractor={(item) => `${item.kind}-${item.id}`}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          contentContainerStyle={styles.listContent}
          ListFooterComponent={hiddenPlaces > 0 ? (
            <PressableScale
              style={styles.morePlaces}
              accessibilityRole="button"
              onPress={() => setPlacesShown((n) => n + PLACES_STEP)}
            >
              <Text style={styles.morePlacesText}>Ver más locales</Text>
            </PressableScale>
          ) : placesHint ? (
            <Text style={styles.placesHint}>{placesHint}</Text>
          ) : null}
          ListEmptyComponent={isLoading ? <SkeletonRows /> : (
            <View style={styles.emptyContainer}>
              <Icon name={areaLoadMeta?.error ? 'wifi-off' : 'account-search-outline'} size={56} color="#C2410C" style={styles.emptyIcon} />
              {areaLoadMeta?.error ? (
                <>
                  <Text style={styles.emptyTitle}>No pudimos cargar la lista</Text>
                  <Text style={styles.emptyText}>
                    Revisá tu conexión e intentá de nuevo.
                  </Text>
                  <PressableScale
                    style={styles.retry}
                    onPress={() => {
                      setIsLoading(true);
                      setReloadKey((k) => k + 1);
                    }}
                  >
                    <Text style={styles.filterBtnTextActive}>Reintentar</Text>
                  </PressableScale>
                  {__DEV__ ? (
                    <Text style={styles.emptyDebug} selectable>
                      {areaLoadMeta.error.code ? `${areaLoadMeta.error.code}: ` : ''}
                      {areaLoadMeta.error.message}
                    </Text>
                  ) : null}
                </>
              ) : activeFilter === 'Local' && placesError ? (
                <>
                  <Text style={styles.emptyTitle}>No hay locales para mostrar</Text>
                  <Text style={styles.emptyText}>{placesError}</Text>
                </>
              ) : workers.length === 0 && places.length === 0 ? (
                <>
                  <Text style={styles.emptyTitle}>No hay profesionales para mostrar</Text>
                  <Text style={styles.emptyText}>
                    En este rubro no aparece nadie por ahora. Probá cambiar ciudad o filtros, o volvé más tarde.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.emptyTitle}>No se encontraron trabajadores</Text>
                  <Text style={styles.emptyText}>
                    Probá otro filtro, otra ciudad o limpiá la búsqueda.
                  </Text>
                </>
              )}
            </View>
          )}
        />
      </Entrance>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  header: {
    backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 50, paddingBottom: 16,
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#FFFFFF', flex: 1, textAlign: 'center' },
  placeholder: { width: 44 },

  // Search
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 24,
    marginHorizontal: 16, marginTop: 14, paddingHorizontal: 16,
    elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: '#1F2937' },

  // Filters
  filterRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 12, gap: 10 },
  filterBtn: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 24, backgroundColor: '#F3F4F6' },
  filterBtnActive: { backgroundColor: COLORS.primary },
  filterBtnText: { fontSize: 14, fontWeight: '500', color: '#6B7280' },
  filterBtnTextActive: { color: '#FFFFFF' },

  resultCount: { fontSize: 13, color: '#6B7280', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 },
  list: { flex: 1 },
  listContent: { padding: 16 },

  // Worker card
  workerCard: {
    backgroundColor: '#FFFFFF', borderRadius: 24, padding: 16, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2,
  },
  cardLeft: { position: 'relative', marginRight: 14 },
  workerImage: { width: 56, height: 56, borderRadius: 28 },
  workerImagePlaceholder: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary,
    justifyContent: 'center', alignItems: 'center',
  },
  workerInitial: { fontSize: 22, fontWeight: 'bold', color: '#FFFFFF' },
  onlineDot: {
    position: 'absolute', bottom: 2, right: 2, width: 14, height: 14,
    borderRadius: 7, borderWidth: 2, borderColor: '#FFFFFF',
  },
  workerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 2 },
  workerName: { fontSize: 16, fontWeight: '700', color: '#1F2937', flexShrink: 1 },
  verifiedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  verifiedText: { fontSize: 10, fontWeight: '700', color: '#047857' },
  workerCategory: { fontSize: 13, color: COLORS.primary, fontWeight: '600', marginBottom: 2 },
  workerLocation: { fontSize: 13, color: '#6B7280', marginBottom: 4 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ratingText: { fontSize: 14, fontWeight: '600', color: '#1F2937' },
  onlineBadge: { backgroundColor: '#D1FAE5', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 24 },
  onlineText: { fontSize: 12, color: '#059669', fontWeight: '500' },
  arrowIcon: { marginLeft: 8 },

  // Empty
  locationGate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  locationGateBtn: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 28,
    borderRadius: 26,
    backgroundColor: '#C2410C',
  },
  locationGateBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  morePlaces: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 24,
    marginTop: 4,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#C2410C',
    backgroundColor: '#FFFFFF',
  },
  placesHint: { color: '#6B7280', fontSize: 14, textAlign: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  morePlacesText: { color: '#C2410C', fontSize: 15, fontWeight: '700' },
  retry: { marginTop: 16, backgroundColor: '#C2410C', borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 },
  emptyContainer: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
  emptyIcon: { marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#1F2937', marginBottom: 8 },
  emptyText: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 20 },
  emptyDebug: {
    marginTop: 16,
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 16,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});

export default ListWorkerScreen;
