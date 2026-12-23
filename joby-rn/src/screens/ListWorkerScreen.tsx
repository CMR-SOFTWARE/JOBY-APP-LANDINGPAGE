import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  StatusBar,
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
import { AVAILABLE_CITIES } from '../services/locationServiceFlutter';
import { getAuthUser } from '../auth/session';
import { RegisterPrompt } from '../components/RegisterPrompt';
import GooglePlacesService, { GooglePlaceResult } from '../services/googlePlacesService';
import { ActionButton } from '../components/ui/ActionButton';
import { Rating } from '../components/ui/Rating';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { SearchField } from '../components/ui/SearchField';
import { Segmented } from '../components/ui/Segmented';
import { C, FONT, GRADIENT, RADIUS, SHADOW } from '../constants/design';
import { tidyName } from '../utils/personName';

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
    const name = tidyName(item.name);
    return (
      <PressableScale style={styles.workerCard} onPress={() => handleWorkerPress(item)}>
        <View>
          <WorkerListAvatar
            imageUrl={displayImageUrl(item.imageUrl)}
            name={name}
            imageStyle={styles.workerImage}
            placeholderStyle={styles.workerImagePlaceholder}
            initialStyle={styles.workerInitial}
          />
          {isOnline ? <View style={styles.onlineDot} /> : null}
        </View>
        <View style={styles.workerInfo}>
          <Text style={styles.workerName} numberOfLines={2}>{name}</Text>
          <Text style={styles.workerLocation} numberOfLines={1}>{item.city || MANUAL_DEFAULT_CITY}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.local}>{item.category}</Text>
            <Rating value={item.rating} />
            {isOnline ? <Text style={styles.online}>Disponible</Text> : null}
            {workerPremiumVigente(item) ? <Text style={styles.premium}>Premium</Text> : null}
          </View>
        </View>
        <Icon name="chevron-right" size={24} color={C.faint} />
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

  const renderPlaceItem = ({ item }: { item: GooglePlaceResult }) => (
    <PressableScale style={styles.workerCard} onPress={() => void handlePlacePress(item)}>
      <PlaceAvatar photoReference={item.photoReference} name={item.name} />
      <View style={styles.workerInfo}>
        <Text style={styles.workerName} numberOfLines={2}>{item.name}</Text>
        <Text style={styles.workerLocation} numberOfLines={2}>{item.address}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.local}>Local</Text>
          <Rating value={item.rating} count={item.userRatingsTotal} />
        </View>
      </View>
      <Icon name="chevron-right" size={24} color={C.faint} />
    </PressableScale>
  );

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

  const header = <ScreenHeader title={params.areaName || 'Trabajadores'} fallback="/client/home" />;

  if (needsLocation) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />
        {header}
        {locationReady ? (
          <Entrance style={styles.locationGate}>
            <View style={styles.bigIcon}>
              <Icon name="map-marker-radius-outline" size={44} color={C.action} />
            </View>
            <Text style={styles.emptyTitle}>Activá tu ubicación</Text>
            <Text style={styles.emptyText}>
              Sin tu localidad no podemos mostrarte resultados, porque los particulares y los locales se filtran por zona.
            </Text>
            <ActionButton label="Activar ubicación" icon="crosshairs-gps" onPress={() => setShowLocationModal(true)} style={styles.gateButton} />
          </Entrance>
        ) : (
          <SkeletonRows />
        )}
        <LocationModal visible={showLocationModal} onClose={() => setShowLocationModal(false)} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />

      {header}

      <View style={styles.tools}>
        <SearchField value={searchText} onChangeText={setSearchText} placeholder="Buscar por nombre..." />
        <View style={styles.filters}>
          <Segmented options={FILTERS} value={activeFilter} onChange={setActiveFilter} label="Tipo de resultado" />
        </View>
        <Text style={styles.resultCount} accessibilityLiveRegion="polite">
          {isLoading ? 'Buscando...' : `${total} ${total === 1 ? 'resultado' : 'resultados'}`}
        </Text>
      </View>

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
            <ActionButton label="Ver más locales" icon="plus" variant="secondary" onPress={() => setPlacesShown((n) => n + PLACES_STEP)} />
          ) : placesHint ? (
            <Text style={styles.placesHint}>{placesHint}</Text>
          ) : null}
          ListEmptyComponent={isLoading ? <SkeletonRows /> : (
            <View style={styles.emptyContainer}>
              <View style={styles.bigIcon}>
                <Icon name={areaLoadMeta?.error ? 'wifi-off' : 'account-search-outline'} size={44} color={C.action} />
              </View>
              {areaLoadMeta?.error ? (
                <>
                  <Text style={styles.emptyTitle}>No pudimos cargar la lista</Text>
                  <Text style={styles.emptyText}>
                    Revisá tu conexión e intentá de nuevo.
                  </Text>
                  <ActionButton
                    label="Reintentar"
                    icon="refresh"
                    style={styles.gateButton}
                    onPress={() => {
                      setIsLoading(true);
                      setReloadKey((k) => k + 1);
                    }}
                  />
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
  container: { flex: 1, backgroundColor: C.background },
  tools: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  filters: { paddingHorizontal: 16 },
  resultCount: { fontSize: 14, color: C.muted, paddingHorizontal: 20, paddingTop: 12 },
  list: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  listContent: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 32 },

  workerCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginBottom: 10,
    borderRadius: RADIUS.card, backgroundColor: C.surface, ...SHADOW.card,
  },
  workerImage: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.tintStrong },
  workerImagePlaceholder: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.tintStrong, justifyContent: 'center', alignItems: 'center' },
  workerInitial: { fontSize: 25, fontFamily: FONT.bold, color: C.action },
  onlineDot: {
    position: 'absolute', bottom: -3, right: -3, width: 18, height: 18, borderRadius: 9,
    borderWidth: 3, borderColor: C.surface, backgroundColor: '#10B981',
  },
  workerInfo: { flex: 1, gap: 3 },
  workerName: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: C.ink },
  workerLocation: { fontSize: 14, lineHeight: 19, color: C.muted },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4, marginTop: 2 },
  online: { fontSize: 13, fontWeight: '700', color: C.success },
  premium: { fontSize: 13, fontWeight: '700', color: C.action },
  local: { fontSize: 13, fontWeight: '700', color: C.action },

  locationGate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  bigIcon: { width: 92, height: 92, borderRadius: 30, backgroundColor: C.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  gateButton: { marginTop: 22, minWidth: 220 },
  placesHint: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  emptyContainer: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 20, lineHeight: 26, fontFamily: FONT.bold, color: C.ink, marginBottom: 8, textAlign: 'center' },
  emptyText: { fontSize: 15, lineHeight: 22, color: C.muted, textAlign: 'center', maxWidth: 380 },
  emptyDebug: {
    marginTop: 16, fontSize: 11, lineHeight: 16, color: C.muted, textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});

export default ListWorkerScreen;
