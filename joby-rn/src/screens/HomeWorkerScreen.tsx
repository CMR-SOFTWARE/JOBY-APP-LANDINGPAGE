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
import { ActionButton } from '../components/ui/ActionButton';
import { FONT } from '../constants/design';
import { haptics } from '../utils/haptics';
import { LiveDot } from '../components/ui/LiveDot';
import { Rating } from '../components/ui/Rating';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Sheet } from '../components/ui/Sheet';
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
  const [points, setPoints] = useState<PointsData | null>(null);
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
      if (userPoints?.totalPoints) {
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
      haptics.success();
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
        <ActivityIndicator size="large" color="#C2410C" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#F8F6F4" translucent />
      <LinearGradient colors={['#F8F6F4', '#F8F6F4']} style={styles.gradient}>
        <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <ScreenHeader
            title="Mi panel"
            onBack={() => router.replace('/')}
            style={styles.header}
            right={
              <PressableScale onPress={handleLogout} style={styles.logoutBtn}>
                <Text style={styles.logoutText}>Salir</Text>
              </PressableScale>
            }
          />

          <View style={styles.column}>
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
                  <LiveDot color={availColor} live={isConnected} />
                  <Text style={[styles.statusText, { color: availColor }]}>{availLabel}</Text>
                </View>
              </View>
              <Rating value={worker?.rating ?? 0} empty="Sin opiniones" />
            </View>
          </View>

          {points ? (
          <View style={styles.pointsCard}>
            <View style={styles.pointsRow}>
              <View style={styles.pointsLeft}>
                <Text style={styles.pointsLabel}>Tus puntos</Text>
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
          ) : null}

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
                Editar perfil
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
                Mis rubros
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
          </View>
        </ScrollView>
      </LinearGradient>

      <Sheet
        visible={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        icon="logout"
        title="Cerrar sesión"
        text="Vas a tener que ingresar de nuevo para ver tu panel."
      >
        <ActionButton label={isLoggingOut ? 'Cerrando...' : 'Cerrar sesión'} loading={isLoggingOut} onPress={confirmLogout} />
        <ActionButton label="Cancelar" variant="plain" disabled={isLoggingOut} onPress={() => setShowLogoutModal(false)} />
      </Sheet>

      {/* Bottom availability bar — padding inferior = barra de navegación / gestos del sistema */}
      <View
        style={[
          styles.bottomBar,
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

        <ActionButton
          label={isConnected ? 'Desconectarme' : 'Conectarme'}
          variant={isConnected ? 'secondary' : 'primary'}
          disabled={!canToggleAvailability}
          onPress={toggleAvailability}
          style={styles.bottomBarAction}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F6F4' },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  gradient: { flex: 1 },
  safetyLink: { minHeight: 48, marginHorizontal: 16, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F6F4' },
  header: { paddingBottom: 64, marginBottom: -44 },
  logoutBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(28,20,16,0.22)' },
  logoutText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },

  // Worker card
  workerCard: {
    backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 20, padding: 16,
    marginBottom: 12, borderWidth: 1, borderColor: '#EAE5E1', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  workerCardRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 20, marginRight: 14 },
  avatarPlaceholder: { backgroundColor: '#FFF1E7', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 24, fontWeight: 'bold', color: '#C2410C' },
  workerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  workerName: { fontSize: 18, fontFamily: FONT.bold, color: '#1F2937' },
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
  statusText: { fontSize: 13, fontWeight: '600' },

  // Points card
  pointsCard: {
    marginHorizontal: 16,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAE5E1',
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
  pointsDivider: { width: 1, height: 50, backgroundColor: '#EAE5E1', marginHorizontal: 20 },
  pointsRight: { flex: 1, alignItems: 'flex-end' },
  streakLabel: { fontSize: 14, color: '#6B7280' },
  streakNumber: { fontSize: 22, fontWeight: 'bold', color: '#1F2937' },

  // Action buttons row (4 accesos)
  actionsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    gap: 10,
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
    borderColor: '#EAE5E1',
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
    backgroundColor: '#FFF1E7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  actionIconPremium: { backgroundColor: '#FFF7ED' },
  actionLabel: { fontSize: 12, fontWeight: '600', color: '#1F2937', textAlign: 'center' },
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
    borderWidth: 1, borderColor: '#EAE5E1', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  infoTitle: { fontSize: 18, fontFamily: FONT.bold, color: '#1F2937', marginBottom: 16 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  infoIcon: { marginRight: 10, width: 24 },
  infoLabel: { flex: 1, fontSize: 15, color: '#6B7280' },
  infoValue: { fontSize: 15, fontWeight: '500', color: '#1F2937' },

  // Bottom bar
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EAE5E1',
    paddingTop: 14,
    alignItems: 'center',
    paddingHorizontal: 16,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    shadowColor: '#111827', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 5,
  },
  bottomBarText: { fontSize: 16, fontWeight: '700' },
  bottomBarSubtext: {
    marginTop: 4,
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  bottomBarAction: { marginTop: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },

});

export default HomeWorkerScreen;
