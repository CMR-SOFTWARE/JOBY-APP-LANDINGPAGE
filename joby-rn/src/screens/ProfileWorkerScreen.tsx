import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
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
import { COLORS } from '../utils/constants';
import { BackButton } from '../components/ui/BackButton';
import { RegisterPrompt } from '../components/RegisterPrompt';
import { AGE_GATE_ROUTE, isAdultConfirmed } from '../auth/clientProfile';
import { returnToWorker } from '../auth/returnTo';
import { refreshAuthUser } from '../auth/session';

const ProfileWorkerScreen: React.FC = () => {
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
  const [showDescription, setShowDescription] = useState(false);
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

  if (isLoading) {
    return (
      <View style={s.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={s.loadingText}>Cargando perfil...</Text>
      </View>
    );
  }

  if (!worker) {
    return (
      <View style={s.loadingContainer}>
        <Text style={s.errorText}>
          {loadFailed ? 'No pudimos cargar el perfil. Revisá tu conexión.' : 'Trabajador no encontrado'}
        </Text>
        {loadFailed ? (
          <PressableScale style={[s.backButtonAlt, { marginBottom: 12 }]} onPress={() => void loadWorkerData()}>
            <Text style={s.backButtonAltText}>Reintentar</Text>
          </PressableScale>
        ) : null}
        <TouchableOpacity style={s.backButtonAlt} onPress={handleBack}>
          <Text style={s.backButtonAltText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const profilePhoto = displayImageUrl(worker.imageUrl, 600);
  const statusColor = WorkerAvailabilityService.getStatusColor(worker.availabilityStatus);
  const statusDesc = WorkerAvailabilityService.getStatusDescription(worker.availabilityStatus);

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      <View style={s.header}>
        <BackButton fallback="/client/home" />
        <Text style={s.headerTitle}>Perfil</Text>
        <View style={s.placeholder} />
      </View>

      <ScrollView style={s.content} showsVerticalScrollIndicator={false}>
        {/* Profile Header */}
        <View style={s.profileHeader}>
          {profilePhoto && !photoFailed ? (
            <Photo source={profilePhoto} style={s.profileImage} onError={() => setPhotoFailed(true)} />
          ) : (
            <View style={s.profileImagePlaceholder}>
              <Text style={s.profileInitial}>{worker.name?.charAt(0).toUpperCase() || '?'}</Text>
            </View>
          )}
          <Text style={s.workerName}>{worker.name}</Text>
          <Text style={s.workerCategory}>{worker.category}</Text>
          {worker.profession ? <Text style={s.workerProfession}>{worker.profession}</Text> : null}
          <View style={s.ratingRow}>
            <Text style={s.ratingText}><Icon name="star" size={18} color="#F59E0B" /> {worker.rating.toFixed(1)}</Text>
            <View style={[s.statusBadge, { backgroundColor: statusColor + '30' }]}>
              <View style={[s.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[s.statusTextLabel, { color: statusColor }]}>{statusDesc}</Text>
            </View>
          </View>
        </View>

        {/* Points / Streak Card */}
        <View style={s.pointsCard}>
          <View style={s.pointsRow}>
            <View style={s.pointsCol}>
              <Text style={s.pointsLabel}>Puntos</Text>
              <Text style={s.pointsNumber}>{points?.totalPoints ?? 0}</Text>
            </View>
            <View style={s.pointsDivider} />
            <View style={s.pointsCol}>
              <Text style={s.pointsLabel}>Racha</Text>
              <Text style={s.pointsNumber}>{points?.currentStreak ?? 0} días</Text>
            </View>
            <View style={s.pointsDivider} />
            <View style={s.pointsCol}>
              <Text style={s.pointsLabel}>Mejor Racha</Text>
              <Text style={s.pointsNumber}>{points?.longestStreak ?? 0} días</Text>
            </View>
          </View>
        </View>

        {/* Expandable: Description */}
        {worker.description ? (
          <TouchableOpacity style={s.expandSection} onPress={() => setShowDescription(!showDescription)}>
            <View style={s.expandHeader}>
              <Icon name="text-box-outline" size={20} color="#C2410C" style={s.expandIcon} />
              <Text style={s.expandTitle}>Descripción</Text>
              <Chevron open={showDescription} />
            </View>
            {showDescription && (
              <Entrance>
                <Text style={s.expandContent}>{worker.description}</Text>
              </Entrance>
            )}
          </TouchableOpacity>
        ) : null}

        {/* Expandable: Location */}
        {(worker.city || worker.province) && (
          <View style={s.expandSection}>
            <View style={s.expandHeader}>
              <Icon name="map-marker-outline" size={20} color="#C2410C" style={s.expandIcon} />
              <Text style={s.expandTitle}>Ubicación</Text>
            </View>
            <Text style={s.expandContent}>
              {[worker.city, worker.province, worker.country].filter(Boolean).join(', ')}
            </Text>
          </View>
        )}

        {/* Expandable: Areas */}
        {areas.length > 0 && (
          <TouchableOpacity style={s.expandSection} onPress={() => setShowAreas(!showAreas)}>
            <View style={s.expandHeader}>
              <Icon name="hammer-wrench" size={20} color="#C2410C" style={s.expandIcon} />
              <Text style={s.expandTitle}>Rubros ({areas.length})</Text>
              <Chevron open={showAreas} />
            </View>
            {showAreas && (
              <Entrance style={s.tagsContainer}>
                {areas.map((area) => (
                  <View key={area.id} style={s.tag}>
                    <Text style={s.tagText}><Icon name={areaIconName(area.name)} size={15} color="#C2410C" /> {area.name}</Text>
                  </View>
                ))}
              </Entrance>
            )}
          </TouchableOpacity>
        )}

        <View style={s.expandSection}>
          <View style={s.expandHeader}>
            <Icon name="card-account-phone-outline" size={20} color="#C2410C" style={s.expandIcon} />
            <Text style={s.expandTitle}>Datos de contacto</Text>
          </View>
          {contact ? (
            <Entrance style={{ marginTop: 8 }}>
              {contact.phone ? (
                <View style={s.contactItem}>
                  <Icon name="phone-outline" size={18} color="#6B7280" />
                  <Text style={s.contactItemText}>{contact.phone}</Text>
                </View>
              ) : null}
              {contact.email ? (
                <View style={s.contactItem}>
                  <Icon name="email-outline" size={18} color="#6B7280" />
                  <Text style={s.contactItemText}>{contact.email}</Text>
                </View>
              ) : null}
              {!contact.phone && !contact.email ? (
                <Text style={s.expandContent}>Este trabajador no cargó datos de contacto.</Text>
              ) : null}
            </Entrance>
          ) : (
            <Text style={s.expandContent} accessibilityLiveRegion="polite">
              {contactError ?? (contactBusy ? 'Cargando...' : 'Registrate gratis para ver el teléfono y el correo.')}
            </Text>
          )}
        </View>

        {contact ? (
          <View style={s.contactBtns}>
            {contact.phone ? (
              <>
                <TouchableOpacity
                  style={s.contactBtn}
                  onPress={() => void open(() => NotificationService.callPhone(contact.phone!), 'No se pudo abrir la llamada en este dispositivo.')}
                >
                  <Icon name="phone-outline" size={20} color="#1F2937" />
                  <Text style={s.contactBtnLabel}>Llamar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.contactBtn, s.whatsappBtn]}
                  onPress={() => void open(() => NotificationService.openWhatsApp(contact.phone!), 'No se pudo abrir WhatsApp.')}
                >
                  <Icon name="whatsapp" size={20} color="#FFFFFF" />
                  <Text style={s.contactBtnLabelWhite}>WhatsApp</Text>
                </TouchableOpacity>
              </>
            ) : null}
            {contact.email ? (
              <TouchableOpacity
                style={s.contactBtn}
                onPress={() => void open(() => Linking.openURL(`mailto:${contact.email}`), 'No se pudo abrir el correo.')}
              >
                <Icon name="email-outline" size={20} color="#1F2937" />
                <Text style={s.contactBtnLabel}>Email</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <PressableScale style={s.mainContactBtn} disabled={contactBusy} onPress={() => void handleShowContact()}>
            <Text style={s.mainContactBtnText}>{contactError ? 'Reintentar' : contactBusy ? 'Cargando...' : 'Contactar'}</Text>
          </PressableScale>
        )}

        <PressableScale
          style={s.reportBtn}
          onPress={() =>
            router.push({ pathname: '/seguridad', params: { workerId: worker.id, workerName: worker.name } })
          }
        >
          <Text style={s.reportBtnText}>Reportar este perfil</Text>
        </PressableScale>

        <View style={{ height: 40 }} />
      </ScrollView>

      <RegisterPrompt
        visible={askRegister}
        onClose={() => setAskRegister(false)}
        text={`Es gratis. Después vas a poder ver el teléfono y el correo de ${worker.name}.`}
        workerId={worker.id}
      />
    </View>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F9FA' },
  loadingText: { marginTop: 12, fontSize: 16, color: '#6B7280' },
  errorText: { fontSize: 16, color: '#EF4444', marginBottom: 16 },
  backButtonAlt: { backgroundColor: COLORS.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24 },
  backButtonAltText: { color: '#FFFFFF', fontWeight: '600' },
  header: {
    backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 50, paddingBottom: 16,
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#FFFFFF' },
  placeholder: { width: 44 },
  content: { flex: 1 },

  // Profile Header
  profileHeader: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 20, backgroundColor: 'rgba(255,255,255,0.9)', marginBottom: 8, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2 },
  profileImage: { width: 100, height: 100, borderRadius: 50, marginBottom: 16 },
  profileImagePlaceholder: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,122,34,0.12)',
    justifyContent: 'center', alignItems: 'center', marginBottom: 16,
  },
  profileInitial: { fontSize: 40, fontWeight: 'bold', color: '#FF7A22' },
  workerName: { fontSize: 24, fontWeight: 'bold', color: '#1F2937', marginBottom: 4 },
  workerCategory: { fontSize: 16, color: '#FF7A22', fontWeight: '500', marginBottom: 2 },
  workerProfession: { fontSize: 14, color: '#6B7280', marginBottom: 8 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  ratingText: { fontSize: 16, fontWeight: '600', color: '#1F2937' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 24, gap: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusTextLabel: { fontSize: 13, fontWeight: '500' },

  // Points card
  pointsCard: {
    marginHorizontal: 16,
    borderRadius: 24,
    padding: 20,
    marginBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  pointsRow: { flexDirection: 'row', alignItems: 'center' },
  pointsCol: { flex: 1, alignItems: 'center' },
  pointsLabel: { fontSize: 12, color: '#6B7280', marginBottom: 4 },
  pointsNumber: { fontSize: 18, fontWeight: 'bold', color: '#1F2937' },
  pointsDivider: { width: 1, height: 40, backgroundColor: '#E5E7EB' },

  // Expandable sections
  expandSection: {
    backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 24, padding: 16, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2,
  },
  expandHeader: { flexDirection: 'row', alignItems: 'center' },
  expandIcon: { marginRight: 10 },
  expandTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#1F2937' },
  expandContent: { marginTop: 10, fontSize: 15, color: '#4B5563', lineHeight: 22 },

  // Tags
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tag: { backgroundColor: 'rgba(255,122,34,0.1)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 24 },
  tagText: { fontSize: 14, color: '#C2410C', fontWeight: '500' },

  // Contact info
  contactItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  contactItemText: { fontSize: 15, color: '#4B5563' },

  // Contact action buttons
  contactBtns: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  contactBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', paddingVertical: 14, borderRadius: 24,
    borderWidth: 1, borderColor: '#E5E7EB', gap: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2,
  },
  whatsappBtn: { backgroundColor: '#25D366', borderColor: '#25D366', shadowColor: '#000' },
  contactBtnLabel: { fontSize: 14, fontWeight: '600', color: '#1F2937' },
  contactBtnLabelWhite: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },

  // Main contact button
  mainContactBtn: {
    backgroundColor: COLORS.primary, marginHorizontal: 16, marginTop: 16, paddingVertical: 16,
    borderRadius: 24, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2,
  },
  reportBtn: { minHeight: 48, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  reportBtnText: { fontSize: 14, fontWeight: '600', color: '#B91C1C', textDecorationLine: 'underline' },
  mainContactBtnText: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
});

export default ProfileWorkerScreen;
