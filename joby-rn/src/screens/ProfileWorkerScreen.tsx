import React, { useState, useEffect } from 'react';
import { Alert, Linking, StatusBar, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Photo } from '../components/ui/Photo';
import { PressableScale } from '../components/ui/PressableScale';
import { Entrance } from '../components/ui/Entrance';
import { Icon } from '../components/ui/Icon';
import { Chevron } from '../components/ui/Chevron';
import { displayImageUrl } from '../utils/displayImageUrl';
import { areaIconName } from '../utils/areaIcon';
import { WorkerModel } from '../models/WorkerModel';
import { AreaModel } from '../models/AreaModel';
import { PointsModel } from '../models/PointsModel';
import { WorkerService, type WorkerContact } from '../services/workerService';
import { AreaService } from '../services/areaService';
import { PointsService } from '../services/pointsService';
import { WorkerAvailabilityService } from '../services/workerAvailabilityService';
import { NotificationService } from '../services/notificationService';
import { ActionButton } from '../components/ui/ActionButton';
import { LiveDot } from '../components/ui/LiveDot';
import { Rating } from '../components/ui/Rating';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { C, FONT, GRADIENT, GRADIENT_DIRECTION, RADIUS, SHADOW } from '../constants/design';
import { tidyName } from '../utils/personName';
import { RegisterPrompt } from '../components/RegisterPrompt';
import { AGE_GATE_ROUTE, isAdultConfirmed } from '../auth/clientProfile';
import { returnToWorker } from '../auth/returnTo';
import { refreshAuthUser } from '../auth/session';

/** Rubros visibles antes de tocar "Ver los N rubros". */
const TAGS_SHOWN = 6;

const ProfileWorkerScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  // Al bajar, el nombre pasa al encabezado para no perder de quién es el perfil.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => scrollY.set(e.contentOffset.y));
  const headerBackground = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [40, 90], [0, 1], 'clamp') }));
  const generic = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [150, 190], [1, 0], 'clamp') }));
  const personal = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [180, 220], [0, 1], 'clamp') }));
  const router = useRouter();
  const params = useLocalSearchParams<{ workerId: string }>();
  const [worker, setWorker] = useState<WorkerModel | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [points, setPoints] = useState<PointsModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [contact, setContact] = useState<WorkerContact | null>(null);
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [askRegister, setAskRegister] = useState(false);

  // Expandable sections
  const [showAreas, setShowAreas] = useState(false);

  useEffect(() => {
    loadWorkerData();
  }, [params.workerId]);

  const loadWorkerData = async () => {
    if (!params.workerId) return;
    setIsLoading(true);
    try {
      const [workerData, allAreas] = await Promise.all([
        WorkerService.getPublicWorkerById(params.workerId),
        AreaService.getAreasOnce(),
      ]);
      setWorker(workerData);
      setLoadFailed(false);
      if (workerData) setAreas(allAreas.filter((a) => workerData.areaIds.includes(a.id)));
      // Los puntos son secundarios: no demoran la apertura del perfil.
      void PointsService.getUserPoints(params.workerId).then(setPoints).catch(() => {});
    } catch (e) {
      console.error('Error cargando datos del trabajador:', e);
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => router.back();

  /** Cuenta de cliente lista para contactar. Si falta algo, lo pide y devuelve false. */
  const canContact = async (): Promise<boolean> => {
    const user = await refreshAuthUser().catch(() => null);
    if (!user) {
      setAskRegister(true);
      return false;
    }
    if (!isAdultConfirmed(user)) {
      returnToWorker(params.workerId);
      router.push(AGE_GATE_ROUTE);
      return false;
    }
    return true;
  };

  const loadContact = async () => {
    setContactBusy(true);
    setContactError(null);
    try {
      setContact(await WorkerService.getContact(params.workerId));
    } catch (e) {
      setContactError(e instanceof Error ? e.message : 'No pudimos cargar el contacto.');
    } finally {
      setContactBusy(false);
    }
  };

  // Con sesión se carga solo, así los botones de contacto abren al primer toque.
  useEffect(() => {
    setContact(null);
    void refreshAuthUser()
      .then((user) => (user && isAdultConfirmed(user) ? loadContact() : undefined))
      .catch(() => {});
  }, [params.workerId]);

  const handleShowContact = async () => {
    if (await canContact()) await loadContact();
  };

  const open = async (action: () => Promise<unknown>, problem: string) => {
    try {
      await action();
    } catch {
      Alert.alert('Contacto', problem);
    }
  };

  if (isLoading || !worker) {
    return (
      <View style={s.container}>
        <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />
        <ScreenHeader title="Perfil" fallback="/client/home" style={s.header} />
        {isLoading ? (
          <View style={[s.column, s.overlap]} accessibilityLabel="Cargando perfil">
            <Skeleton style={s.skeletonCard} />
            <Skeleton style={s.skeletonRow} />
            <Skeleton style={s.skeletonRow} />
          </View>
        ) : (
          <View style={s.missing}>
            <Text style={s.missingText}>
              {loadFailed ? 'No pudimos cargar el perfil. Revisá tu conexión.' : 'No encontramos a este trabajador.'}
            </Text>
            {loadFailed ? <ActionButton label="Reintentar" icon="refresh" onPress={() => void loadWorkerData()} /> : null}
            <ActionButton label="Volver" variant="secondary" onPress={handleBack} />
          </View>
        )}
      </View>
    );
  }

  const name = tidyName(worker.name);
  const profilePhoto = displayImageUrl(worker.imageUrl, 600);
  const isOnline = worker.availabilityStatus === 'online';
  const statusDesc = WorkerAvailabilityService.getStatusDescription(worker.availabilityStatus);

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 116 + insets.bottom }}
      >
        <LinearGradient colors={GRADIENT.header} {...GRADIENT_DIRECTION} style={[s.backdrop, { height: insets.top + 164 }]} />

        <View style={[s.column, { marginTop: -84 }]}>
          <Entrance style={s.hero}>
            {profilePhoto && !photoFailed ? (
              <Photo source={profilePhoto} style={s.photo} onError={() => setPhotoFailed(true)} />
            ) : (
              <View style={[s.photo, s.photoEmpty]}>
                <Text style={s.initial}>{name.charAt(0) || '?'}</Text>
              </View>
            )}
            <Text style={s.name} accessibilityRole="header" aria-level={1}>{name}</Text>
            <Text style={s.kind}>{[worker.category, worker.profession].filter(Boolean).join(' · ')}</Text>
            <View style={s.heroMeta}>
              <Rating value={worker.rating} size={16} empty="Sin opiniones" />
              <View style={s.status}>
                <LiveDot color={isOnline ? '#10B981' : C.faint} live={isOnline} />
                <Text style={[s.statusText, isOnline && { color: C.success }]}>{statusDesc}</Text>
              </View>
            </View>
          </Entrance>

          {points?.totalPoints ? (
            <View style={[s.section, s.points]}>
              {([['Puntos', `${points.totalPoints}`], ['Racha', `${points.currentStreak} días`], ['Mejor racha', `${points.longestStreak} días`]] as const).map(
                ([label, value]) => (
                  <View key={label} style={s.point}>
                    <Text style={s.pointValue}>{value}</Text>
                    <Text style={s.pointLabel}>{label}</Text>
                  </View>
                )
              )}
            </View>
          ) : null}

          {worker.description ? (
            <Entrance index={1} style={s.section}>
              <Text style={s.sectionTitle} accessibilityRole="header" aria-level={2}>Descripción</Text>
              <Text style={s.body}>{worker.description}</Text>
            </Entrance>
          ) : null}

          {worker.city || worker.province ? (
            <Entrance index={2} style={s.section}>
              <Text style={s.sectionTitle} accessibilityRole="header" aria-level={2}>Ubicación</Text>
              <View style={s.line}>
                <Icon name="map-marker-outline" size={20} color={C.action} />
                <Text style={s.body}>{[worker.city, worker.province, worker.country].filter(Boolean).join(', ')}</Text>
              </View>
            </Entrance>
          ) : null}

          {areas.length > 0 ? (
            <Entrance index={3} style={s.section}>
              <Text style={s.sectionTitle} accessibilityRole="header" aria-level={2}>Rubros</Text>
              <View style={s.tags}>
                {(showAreas ? areas : areas.slice(0, TAGS_SHOWN)).map((area) => (
                  <View key={area.id} style={s.tag}>
                    <Icon name={areaIconName(area.name)} size={17} color={C.action} />
                    <Text style={s.tagText}>{area.name}</Text>
                  </View>
                ))}
              </View>
              {areas.length > TAGS_SHOWN ? (
                <PressableScale style={s.more} onPress={() => setShowAreas((v) => !v)} aria-expanded={showAreas}>
                  <Text style={s.moreText}>{showAreas ? 'Ver menos' : `Ver los ${areas.length} rubros`}</Text>
                  <Chevron open={showAreas} color={C.action} />
                </PressableScale>
              ) : null}
            </Entrance>
          ) : null}

          <Entrance index={4} style={s.section}>
            <Text style={s.sectionTitle} accessibilityRole="header" aria-level={2}>Datos de contacto</Text>
            {contact ? (
              <Entrance style={s.contactList}>
                {contact.phone ? (
                  <View style={s.line}>
                    <Icon name="phone-outline" size={20} color={C.action} />
                    <Text style={s.body} selectable>{contact.phone}</Text>
                  </View>
                ) : null}
                {contact.email ? (
                  <View style={s.line}>
                    <Icon name="email-outline" size={20} color={C.action} />
                    <Text style={s.body} selectable>{contact.email}</Text>
                  </View>
                ) : null}
                {!contact.phone && !contact.email ? <Text style={s.body}>Este trabajador no cargó datos de contacto.</Text> : null}
              </Entrance>
            ) : (
              <View style={s.line}>
                <Icon name={contactError ? 'alert-circle-outline' : 'lock-outline'} size={20} color={C.action} />
                <Text style={s.body} accessibilityLiveRegion="polite">
                  {contactError ?? (contactBusy ? 'Cargando...' : 'Registrate gratis para ver el teléfono y el correo.')}
                </Text>
              </View>
            )}
          </Entrance>

          <PressableScale
            style={s.report}
            onPress={() => router.push({ pathname: '/seguridad', params: { workerId: worker.id, workerName: worker.name } })}
          >
            <Icon name="flag-outline" size={18} color={C.danger} />
            <Text style={s.reportText}>Reportar este perfil</Text>
          </PressableScale>
        </View>
      </Animated.ScrollView>

      <View style={s.fixedHeader}>
        <ScreenHeader
          fallback="/client/home"
          backgroundStyle={headerBackground}
          title={
            <View style={s.titles}>
              <Animated.Text style={[s.headerTitle, generic]}>Perfil</Animated.Text>
              <Animated.Text style={[s.headerTitle, s.headerName, personal]} numberOfLines={1} aria-hidden>{name}</Animated.Text>
            </View>
          }
        />
      </View>

      {contact && !contact.phone && !contact.email ? null : (
        <View style={[s.actionBar, { paddingBottom: insets.bottom + 14 }]}>
          <View style={s.actions}>
            {contact ? (
              <>
                {contact.phone ? (
                  <>
                    <ActionButton
                      label="WhatsApp"
                      icon="whatsapp"
                      variant="whatsapp"
                      style={s.action}
                      onPress={() => void open(() => NotificationService.openWhatsApp(contact.phone!), 'No se pudo abrir WhatsApp.')}
                    />
                    <ActionButton
                      label="Llamar"
                      icon="phone-outline"
                      variant="secondary"
                      style={s.action}
                      onPress={() => void open(() => NotificationService.callPhone(contact.phone!), 'No se pudo abrir la llamada en este dispositivo.')}
                    />
                  </>
                ) : null}
                {contact.email ? (
                  <ActionButton
                    label={contact.phone ? 'Correo' : 'Enviar un correo'}
                    icon="email-outline"
                    variant="secondary"
                    style={s.action}
                    onPress={() => void open(() => Linking.openURL(`mailto:${contact.email}`), 'No se pudo abrir el correo.')}
                  />
                ) : null}
              </>
            ) : (
              <ActionButton
                label={contactError ? 'Reintentar' : contactBusy ? 'Cargando...' : 'Contactar'}
                icon="message-text-outline"
                loading={contactBusy}
                style={s.action}
                onPress={() => void handleShowContact()}
              />
            )}
          </View>
        </View>
      )}

      <RegisterPrompt
        visible={askRegister}
        onClose={() => setAskRegister(false)}
        text={`Es gratis. Después vas a poder ver el teléfono y el correo de ${name}.`}
        workerId={worker.id}
      />
    </View>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  header: { paddingBottom: 96 },
  fixedHeader: { position: 'absolute', top: 0, left: 0, right: 0 },
  backdrop: { borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, gap: 12 },
  overlap: { marginTop: -72 },
  skeletonCard: { height: 260, borderRadius: RADIUS.sheet },
  skeletonRow: { height: 92, borderRadius: RADIUS.card },
  missing: { padding: 32, gap: 12, width: '100%', maxWidth: 420, alignSelf: 'center' },
  missingText: { fontSize: 17, lineHeight: 24, color: C.text, textAlign: 'center', marginBottom: 8 },
  titles: { alignSelf: 'stretch', height: 28, justifyContent: 'center' },
  headerTitle: { fontSize: 20, lineHeight: 26, fontFamily: FONT.bold, color: '#FFFFFF', textAlign: 'center' },
  headerName: { position: 'absolute', left: 0, right: 0 },

  hero: { alignItems: 'center', padding: 24, borderRadius: RADIUS.sheet, backgroundColor: C.surface, ...SHADOW.floating },
  photo: { width: 116, height: 116, borderRadius: 36, marginBottom: 16 },
  photoEmpty: { backgroundColor: C.tintStrong, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 48, fontFamily: FONT.extraBold, color: C.action },
  name: { fontSize: 24, lineHeight: 30, fontFamily: FONT.extraBold, color: C.ink, textAlign: 'center' },
  kind: { marginTop: 4, fontSize: 16, lineHeight: 22, color: C.muted, textAlign: 'center' },
  heroMeta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 16, marginTop: 14 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  statusText: { fontSize: 14, fontWeight: '700', color: C.muted },

  section: { padding: 18, gap: 10, borderRadius: RADIUS.card, backgroundColor: C.surface, ...SHADOW.card },
  sectionTitle: { fontSize: 17, lineHeight: 22, fontFamily: FONT.bold, color: C.ink },
  body: { flexShrink: 1, fontSize: 16, lineHeight: 24, color: C.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  points: { flexDirection: 'row' },
  point: { flex: 1, alignItems: 'center', gap: 2 },
  pointValue: { fontSize: 18, fontFamily: FONT.bold, color: C.ink },
  pointLabel: { fontSize: 13, color: C.muted },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, backgroundColor: C.tint },
  tagText: { fontSize: 14, fontWeight: '600', color: '#8F300B' },
  more: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  moreText: { fontSize: 15, fontWeight: '700', color: C.action },
  contactList: { gap: 10 },
  report: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  reportText: { fontSize: 15, fontWeight: '600', color: C.danger },

  actionBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 16,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: C.surface, ...SHADOW.floating,
  },
  actions: { width: '100%', maxWidth: 608, alignSelf: 'center', flexDirection: 'row', gap: 10 },
  action: { flex: 1, paddingHorizontal: 8 },
});

export default ProfileWorkerScreen;
