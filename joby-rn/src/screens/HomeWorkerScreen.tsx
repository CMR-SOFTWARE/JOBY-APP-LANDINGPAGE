import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Photo } from '../components/ui/Photo';
import { PressableScale } from '../components/ui/PressableScale';
import { Icon } from '../components/ui/Icon';
import { displayImageUrl } from '../utils/displayImageUrl';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getWorkerAuthUser, refreshWorkerAuthUser } from '../auth/workerSession';
import AuthServiceFlutter from '../services/authServiceFlutter';
import { WorkerModel , workerPremiumVigente } from '../models/WorkerModel';
import { getLevelByDays, getNextLevel } from '../models/PointsModel';
import { WorkerService } from '../services/workerService';
import { PointsService } from '../services/pointsService';
import { WorkerAvailabilityService, AVAILABILITY_STATUS } from '../services/workerAvailabilityService';
import SeccionPremium from '../components/SeccionPremium';
import { PREMIUM_ENABLED } from '../constants/features';
import { syncPremiumExpiryWithGooglePlay } from '../services/playBillingService';
import { AGE_GATE_ROUTE, isAdultConfirmed } from '../auth/clientProfile';
import { BackButton } from '../components/ui/BackButton';
import { HelpButton } from '../components/ui/HelpButton';

interface WorkerData {
  uid: string;
  workerId?: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  document?: string;
  status: string;
  rating: number;
  availability: 'available' | 'busy' | 'offline';
  imageUrl?: string;
  esPro?: boolean;
  proPlan?: string | null;
  proVenceEl?: Date | null;
  visitasMes?: number;
  contactosMes?: number;
  rankingRubro?: number | null;
}

interface PointsData {
  totalPoints: number;
  currentStreak: number;
}

const HomeWorkerScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [premiumSectionY, setPremiumSectionY] = useState(0);
  const [worker, setWorker] = useState<WorkerData | null>(null);
  const [points, setPoints] = useState<PointsData>({ totalPoints: 0, currentStreak: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const lastPremiumSyncAt = useRef(0);
  const prevPremiumWorkerId = useRef<string | null>(null);
  const PREMIUM_SYNC_MIN_GAP_MS = 30 * 60 * 1000;

  useEffect(() => {
    checkWorkerAccess();
    loadWorkerData();
  }, []);

  const checkWorkerAccess = async () => {
    const allowed = await AuthServiceFlutter.isApprovedWorker();
    if (!allowed) {
      Alert.alert(
        'Acceso no disponible',
        'Tu perfil de trabajador aún no fue aprobado o no está registrado.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/worker-login') }]
      );
    }
  };

  const loadWorkerData = async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setIsLoading(true);
    }
    try {
      const user = (await refreshWorkerAuthUser()) || getWorkerAuthUser();
      if (!user) { router.replace('/(auth)/worker-login'); return; }
      if (!isAdultConfirmed(user)) { router.replace({ pathname: AGE_GATE_ROUTE, params: { cuenta: 'trabajador' } }); return; }

      const workerByUid = await WorkerService.getWorkerById(user.id);
      const workerByEmail = !workerByUid && user.email
        ? await WorkerService.getWorkerByEmail(user.email)
        : null;
      const workerData = workerByUid || workerByEmail;

      const availMap: Record<string, 'available' | 'busy' | 'offline'> = {
        online: 'available', busy: 'busy', offline: 'offline', on_break: 'busy',
      };
      const clean = (v?: string | null) => (v ?? '').trim();
      const fallbackName = clean(user.email?.split('@')[0]) || 'Trabajador';

      if (workerData) {
        const normalized: WorkerData = {
          uid: user.id,
          workerId: workerData.id,
          name: clean(workerData.name) || fallbackName,
          email: clean(workerData.email) || user.email || '',
          phone: clean(workerData.phone),
          category: clean(workerData.category) || 'No registrado',
          document: clean(workerData.document) || undefined,
          status: workerData.status,
          rating: workerData.rating || 0,
          imageUrl: clean(workerData.imageUrl) || undefined,
          availability: availMap[workerData.availabilityStatus] || 'offline',
          esPro: workerData.esPro ?? false,
          proPlan: workerData.proPlan ?? null,
          proVenceEl: workerData.proVenceEl ?? null,
          visitasMes: workerData.visitasMes ?? 0,
          contactosMes: workerData.contactosMes ?? 0,
          rankingRubro: workerData.rankingRubro ?? null,
        };

        // Evita "degradar" el perfil si llegan datos vacíos desde backend.
        setWorker((prev) => ({
          ...prev,
          ...normalized,
          name: normalized.name || prev?.name || fallbackName,
          email: normalized.email || prev?.email || user.email || '',
          phone: normalized.phone || prev?.phone || '',
          category: normalized.category || prev?.category || 'No registrado',
          document: normalized.document || prev?.document,
          imageUrl: normalized.imageUrl || prev?.imageUrl,
          esPro: normalized.esPro ?? prev?.esPro ?? false,
          proPlan: normalized.proPlan ?? prev?.proPlan ?? null,
          proVenceEl: normalized.proVenceEl ?? prev?.proVenceEl ?? null,
          visitasMes: normalized.visitasMes ?? prev?.visitasMes ?? 0,
          contactosMes: normalized.contactosMes ?? prev?.contactosMes ?? 0,
          rankingRubro: normalized.rankingRubro ?? prev?.rankingRubro ?? null,
        }));
        setAvatarLoadError(false);
      } else {
        setWorker({
          uid: user.id,
          name: fallbackName,
          email: user.email || '',
          phone: '',
          category: 'Particular',
          status: 'pending',
          rating: 0,
          availability: 'offline',
          esPro: false,
          proPlan: null,
          proVenceEl: null,
          visitasMes: 0,
          contactosMes: 0,
          rankingRubro: null,
        });
      }

      // El perfil ya está listo: los puntos se completan después.
      if (!options?.silent) setIsLoading(false);
      const userPoints = await PointsService.processUserLogin(user.id);
      if (userPoints) {
        setPoints({ totalPoints: userPoints.totalPoints, currentStreak: userPoints.currentStreak });
      }
    } catch (error) {
      console.error('Error cargando datos del trabajador:', error);
    } finally {
      if (!options?.silent) {
        setIsLoading(false);
      }
    }
  };

  // Android: tras cada renovación Google actualiza la suscripción en Play pero no en Supabase.
  // Revalidamos con activar-pro al entrar al home y al volver la app (con throttle).
  useEffect(() => {
    if (!PREMIUM_ENABLED || Platform.OS !== 'android' || !worker?.workerId || isLoading) return;

    const wid = worker.workerId;
    if (prevPremiumWorkerId.current !== wid) {
      lastPremiumSyncAt.current = 0;
      prevPremiumWorkerId.current = wid;
    }

    const runSync = async () => {
      const now = Date.now();
      if (now - lastPremiumSyncAt.current < PREMIUM_SYNC_MIN_GAP_MS) return;
      lastPremiumSyncAt.current = now;
      const ok = await syncPremiumExpiryWithGooglePlay(wid);
      if (ok) await loadWorkerData({ silent: true });
    };

    void runSync();

    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'active') void runSync();
    });
    return () => sub.remove();
  }, [worker?.workerId, isLoading]);

  const performLogout = async () => {
    try {
      await AuthServiceFlutter.signOut();
      router.replace('/');
    } catch {
      Alert.alert('Error', 'No se pudo cerrar sesión');
    }
  };

  const handleLogout = async () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await performLogout();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutModal(false);
    }
  };

  const toggleAvailability = async () => {
    if (!worker?.workerId) {
      Alert.alert('Error', 'No se pudo identificar el perfil del trabajador para actualizar disponibilidad.');
      return;
    }

    if (worker.status !== 'approved') {
      Alert.alert(
        'Disponibilidad bloqueada',
        'Tu perfil aún no fue aprobado por administración. Cuando sea aprobado, podrás marcarte como disponible.'
      );
      return;
    }

    const newStatus = worker.availability === 'available' ? 'offline' : 'available';
    const statusMap: Record<string, string> = {
      available: AVAILABILITY_STATUS.ONLINE,
      busy: AVAILABILITY_STATUS.BUSY,
      offline: AVAILABILITY_STATUS.OFFLINE,
    };
    const ok = await WorkerAvailabilityService.updateWorkerAvailabilityStatus(
      worker.workerId, statusMap[newStatus]
    );
    if (ok) {
      setWorker({ ...worker, availability: newStatus });
      return;
    }

    Alert.alert('Error', 'No se pudo actualizar la disponibilidad del perfil.');
  };

  const availLabel = worker?.availability === 'available'
    ? 'Disponible'
    : worker?.availability === 'busy'
      ? 'Ocupado'
      : 'No disponible';
  const isConnected = worker?.availability === 'available';
  const canToggleAvailability = Boolean(worker?.workerId);
  const availColor = worker?.availability === 'available'
    ? '#10B981'
    : worker?.availability === 'busy'
      ? '#F59E0B'
      : '#6B7280';

  const scrollToPremium = () => {
    const y = Math.max(0, premiumSectionY - 12);
    scrollRef.current?.scrollTo({ y, animated: true });
  };

  const premiumActivo = worker
    ? workerPremiumVigente({
        esPro: worker.esPro,
        proVenceEl: worker.proVenceEl ?? null,
      })
    : false;

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF7A22" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F6F7F9" translucent />
      <LinearGradient colors={['#F6F7F9', '#EDF1F5']} style={styles.gradient}>
        <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.header}>
            <BackButton tone="light" onPress={() => router.replace('/')} />
            <Text style={styles.headerTitle}>Plataforma Trabajadores</Text>
            <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>Salir</Text>
            </TouchableOpacity>
          </View>

          {/* Worker Card */}
          <View style={styles.workerCard}>
            <View style={styles.workerCardRow}>
              {displayImageUrl(worker?.imageUrl) && !avatarLoadError ? (
                <Photo
                  source={displayImageUrl(worker?.imageUrl)}
                  style={styles.avatar}
                  onError={() => setAvatarLoadError(true)}
                />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Text style={styles.avatarText}>{worker?.name?.charAt(0).toUpperCase()}</Text>
                </View>
              )}
              <View style={styles.workerInfo}>
                <View style={styles.nameRow}>
                  <Text style={styles.workerName}>{worker?.name}</Text>
                  {premiumActivo && (
                    <View style={styles.premiumActivoBadge}>
                      <Text style={styles.premiumActivoBadgeText}><Icon name="star" size={12} color="#F59E0B" /> Premium</Text>
                    </View>
                  )}
                </View>
                <View style={[styles.statusBadge, { borderColor: availColor }]}>
                  <View style={[styles.statusDot, { backgroundColor: availColor }]} />
                  <Text style={[styles.statusText, { color: availColor }]}>{availLabel}</Text>
                </View>
              </View>
              <View style={styles.ratingBadge}>
                <Icon name="star" size={22} color="#F59E0B" />
                <Text style={styles.ratingValue}>{worker?.rating?.toFixed(1)}</Text>
              </View>
            </View>
          </View>

          {/* Points / Streak Card */}
          <View style={styles.pointsCard}>
            <View style={styles.pointsRow}>
              <View style={styles.pointsLeft}>
                <Text style={styles.pointsLabel}>Tus Puntos</Text>
                <Text style={styles.pointsNumber}>{points.totalPoints}</Text>
              </View>
              <View style={styles.pointsDivider} />
              <View style={styles.pointsRight}>
                <Icon name="fire" size={24} color="#C2410C" />
                <Text style={styles.streakLabel}>Racha</Text>
                <Text style={styles.streakNumber}>{points.currentStreak} días</Text>
              </View>
            </View>
          </View>

          {/* Accesos rápidos (incluye Premium) */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(worker)/edit-profile' as any)}
            >
              <View style={styles.actionIconContainer}>
                <Icon name="account-edit-outline" size={24} color="#C2410C" />
              </View>
              <Text style={styles.actionLabel} numberOfLines={2}>
                Editar Perfil
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/worker/categories' as any)}
            >
              <View style={styles.actionIconContainer}>
                <Icon name="briefcase-outline" size={24} color="#C2410C" />
              </View>
              <Text style={styles.actionLabel} numberOfLines={2}>
                Mis Rubros
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionCard} onPress={toggleAvailability}>
              <View style={styles.actionIconContainer}>
                <Icon name="calendar-sync-outline" size={24} color="#C2410C" />
              </View>
              <Text style={styles.actionLabel} numberOfLines={2}>
                Disponibilidad
              </Text>
            </TouchableOpacity>

            {PREMIUM_ENABLED && (<TouchableOpacity style={styles.actionCard} onPress={scrollToPremium} activeOpacity={0.85}>
              <View style={[styles.actionIconContainer, styles.actionIconPremium]}>
                <Icon name="star-outline" size={24} color="#C2410C" />
              </View>
              <Text style={[styles.actionLabel, styles.actionLabelPremium]} numberOfLines={2}>
                Premium
              </Text>
              {!premiumActivo && (
                <View style={styles.premiumNuevoBadge}>
                  <Text style={styles.premiumNuevoText}>Nuevo</Text>
                </View>
              )}
            </TouchableOpacity>)}
          </View>

          {/* Information Section */}
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>Información</Text>
            <View style={styles.infoRow}>
              <Icon name="tag-outline" size={20} color="#6B7280" style={styles.infoIcon} />
              <Text style={styles.infoLabel}>Categoría</Text>
              <Text style={styles.infoValue}>{worker?.category}</Text>
            </View>
            <View style={styles.infoRow}>
              <Icon name="phone-outline" size={20} color="#6B7280" style={styles.infoIcon} />
              <Text style={styles.infoLabel}>Teléfono</Text>
              <Text style={styles.infoValue}>{worker?.phone || 'No registrado'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Icon name="card-account-details-outline" size={20} color="#6B7280" style={styles.infoIcon} />
              <Text style={styles.infoLabel}>Documento</Text>
              <Text style={styles.infoValue}>{worker?.document || 'No registrado'}</Text>
            </View>
          </View>

          {PREMIUM_ENABLED && worker?.workerId ? (
            <View
              style={styles.premiumWrapper}
              onLayout={(e) => setPremiumSectionY(e.nativeEvent.layout.y)}
            >
              <SeccionPremium
                workerId={worker.workerId}
                esPro={worker.esPro ?? false}
                proPlan={worker.proPlan}
                proVenceEl={worker.proVenceEl ?? null}
                onActualizar={loadWorkerData}
              />
            </View>
          ) : null}

          <HelpButton label="Ayuda, seguridad y cuenta" onPress={() => router.push('/seguridad')} style={styles.safetyLink} />

          <View style={{ height: 88 + insets.bottom }} />
        </ScrollView>
      </LinearGradient>

      <Modal
        transparent
        visible={showLogoutModal}
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cerrar sesión</Text>
            <Text style={styles.modalMessage}>¿Estás seguro que deseas cerrar sesión?</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setShowLogoutModal(false)}
                disabled={isLoggingOut}
              >
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalConfirmButton]}
                onPress={confirmLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>Cerrar sesión</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom availability bar — padding inferior = barra de navegación / gestos del sistema */}
      <View
        style={[
          styles.bottomBar,
          { borderColor: isConnected ? '#10B981' : '#F59E0B' },
          { paddingBottom: 14 + insets.bottom },
        ]}
      >
        <Text style={[styles.bottomBarText, { color: isConnected ? '#047857' : '#B45309' }]}>
          {isConnected ? 'Ahora estás disponible' : 'Estás desconectado'}
        </Text>
        <Text style={styles.bottomBarSubtext}>
          {isConnected
            ? 'Podés pausar tu perfil cuando quieras.'
            : 'Tocá el botón para conectarte y aparecer en búsquedas.'}
        </Text>

        <TouchableOpacity
          style={[
            styles.bottomBarAction,
            isConnected ? styles.bottomBarActionDisconnect : styles.bottomBarActionConnect,
            !canToggleAvailability && styles.bottomBarActionDisabled,
          ]}
          onPress={toggleAvailability}
          disabled={!canToggleAvailability}
        >
          <Text style={styles.bottomBarActionText}>
            {isConnected ? 'Desconectarme' : 'Conectarme'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F7F9' },
  gradient: { flex: 1 },
  safetyLink: { minHeight: 48, marginHorizontal: 16, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F6F7F9' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    gap: 12, paddingHorizontal: 16, paddingTop: 50, paddingBottom: 20,
  },
  headerTitle: { flex: 1, fontSize: 20, fontWeight: '700', color: '#111827' },
  logoutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },

  // Worker card
  workerCard: {
    backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 20, padding: 16,
    marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  workerCardRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 30, marginRight: 14 },
  avatarPlaceholder: { backgroundColor: '#FFF0E6', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 24, fontWeight: 'bold', color: '#FF7A22' },
  workerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  workerName: { fontSize: 18, fontWeight: 'bold', color: '#1F2937' },
  premiumActivoBadge: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  premiumActivoBadgeText: { fontSize: 10, fontWeight: '700', color: '#C2410C' },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  statusText: { fontSize: 13, fontWeight: '600' },
  ratingBadge: { alignItems: 'center' },
  ratingValue: { fontSize: 14, fontWeight: '600', color: '#F59E0B' },

  // Points card
  pointsCard: {
    marginHorizontal: 16,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  pointsRow: { flexDirection: 'row', alignItems: 'center' },
  pointsLeft: { flex: 1 },
  pointsLabel: { fontSize: 14, color: '#6B7280', marginBottom: 4 },
  pointsNumber: { fontSize: 36, fontWeight: 'bold', color: '#1F2937' },
  pointsDivider: { width: 1, height: 50, backgroundColor: '#E5E7EB', marginHorizontal: 20 },
  pointsRight: { flex: 1, alignItems: 'flex-end' },
  streakLabel: { fontSize: 14, color: '#6B7280' },
  streakNumber: { fontSize: 22, fontWeight: 'bold', color: '#1F2937' },

  // Action buttons row (4 accesos)
  actionsRow: {
    flexDirection: 'row',
    marginHorizontal: 12,
    gap: 6,
    marginBottom: 16,
  },
  actionCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  actionIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF0E6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  actionIconPremium: { backgroundColor: '#FFF7ED' },
  actionLabel: { fontSize: 10, fontWeight: '600', color: '#1F2937', textAlign: 'center' },
  actionLabelPremium: { color: '#C2410C' },
  premiumNuevoBadge: {
    marginTop: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  premiumNuevoText: { fontSize: 8, fontWeight: '700', color: '#92400E' },
  premiumWrapper: { marginHorizontal: 16 },

  // Info card
  infoCard: {
    backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: '#E5E7EB', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  infoTitle: { fontSize: 18, fontWeight: 'bold', color: '#1F2937', marginBottom: 16 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  infoIcon: { marginRight: 10, width: 24 },
  infoLabel: { flex: 1, fontSize: 15, color: '#6B7280' },
  infoValue: { fontSize: 15, fontWeight: '500', color: '#1F2937' },

  // Bottom bar
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 14,
    alignItems: 'center',
    paddingHorizontal: 16,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    shadowColor: '#111827', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 5,
  },
  bottomBarText: { fontSize: 14, fontWeight: '700' },
  bottomBarSubtext: {
    marginTop: 4,
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
  },
  bottomBarAction: {
    marginTop: 10,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    minWidth: 180,
    alignItems: 'center',
  },
  bottomBarActionConnect: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  bottomBarActionDisconnect: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  bottomBarActionDisabled: {
    backgroundColor: '#D1D5DB',
    borderColor: '#D1D5DB',
  },
  bottomBarActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 15,
    color: '#4B5563',
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalCancelButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D1D5DB',
  },
  modalConfirmButton: {
    backgroundColor: '#FF7A22',
    borderColor: '#FF7A22',
    minWidth: 120,
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '600',
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default HomeWorkerScreen;
