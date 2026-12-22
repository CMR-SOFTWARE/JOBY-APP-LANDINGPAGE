import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Alert,
  Image,
  TextInput,
  Modal,
  Switch,
  ActivityIndicator,
  FlatList,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getAuthUser, refreshAuthUser } from '../auth/session';
import { supabase } from '../config/supabase';
import AuthServiceFlutter from '../services/authServiceFlutter';
import { WorkerModel } from '../models/WorkerModel';
import { AreaModel } from '../models/AreaModel';
import { AdvertisementModel } from '../models/AdvertisementModel';
import { JobModel } from '../models/JobModel';
import { PointsModel } from '../models/PointsModel';
import { WorkerService } from '../services/workerService';
import { AreaService } from '../services/areaService';
import { AdvertisementService } from '../services/advertisementService';
import { JobService } from '../services/jobService';
import { PointsService } from '../services/pointsService';
import { displayImageUrl } from '../utils/displayImageUrl';
import { pickAndUploadAdImage } from '../services/storageServiceFlutter';
import { SUPPORT_PHONE } from '../constants/contact';
import { COLORS } from '../utils/constants';
import { NotificationService } from '../services/notificationService';
import { getClientNames, listMinorClients, setClientMinor, type DisabledClient } from '../services/adminService';
import { BackButton } from '../components/ui/BackButton';
import { Icon } from '../components/ui/Icon';
import { listReports, setReportStatus, type Report } from '../services/safetyService';
import { MinorBadge, MinorsPanel, type Minor } from './admin/MinorsPanel';
import { ReportsPanel } from './admin/ReportsPanel';
import { webPath } from '../utils/webPath';

const TABS = ['Solicitudes', 'Reportes', 'Menores', 'Trabajos', 'Trabajadores', 'Servicios', 'Publicidades', 'Ubicación', 'Puntos'];

const HomeAdminScreen: React.FC = () => {
  const router = useRouter();
  const [selectedTab, setSelectedTab] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  /** Fallo al cargar listado admin (Edge Function `admin-workers`); evita confundir con “no hay datos”. */
  const [workersListError, setWorkersListError] = useState<string | null>(null);

  // Data
  const [pendingWorkers, setPendingWorkers] = useState<WorkerModel[]>([]);
  const [allWorkers, setAllWorkers] = useState<WorkerModel[]>([]);
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [ads, setAds] = useState<AdvertisementModel[]>([]);
  const [jobs, setJobs] = useState<JobModel[]>([]);
  const [pointsRanking, setPointsRanking] = useState<PointsModel[]>([]);
  const [pointsStats, setPointsStats] = useState<Record<string, any>>({});
  const [rankingType, setRankingType] = useState<'points' | 'streak'>('points');
  /** Nombres pedidos al servidor; null hasta que responde. */
  const [clientNames, setClientNames] = useState<Record<string, string> | null>(null);

  const [reports, setReports] = useState<Report[] | null>(null);
  const [reportsError, setReportsError] = useState<string | null>(null);

  const [minorClients, setMinorClients] = useState<DisabledClient[]>([]);
  const [minorsError, setMinorsError] = useState<string | null>(null);

  // Filters (Trabajadores tab)
  const [searchText, setSearchText] = useState('');
  const [filterStatus, setFilterStatus] = useState('Todos');

  // Modal
  const [selectedWorker, setSelectedWorker] = useState<WorkerModel | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editProvince, setEditProvince] = useState('');
  const [editAreaIds, setEditAreaIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isWorkerImageError, setIsWorkerImageError] = useState(false);
  const [showAreaModal, setShowAreaModal] = useState(false);
  const [editingArea, setEditingArea] = useState<AreaModel | null>(null);
  const [areaNameInput, setAreaNameInput] = useState('');
  const [areaDescriptionInput, setAreaDescriptionInput] = useState('');
  const [isSavingArea, setIsSavingArea] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [editingAd, setEditingAd] = useState<AdvertisementModel | null>(null);
  const [adNameInput, setAdNameInput] = useState('');
  const [adImageUrlInput, setAdImageUrlInput] = useState('');
  const [adPhoneInput, setAdPhoneInput] = useState('');
  const [adLinkInput, setAdLinkInput] = useState('');
  const [isSavingAd, setIsSavingAd] = useState(false);
  const [isUploadingAdImage, setIsUploadingAdImage] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [actionTitle, setActionTitle] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionConfirmText, setActionConfirmText] = useState('Confirmar');
  const [actionConfirmKind, setActionConfirmKind] = useState<'default' | 'danger'>('default');
  const [actionHandler, setActionHandler] = useState<(() => Promise<void> | void) | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [infoTitle, setInfoTitle] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const notify = (title: string, message: string) => {
    setInfoTitle(title);
    setInfoMessage(message);
    setShowInfoModal(true);
  };

  const confirmAction = (
    title: string,
    message: string,
    onConfirm: () => Promise<void> | void,
    options?: { confirmText?: string; kind?: 'default' | 'danger' }
  ) => {
    setActionTitle(title);
    setActionMessage(message);
    setActionConfirmText(options?.confirmText ?? 'Confirmar');
    setActionConfirmKind(options?.kind ?? 'default');
    setActionHandler(() => onConfirm);
    setShowActionModal(true);
  };

  const safeNavigate = (path: string) => {
    if (Platform.OS === 'web') {
      try {
        router.replace(path as any);
      } catch {
        (window as any).location.href = webPath(path);
      }
      // Fallback web: algunos estados no disparan replace correctamente.
      setTimeout(() => {
        if (typeof window !== 'undefined' && window.location.pathname !== webPath(path)) {
          (window as any).location.href = webPath(path);
        }
      }, 1200);
      return;
    }
    router.replace(path as any);
  };

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;

    (async () => {
      await refreshAuthUser();
      const hasAccess = await AuthServiceFlutter.checkAdminAccess();
      if (!hasAccess) {
        if (!cancelled) {
          Alert.alert('Acceso Denegado', 'No tienes permisos de administrador', [
            { text: 'OK', onPress: () => router.replace('/client/home') },
          ]);
        }
        return;
      }
      if (!cancelled) unsub = loadAllData();
    })();

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  /** Personas de Trabajos y Puntos que no están en la lista de trabajadores: hay que pedir su nombre. */
  const unknownIdsKey = React.useMemo(() => {
    const known = new Set(allWorkers.flatMap((w) => [w.id, w.uid]));
    const ids = [...pointsRanking.map((p) => p.userId), ...jobs.flatMap((j) => [j.workerId, j.userId])];
    return Array.from(new Set(ids.filter((id) => id && !known.has(id)))).sort().join('|');
  }, [pointsRanking, jobs, allWorkers]);

  useEffect(() => {
    // Sin la lista de trabajadores no se sabe a quién le falta el nombre.
    if (isLoading || !unknownIdsKey) return;
    let cancelled = false;
    getClientNames(unknownIdsKey.split('|'))
      .then((names) => !cancelled && setClientNames(names))
      .catch((e) => console.error('[Admin] nombres:', e));
    return () => {
      cancelled = true;
    };
  }, [unknownIdsKey, isLoading]);

  const loadMinorClients = async () => {
    try {
      setMinorClients(await listMinorClients());
      setMinorsError(null);
    } catch (e) {
      console.error('[Admin] menores:', e);
      setMinorsError('No se pudo cargar la lista de clientes deshabilitados.');
    }
  };

  const minors: Minor[] = [
    ...allWorkers.filter((w) => w.isMinor).map((w) => ({ id: w.id, name: w.name || 'Sin nombre', detail: w.email, kind: 'Trabajador' as const })),
    ...minorClients.map((m) => ({ id: m.id, name: m.display_name || m.email || 'Sin nombre', detail: m.display_name ? m.email ?? '' : '', kind: 'Cliente' as const })),
  ];
  const isMinor = (id: string) =>
    minorClients.some((m) => m.id === id) || allWorkers.some((w) => w.isMinor && (w.id === id || w.uid === id));

  /** Sirve para trabajadores y clientes: cada uno se guarda en su base. */
  const askSetMinor = (id: string, name: string, minor: boolean) => {
    const worker = allWorkers.find((w) => w.id === id || w.uid === id);
    confirmAction(
      minor ? 'Deshabilitar por menor de edad' : 'Volver a habilitar',
      minor
        ? `${name} no va a poder ingresar ni va a aparecer en las búsquedas.`
        : `${name} va a poder ingresar y se le va a pedir la edad.${worker ? ' Queda pendiente hasta que lo apruebes.' : ''}`,
      async () => {
        try {
          if (worker) {
            await WorkerService.setWorkerMinor(worker, minor);
            const status = minor ? 'rejected' : 'pending';
            setAllWorkers((prev) => prev.map((w) => (w.id === worker.id ? { ...w, isMinor: minor, status } : w)));
            setPendingWorkers((prev) => [
              ...(minor ? [] : [{ ...worker, isMinor: false, status: 'pending' as const }]),
              ...prev.filter((w) => w.id !== worker.id),
            ]);
            setShowDetailModal(false);
          } else {
            await setClientMinor(id, minor);
            await loadMinorClients();
          }
          notify('Listo', minor ? `${name} quedó deshabilitado por menor de edad.` : `${name} está habilitado de nuevo.`);
        } catch (e) {
          console.error('[Admin] menor:', e);
          notify('Error', 'No se pudo guardar el cambio. Probá de nuevo.');
        }
      },
      { confirmText: minor ? 'Deshabilitar' : 'Habilitar', kind: minor ? 'danger' : 'default' }
    );
  };

  const loadReports = async () => {
    try {
      setReports(await listReports());
      setReportsError(null);
    } catch (e: any) {
      setReportsError(e?.message || 'No se pudieron cargar los reportes');
    }
  };

  const handleReportStatus = async (report: Report, status: Report['status']) => {
    try {
      await setReportStatus(report.id, status);
      setReports((prev) => prev && prev.map((r) => (r.id === report.id ? { ...r, status } : r)));
    } catch (e: any) {
      notify('Error', e?.message || 'No se pudo actualizar el reporte');
    }
  };

  const reportedWorkerOpener = (report: Report) => {
    const id = report.reported_worker_id;
    const worker = id ? allWorkers.find((w) => w.id === id || w.uid === id) : undefined;
    return worker && (() => showWorkerDetail(worker));
  };

  const newReports = (reports ?? []).filter((r) => r.status === 'nuevo').length;

  const loadAllData = () => {
    setIsLoading(true);
    setWorkersListError(null);
    void loadReports();
    void loadMinorClients();
    // Solicitudes pendientes
    const unsub1 = WorkerService.getRegistrationRequests((w) => setPendingWorkers(w));
    // Todos los trabajadores
    const unsub2 = WorkerService.getAllWorkersForAdmin(
      (w) => {
        setAllWorkers(w);
        setIsLoading(false);
      },
      (err) => {
        if (err) setWorkersListError(err);
        else setWorkersListError(null);
      }
    );
    // Áreas
    const unsub3 = AreaService.getAreas((a) => setAreas(a));
    // Publicidades
    const unsub4 = AdvertisementService.getAdvertisements((a) => setAds(a));
    // Jobs
    const unsub5 = JobService.getJobs((j) => setJobs(j));
    // Points ranking
    const unsub6 = PointsService.getUsersRanking(50, (p) => setPointsRanking(p));
    // Points stats
    PointsService.getGeneralStats().then((s) => setPointsStats(s));

    return () => { unsub1(); unsub2(); unsub3(); unsub4(); unsub5(); unsub6(); };
  };

  const handleLogout = () => {
    confirmAction('Cerrar Sesión', '¿Estás seguro?', async () => {
      try {
        await AuthServiceFlutter.signOut();
        safeNavigate('/');
      } catch (e: any) {
        notify('Error', e?.message || 'No se pudo cerrar la sesión');
      }
    }, { confirmText: 'Salir', kind: 'danger' });
  };

  const applyWorkerStatusLocally = (workerId: string, status: WorkerModel['status']) => {
    setAllWorkers((prev) =>
      prev.map((item) => (item.id === workerId ? { ...item, status } : item))
    );
    if (status === 'pending') {
      const worker = allWorkers.find((w) => w.id === workerId);
      if (worker) {
        setPendingWorkers((prev) =>
          prev.some((p) => p.id === workerId) ? prev : [{ ...worker, status: 'pending' }, ...prev]
        );
      }
    } else {
      setPendingWorkers((prev) => prev.filter((item) => item.id !== workerId));
    }
    setSelectedWorker((prev) => (prev && prev.id === workerId ? { ...prev, status } : prev));
  };

  const handleSetPending = async (w: WorkerModel) => {
    try {
      const uid = getAuthUser()?.id || '';
      await WorkerService.updateWorkerStatus(w.id, 'pending', uid);
      applyWorkerStatusLocally(w.id, 'pending');
      notify('Actualizado', `${w.name} volvió a estado pendiente`);
    } catch (e: any) {
      notify('Error', e?.message || 'No se pudo cambiar a pendiente');
    }
  };

  const openJobyWhatsAppNotice = async (
    worker: WorkerModel,
    kind: 'approved' | 'rejected',
    reason?: string
  ): Promise<string> => {
    if (!worker.phone?.trim()) {
      return ' Sin teléfono registrado, no se pudo abrir WhatsApp.';
    }
    const opened =
      kind === 'approved'
        ? await NotificationService.sendApprovalNotification(worker)
        : await NotificationService.sendRejectionNotification(worker, reason ?? 'Rechazado por admin');
    return opened
      ? ` Se abrió WhatsApp con el mensaje. Envialo desde el número de Joby: ${SUPPORT_PHONE}.`
      : ' No se pudo abrir WhatsApp (¿está instalado?).';
  };

  const handleApprove = async (w: WorkerModel) => {
    try {
      const uid = getAuthUser()?.id || '';
      await WorkerService.approveRequest(w.id, uid);
      applyWorkerStatusLocally(w.id, 'approved');
      const waNote = await openJobyWhatsAppNotice(w, 'approved');
      notify('Aprobado', `${w.name} fue aprobado.${waNote}`);
    } catch (e: any) {
      notify('Error', e?.message || 'No se pudo aprobar al trabajador');
    }
  };

  const handleReject = async (w: WorkerModel) => {
    const reason = 'Rechazado por admin';
    try {
      const uid = getAuthUser()?.id || '';
      await WorkerService.rejectRequest(w.id, uid, reason);
      applyWorkerStatusLocally(w.id, 'rejected');
      const waNote = await openJobyWhatsAppNotice(w, 'rejected', reason);
      notify('Rechazado', `${w.name} fue rechazado.${waNote}`);
    } catch (e: any) {
      notify('Error', e?.message || 'No se pudo rechazar al trabajador');
    }
  };

  const handleDeleteWorker = (w: WorkerModel) => {
    confirmAction('Eliminar', `¿Eliminar a ${w.name}?`, async () => {
      try {
        await WorkerService.deleteWorker(w.id, w.uid);
        setAllWorkers((prev) => prev.filter((item) => item.id !== w.id && item.uid !== w.uid));
        setPendingWorkers((prev) => prev.filter((item) => item.id !== w.id && item.uid !== w.uid));
        if (selectedWorker?.id === w.id) {
          setShowDetailModal(false);
          setSelectedWorker(null);
        }
        notify('Eliminado', `${w.name} fue eliminado correctamente`);
      } catch (e: any) {
        notify('Error', e?.message || 'No se pudo eliminar el trabajador');
      }
    }, { confirmText: 'Eliminar', kind: 'danger' });
  };

  const handleDeleteArea = (a: AreaModel) => {
    Alert.alert('Eliminar', `¿Eliminar área ${a.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => void AreaService.deleteArea(a.id).catch(() => notify('Error', 'No se pudo eliminar el rubro')) },
    ]);
  };

  const openAddAreaModal = () => {
    setEditingArea(null);
    setAreaNameInput('');
    setAreaDescriptionInput('');
    setShowAreaModal(true);
  };

  const openEditAreaModal = (a: AreaModel) => {
    setEditingArea(a);
    setAreaNameInput(a.name || '');
    setAreaDescriptionInput(a.description || '');
    setShowAreaModal(true);
  };

  const handleSaveArea = async () => {
    const name = areaNameInput.trim();
    const description = areaDescriptionInput.trim();

    if (!name) {
      Alert.alert('Campo requerido', 'Ingresá el nombre del rubro');
      return;
    }

    setIsSavingArea(true);
    try {
      if (editingArea) {
        await AreaService.updateArea({
          ...editingArea,
          name,
          description,
        });
        Alert.alert('Actualizado', 'Rubro actualizado correctamente');
      } else {
        await AreaService.addArea({
          id: '',
          name,
          description,
          icon: '',
        });
        Alert.alert('Creado', 'Rubro agregado correctamente');
      }
      setShowAreaModal(false);
      setEditingArea(null);
      setAreaNameInput('');
      setAreaDescriptionInput('');
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar el rubro');
    } finally {
      setIsSavingArea(false);
    }
  };

  const handleDeleteAd = (ad: AdvertisementModel) => {
    Alert.alert('Eliminar', `¿Eliminar ${ad.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => void AdvertisementService.deleteAdvertisement(ad.id).catch(() => notify('Error', 'No se pudo eliminar la publicidad')) },
    ]);
  };

  const openAddAdModal = () => {
    setEditingAd(null);
    setAdNameInput('');
    setAdImageUrlInput('');
    setAdPhoneInput('');
    setAdLinkInput('');
    setShowAdModal(true);
  };

  const openEditAdModal = (ad: AdvertisementModel) => {
    setEditingAd(ad);
    setAdNameInput(ad.name || '');
    setAdImageUrlInput(ad.imageUrl || '');
    setAdPhoneInput(ad.phoneNumber || '');
    setAdLinkInput(ad.link || '');
    setShowAdModal(true);
  };

  const handlePickAdImage = async () => {
    setIsUploadingAdImage(true);
    try {
      // El carrusel de la app muestra los banners en 2:1.
      const url = await pickAndUploadAdImage([2, 1]);
      // La vista previa del formulario ya muestra que se subió.
      if (url) setAdImageUrlInput(url);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'No se pudo subir la imagen');
    } finally {
      setIsUploadingAdImage(false);
    }
  };

  const handleSaveAd = async () => {
    const name = adNameInput.trim();
    const imageUrl = adImageUrlInput.trim();

    if (!name) {
      Alert.alert('Campo requerido', 'Ingresá el nombre de la publicidad');
      return;
    }
    if (!imageUrl) {
      Alert.alert('Falta la imagen', 'Subí una imagen para la publicidad');
      return;
    }
    const contact = { phoneNumber: adPhoneInput.trim() || undefined, link: adLinkInput.trim() || undefined };

    setIsSavingAd(true);
    try {
      if (editingAd) {
        await AdvertisementService.updateAdvertisement(editingAd.id, {
          ...editingAd,
          name,
          imageUrl,
          ...contact,
        });
        Alert.alert('Actualizado', 'Publicidad actualizada correctamente');
      } else {
        await AdvertisementService.addAdvertisement({
          id: '',
          name,
          imageUrl,
          isAvailable: true,
          isExternalUrl: false,
          ...contact,
        });
        Alert.alert('Creada', 'Publicidad agregada correctamente');
      }

      setShowAdModal(false);
      setEditingAd(null);
      setAdNameInput('');
      setAdImageUrlInput('');
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar la publicidad');
    } finally {
      setIsSavingAd(false);
    }
  };

  const showWorkerDetail = (w: WorkerModel) => {
    setSelectedWorker(w);
    setIsWorkerImageError(false);
    setIsEditMode(false);
    setEditName(w.name || '');
    setEditPhone(w.phone || '');
    setEditCategory(w.category || '');
    setEditDescription(w.description || '');
    setEditCity(w.city || '');
    setEditProvince(w.province || '');
    setEditAreaIds(w.areaIds ?? []);
    setShowDetailModal(true);
  };

  const handleSaveWorkerEdit = async () => {
    if (!selectedWorker) return;
    setIsSaving(true);
    try {
      const updated: WorkerModel = {
        ...selectedWorker,
        name: editName,
        phone: editPhone,
        category: editCategory,
        description: editDescription,
        city: editCity,
        province: editProvince,
        areaIds: editAreaIds,
      };
      await WorkerService.updateWorkerAsAdmin(selectedWorker.id, updated);
      setSelectedWorker(updated);
      setIsEditMode(false);
      Alert.alert('Guardado', 'Datos del trabajador actualizados correctamente');
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar los cambios');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkApproveAndAssign = () => {
    const sinRubros = allWorkers.filter((w) => !w.areaIds?.length && !w.isMinor);
    if (sinRubros.length === 0) {
      notify('Sin pendientes', 'Todos los trabajadores ya tienen rubros asignados.');
      return;
    }
    if (areas.length === 0) {
      notify('Sin rubros', 'No hay rubros creados. Creá al menos uno en la pestaña Servicios primero.');
      return;
    }
    confirmAction(
      'Asignar todos los rubros',
      `${sinRubros.length} trabajador${sinRubros.length !== 1 ? 'es' : ''} sin rubros asignados.\n\n¿Asignarles TODOS los rubros existentes y marcarlos como aprobados?`,
      async () => {
        const allAreaIds = areas.map((a) => a.id);
        const adminId = getAuthUser()?.id || '';
        let ok = 0;
        let fail = 0;
        await Promise.all(
          sinRubros.map(async (w) => {
            try {
              const updated: WorkerModel = { ...w, areaIds: allAreaIds, status: 'approved' };
              await WorkerService.updateWorkerAsAdmin(w.id, updated);
              if (w.status !== 'approved') {
                await WorkerService.approveRequest(w.id, adminId);
                await NotificationService.sendApprovalNotification(w);
              }
              ok++;
            } catch {
              fail++;
            }
          })
        );
        notify(
          'Listo',
          `${ok} trabajador${ok !== 1 ? 'es' : ''} actualizados${fail > 0 ? `. ${fail} no se pudieron actualizar.` : '.'}`
        );
      },
      { confirmText: 'Asignar todo', kind: 'default' }
    );
  };

  // Filtered workers for Trabajadores tab
  const filteredWorkers = allWorkers.filter((w) => {
    const matchSearch = `${w.name ?? ''} ${w.ownerName ?? ''}`.toLowerCase().includes(searchText.toLowerCase());
    const matchStatus = filterStatus === 'Todos' || w.status === filterStatus.toLowerCase();
    return matchSearch && matchStatus;
  });

  const getPersonName = (id: string): string => {
    const worker = allWorkers.find((w) => w.id === id || w.uid === id);
    if (worker?.name?.trim()) return worker.name.trim();
    const entry = pointsRanking.find((p) => p.userId === id);
    const name = clientNames?.[id] || entry?.displayName || entry?.name || entry?.email;
    if (name) return name;
    // Solo se afirma que no existe si las dos bases respondieron.
    const status = clientNames && !workersListError ? 'Cuenta eliminada' : 'Nombre no disponible';
    return `${status} (${id.slice(0, 6) || 'sin código'})`;
  };

  // --- TAB RENDERERS ---

  const renderSolicitudes = () => (
    <ScrollView style={s.tabContent}>
      {pendingWorkers.length === 0 && !workersListError ? (
        <Text style={s.emptyText}>No hay solicitudes pendientes</Text>
      ) : null}
      {pendingWorkers.length > 0 ? (
        pendingWorkers.map((w) => (
          <TouchableOpacity key={w.id} style={s.card} onPress={() => showWorkerDetail(w)}>
            <View style={s.cardRow}>
              {w.imageUrl ? (
                <Image source={{ uri: w.imageUrl }} style={s.cardAvatar} />
              ) : (
                <View style={[s.cardAvatar, s.cardAvatarPlaceholder]}>
                  <Text style={s.cardAvatarText}>{w.name?.charAt(0)}</Text>
                </View>
              )}
              <View style={s.cardInfo}>
                <Text style={s.cardName}>{w.name}</Text>
                {w.ownerName ? <Text style={s.cardSub}>Registrado por: {w.ownerName}</Text> : null}
                <Text style={s.cardSub}>Categoría: {w.category}</Text>
                <Text style={s.cardSub}>Teléfono: {w.phone}</Text>
                <Text style={s.cardSub}>Email: {w.email}</Text>
              </View>
              <View style={s.cardActions}>
                <TouchableOpacity style={s.approveBtn} onPress={() => handleApprove(w)} accessibilityRole="button" accessibilityLabel="Aprobar">
                  <Icon name="check" size={22} color="#047857" />
                </TouchableOpacity>
                <TouchableOpacity style={s.rejectBtn} onPress={() => handleReject(w)} accessibilityRole="button" accessibilityLabel="Rechazar">
                  <Icon name="close" size={22} color="#B91C1C" />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        ))
      ) : null}
    </ScrollView>
  );

  const renderTrabajos = () => (
    <ScrollView style={s.tabContent}>
      {jobs.length === 0 ? (
        <Text style={s.emptyText}>No hay trabajos registrados</Text>
      ) : (
        jobs.map((j) => (
          <View key={j.id} style={s.card}>
            <View style={s.cardRow}>
              <View style={s.cardInfo}>
                <Text style={[s.cardName, isMinor(j.workerId) && s.minorName]}>{getPersonName(j.workerId)}</Text>
                {isMinor(j.workerId) ? <MinorBadge /> : null}
                {j.userId ? <Text style={[s.cardSub, isMinor(j.userId) && s.minorName]}>Cliente: {getPersonName(j.userId)}</Text> : null}
                {j.userId && isMinor(j.userId) ? <MinorBadge /> : null}
                <Text style={s.cardSub}>Estado: {j.done ? 'Realizado' : 'No realizado'}</Text>
                <Text style={s.cardSub}>Fecha: {j.createdAt.toLocaleDateString()} {j.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
              <Icon name={j.done ? 'check-circle-outline' : 'clock-outline'} size={26} color={j.done ? '#047857' : '#B45309'} />
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );

  const renderTrabajadores = () => {
    const sinRubros = allWorkers.filter((w) => !w.areaIds?.length && !w.isMinor).length;
    return (
    <View style={s.tabContent}>
      {/* Alerta trabajadores sin rubros */}
      {sinRubros > 0 && (
        <TouchableOpacity
          style={{
            backgroundColor: '#FEF3C7', borderRadius: 12, padding: 12, marginBottom: 12,
            flexDirection: 'row', alignItems: 'center', gap: 10,
            borderWidth: 1, borderColor: '#F59E0B',
          }}
          onPress={handleBulkApproveAndAssign}
        >
          <Icon name="alert-outline" size={22} color="#92400E" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: '#92400E', fontSize: 13 }}>
              {sinRubros} trabajador{sinRubros !== 1 ? 'es' : ''} sin rubros asignados
            </Text>
            <Text style={{ color: '#B45309', fontSize: 12, marginTop: 2 }}>
              Tocá para asignarles todos los rubros y aprobarlos
            </Text>
          </View>
          <Text style={{ color: '#D97706', fontWeight: '700', fontSize: 13 }}>Reparar →</Text>
        </TouchableOpacity>
      )}
      {/* Search */}
      <View style={s.searchContainer}>
        <Icon name="magnify" size={20} color="#6B7280" style={s.searchIcon} />
        <TextInput
          style={s.searchInput}
          placeholder="Buscar trabajador..."
          value={searchText}
          onChangeText={setSearchText}
          placeholderTextColor="#999"
        />
      </View>
      {/* Filters */}
      <View style={s.filterRow}>
        {['Todos', 'Approved', 'Pending'].map((f) => {
          const active =
            (f === 'Todos' && filterStatus === 'Todos') ||
            (f === 'Approved' && filterStatus === 'approved') ||
            (f === 'Pending' && filterStatus === 'pending');
          return (
            <TouchableOpacity
              key={f}
              style={[s.filterBtn, active && s.filterBtnActive]}
              onPress={() =>
                setFilterStatus(f === 'Approved' ? 'approved' : f === 'Pending' ? 'pending' : 'Todos')
              }
            >
              <Text style={[s.filterBtnText, active && s.filterBtnTextActive]}>
                {f === 'Approved' ? 'Activos' : f === 'Pending' ? 'Pendientes' : 'Todos'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {/* Workers List */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={filteredWorkers.length === 0 ? { flexGrow: 1 } : undefined}>
        {filteredWorkers.length === 0 && !workersListError ? (
          <Text style={s.emptyText}>
            {searchText.trim() ? 'Ningún trabajador coincide con la búsqueda' : 'No hay trabajadores para mostrar'}
          </Text>
        ) : null}
        {filteredWorkers.map((w) => (
          <View key={w.id} style={[s.card, w.isMinor && s.minorCard]}>
            <View style={s.cardRow}>
              {w.imageUrl ? (
                <Image source={{ uri: w.imageUrl }} style={s.cardAvatarSm} />
              ) : (
                <View style={[s.cardAvatarSm, s.cardAvatarPlaceholder]}>
                  <Text style={{ fontSize: 14, color: '#FF7A22', fontWeight: 'bold' }}>{w.name?.charAt(0)}</Text>
                </View>
              )}
              <View style={s.cardInfo}>
                <Text style={[s.cardName, w.isMinor && s.minorName]} numberOfLines={2}>{w.name}</Text>
                {w.isMinor ? <MinorBadge /> : null}
                {w.ownerName ? <Text style={s.cardSub}>Registrado por: {w.ownerName}</Text> : null}
                <Text style={s.cardSub}>{w.category}</Text>
                <Text style={[
                  s.cardSub,
                  {
                    color:
                      w.status === 'approved'
                        ? '#10B981'
                        : w.status === 'rejected'
                          ? '#EF4444'
                          : '#F59E0B',
                  },
                ]}>
                  Estado: {w.isMinor ? 'Deshabilitado' : w.status === 'approved' ? 'Aceptado' : w.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                </Text>
              </View>
              <View style={s.cardActions}>
                <TouchableOpacity style={s.editBtn} onPress={() => showWorkerDetail(w)} accessibilityRole="button" accessibilityLabel="Editar">
                  <Icon name="pencil-outline" size={22} color="#C2410C" />
                </TouchableOpacity>
                <TouchableOpacity style={s.deleteBtn} onPress={() => handleDeleteWorker(w)} accessibilityRole="button" accessibilityLabel="Eliminar">
                  <Icon name="trash-can-outline" size={22} color="#B91C1C" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
  };

  const renderServicios = () => (
    <View style={s.tabContent}>
      <ScrollView>
        {areas.map((a) => (
          <View key={a.id} style={s.card}>
            <View style={s.cardRow}>
              <View style={[s.cardAvatarSm, { backgroundColor: '#E5E7EB' }]} />
              <View style={s.cardInfo}>
                <Text style={s.cardName}>{a.name}</Text>
                {a.description ? <Text style={s.cardSub}>{a.description}</Text> : null}
              </View>
              <View style={s.cardActions}>
                <TouchableOpacity style={s.editBtn} onPress={() => openEditAreaModal(a)} accessibilityRole="button" accessibilityLabel="Editar">
                  <Icon name="pencil-outline" size={22} color="#C2410C" />
                </TouchableOpacity>
                <TouchableOpacity style={s.deleteBtn} onPress={() => handleDeleteArea(a)} accessibilityRole="button" accessibilityLabel="Eliminar">
                  <Icon name="trash-can-outline" size={22} color="#B91C1C" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
      <TouchableOpacity style={s.fab} onPress={openAddAreaModal}>
        <Text style={s.fabText}>+</Text>
      </TouchableOpacity>
    </View>
  );

  const renderPublicidades = () => (
    <View style={s.tabContent}>
      <ScrollView>
        {ads.map((ad) => (
          <View key={ad.id} style={s.card}>
            <View style={s.cardRow}>
              {ad.imageUrl ? (
                <Image source={{ uri: ad.imageUrl }} style={s.adThumb} />
              ) : (
                <View style={[s.adThumb, { backgroundColor: '#E5E7EB' }]} />
              )}
              <View style={s.cardInfo}>
                <Text style={s.cardName}>{ad.name}</Text>
              </View>
              <View style={s.cardActions}>
                <TouchableOpacity style={s.editBtn} onPress={() => openEditAdModal(ad)} accessibilityRole="button" accessibilityLabel="Editar">
                  <Icon name="pencil-outline" size={22} color="#C2410C" />
                </TouchableOpacity>
                <TouchableOpacity style={s.deleteBtn} onPress={() => handleDeleteAd(ad)} accessibilityRole="button" accessibilityLabel="Eliminar">
                  <Icon name="trash-can-outline" size={22} color="#B91C1C" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
      <TouchableOpacity style={s.fab} onPress={openAddAdModal}>
        <Text style={s.fabText}>+</Text>
      </TouchableOpacity>
    </View>
  );

  const renderUbicacion = () => {
    const cities: Record<string, number> = {};
    allWorkers.forEach((w) => {
      const city = w.city || 'Sin ubicación';
      cities[city] = (cities[city] || 0) + 1;
    });
    const uniqueCities = Object.keys(cities).filter((c) => c !== 'Sin ubicación').length;

    return (
      <ScrollView style={s.tabContent}>
        <View style={s.statsCardLarge}>
          <Text style={s.statsCardTitle}>Estadísticas de Ubicación</Text>
          <Text style={s.statsCardSub}>Distribución de trabajadores por ciudad</Text>
        </View>
        <View style={s.statsCardLarge}>
          <Text style={s.statsCardTitle}>Resumen General</Text>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 12 }}>
            <View style={s.statBox}>
              <Text style={s.statBoxNumber}>{allWorkers.length}</Text>
              <Text style={s.statBoxLabel}>Total Trabajadores</Text>
            </View>
            <View style={s.statBox}>
              <Text style={s.statBoxNumber}>{Math.max(uniqueCities, 1)}</Text>
              <Text style={s.statBoxLabel}>Ciudades</Text>
            </View>
          </View>
        </View>
        <View style={s.statsCardLarge}>
          <Text style={s.statsCardTitle}>Trabajadores por Ciudad</Text>
          {Object.entries(cities).map(([city, count]) => (
            <View key={city} style={s.cityRow}>
              <View style={s.cityIcon}><Icon name="map-marker-outline" size={18} color="#C2410C" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.cityName}>{city}</Text>
                <Text style={s.citySub}>{count} trabajadores</Text>
              </View>
              <View style={s.cityBadge}><Text style={s.cityBadgeText}>{count}</Text></View>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  };

  const renderPuntos = () => {
    const ranking = rankingType === 'points'
      ? [...pointsRanking].sort((a, b) => b.totalPoints - a.totalPoints)
      : [...pointsRanking].sort((a, b) => b.currentStreak - a.currentStreak);

    return (
      <ScrollView style={s.tabContent}>
        {/* Stats */}
        <View style={s.pointsStatsRow}>
          <View style={[s.pointsStat, { backgroundColor: '#FFFFFF' }]}>
            <Text style={s.pointsStatNumber}>{pointsStats.totalUsers || 0}</Text>
            <Text style={s.pointsStatLabel}>Total Usuarios</Text>
          </View>
          <View style={[s.pointsStat, { backgroundColor: '#FFFFFF' }]}>
            <Text style={s.pointsStatNumber}>{pointsStats.totalPoints || 0}</Text>
            <Text style={s.pointsStatLabel}>Puntos Totales</Text>
          </View>
          <View style={[s.pointsStat, { backgroundColor: '#FFFFFF' }]}>
            <Text style={s.pointsStatNumber}>{Math.round(pointsStats.averagePoints || 0)}</Text>
            <Text style={s.pointsStatLabel}>Promedio Puntos</Text>
          </View>
        </View>
        {/* Toggle */}
        <View style={s.rankToggle}>
          <TouchableOpacity
            style={[s.rankToggleBtn, rankingType === 'points' && s.rankToggleBtnActive]}
            onPress={() => setRankingType('points')}
          >
            <Text style={[s.rankToggleText, rankingType === 'points' && s.rankToggleTextActive]}>Ranking Puntos</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.rankToggleBtn, rankingType === 'streak' && s.rankToggleBtnActive]}
            onPress={() => setRankingType('streak')}
          >
            <Text style={[s.rankToggleText, rankingType === 'streak' && s.rankToggleTextActive]}>Ranking Rachas</Text>
          </TouchableOpacity>
        </View>
        {/* List */}
        {ranking.map((p, idx) => (
          <View key={p.userId} style={[s.rankCard, isMinor(p.userId) && s.minorCard]}>
            <View style={[s.rankNumber, idx < 3 && { backgroundColor: idx === 0 ? '#F59E0B' : idx === 1 ? '#9CA3AF' : '#D97706' }]}>
              <Text style={s.rankNumberText}>{idx + 1}</Text>
            </View>
            <View style={s.rankInfo}>
              <Text style={[s.rankName, isMinor(p.userId) && s.minorName]}>{getPersonName(p.userId)}</Text>
              {isMinor(p.userId) ? (
                <MinorBadge />
              ) : clientNames?.[p.userId] ? (
                <TouchableOpacity
                  style={s.minorAction}
                  onPress={() => askSetMinor(p.userId, getPersonName(p.userId), true)}
                  accessibilityRole="button"
                >
                  <Text style={s.minorActionText}>Es menor de edad</Text>
                </TouchableOpacity>
              ) : null}
              <Text style={s.rankSub}>Puntos: {p.totalPoints}</Text>
              <Text style={s.rankSub}>Racha: {p.currentStreak} días</Text>
              <Text style={s.rankSub}>Racha más larga: {p.longestStreak} días</Text>
            </View>
            <View style={s.rankBadge}>
              <Icon name="star" size={20} color="#F59E0B" />
              <Text style={s.rankBadgeText}>{rankingType === 'points' ? p.totalPoints : p.currentStreak}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    );
  };

  const renderTabContent = () => {
    switch (TABS[selectedTab]) {
      case 'Solicitudes': return renderSolicitudes();
      case 'Reportes':
        return (
          <ReportsPanel
            reports={reports}
            error={reportsError}
            onReload={loadReports}
            onSetStatus={handleReportStatus}
            onOpenWorker={reportedWorkerOpener}
          />
        );
      case 'Menores':
        return <MinorsPanel minors={minors} error={minorsError} onEnable={(m) => askSetMinor(m.id, m.name, false)} />;
      case 'Trabajos': return renderTrabajos();
      case 'Trabajadores': return renderTrabajadores();
      case 'Servicios': return renderServicios();
      case 'Publicidades': return renderPublicidades();
      case 'Ubicación': return renderUbicacion();
      case 'Puntos': return renderPuntos();
      default: return null;
    }
  };

  if (isLoading) {
    return (
      <View style={s.loadingContainer}>
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="#FFFFFF" />
      <View style={s.header}>
        <BackButton onPress={() => router.replace('/')} />
        <Text style={s.headerTitle} numberOfLines={1}>Administración</Text>
        <TouchableOpacity onPress={handleLogout} style={s.logoutBtn} accessibilityRole="button">
          <Icon name="logout" size={20} color="#FFFFFF" />
          <Text style={s.logoutText}>Salir</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabsBar}>
        {TABS.map((tab, idx) => (
          <TouchableOpacity
            key={tab}
            style={[s.tab, selectedTab === idx && s.tabActive]}
            onPress={() => setSelectedTab(idx)}
          >
            <Text style={[s.tabText, selectedTab === idx && s.tabTextActive, tab === 'Menores' && minors.length > 0 && s.minorName]}>
              {tab === 'Reportes' && newReports > 0
                ? `${tab} (${newReports})`
                : tab === 'Menores' && minors.length > 0
                  ? `${tab} (${minors.length})`
                  : tab}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={s.content}>
        {workersListError ? (
          <View
            style={{
              marginHorizontal: 16,
              marginTop: 10,
              marginBottom: 6,
              padding: 12,
              backgroundColor: '#FEE2E2',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#FECACA',
            }}
          >
            <Text style={{ fontWeight: '700', color: '#991B1B', fontSize: 14 }}>
              No se pudieron cargar solicitudes ni trabajadores
            </Text>
            <Text style={{ color: '#7F1D1D', fontSize: 13, marginTop: 8 }}>{workersListError}</Text>
            <Text style={{ color: '#991B1B', fontSize: 12, marginTop: 10, lineHeight: 18 }}>
              Cerrá sesión y entrá de nuevo con el login de clientes (email de administrador). Si sigue fallando,
              ejecutá npm run deploy:admin-workers y verificá en Supabase (proyecto trabajadores) el secreto
              ADMIN_EMAILS.
            </Text>
          </View>
        ) : null}
        {renderTabContent()}
      </View>

      <Modal visible={showActionModal} transparent animationType="fade" onRequestClose={() => setShowActionModal(false)}>
        <View style={s.modalOverlay}>
          <View style={s.confirmModalContent}>
            <Text style={s.modalTitle}>{actionTitle}</Text>
            <Text style={s.confirmMessage}>{actionMessage}</Text>
            <View style={s.confirmActions}>
              <TouchableOpacity
                style={[s.confirmBtn, s.confirmBtnCancel]}
                onPress={() => setShowActionModal(false)}
              >
                <Text style={s.confirmBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.confirmBtn, actionConfirmKind === 'danger' ? s.confirmBtnDanger : s.confirmBtnPrimary]}
                onPress={async () => {
                  const run = actionHandler;
                  setShowActionModal(false);
                  if (!run) return;
                  try {
                    await run();
                  } finally {
                    setActionHandler(null);
                  }
                }}
              >
                <Text style={s.confirmBtnPrimaryText}>{actionConfirmText}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showInfoModal} transparent animationType="fade" onRequestClose={() => setShowInfoModal(false)}>
        <View style={s.modalOverlay}>
          <View style={s.confirmModalContent}>
            <Text style={s.modalTitle}>{infoTitle}</Text>
            <Text style={s.confirmMessage}>{infoMessage}</Text>
            <TouchableOpacity
              style={[s.confirmBtn, s.confirmBtnPrimary, { alignSelf: 'flex-end', marginTop: 12 }]}
              onPress={() => setShowInfoModal(false)}
            >
              <Text style={s.confirmBtnPrimaryText}>Aceptar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Detail / Edit Modal */}
      <Modal visible={showDetailModal} transparent animationType="fade" onRequestClose={() => setShowDetailModal(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Text style={s.modalTitle}>{isEditMode ? 'Editar Trabajador' : 'Detalle del Trabajador'}</Text>
                <TouchableOpacity
                  onPress={() => setIsEditMode(!isEditMode)}
                  style={{ backgroundColor: isEditMode ? '#E5E7EB' : '#FFFFFF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
                >
                  <Text style={{ color: isEditMode ? '#1F2937' : '#FF7A22', fontWeight: '600' }}>{isEditMode ? 'Cancelar' : 'Editar'}</Text>
                </TouchableOpacity>
              </View>

              {/* Photo */}
              {selectedWorker?.imageUrl && !isWorkerImageError ? (
                <View style={s.modalImageWrap}>
                  <Image
                    source={{ uri: selectedWorker.imageUrl }}
                    style={s.modalImage}
                    resizeMode="cover"
                    onError={() => setIsWorkerImageError(true)}
                  />
                </View>
              ) : (
                <View style={[s.modalImageWrap, { backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' }]}>
                  <Text style={{ fontSize: 50, color: '#FF7A22', fontWeight: 'bold' }}>{selectedWorker?.name?.charAt(0)}</Text>
                </View>
              )}

              {selectedWorker && !isEditMode ? (
                <>
                  {selectedWorker.isMinor ? <MinorBadge /> : null}
                  <TouchableOpacity
                    style={s.minorAction}
                    onPress={() => {
                      // Dos ventanas a la vez se tapan entre sí.
                      setShowDetailModal(false);
                      askSetMinor(selectedWorker.id, selectedWorker.name, !selectedWorker.isMinor);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={s.minorActionText}>
                      {selectedWorker.isMinor ? 'Volver a habilitar' : 'Deshabilitar por menor de edad'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : null}

              <Text style={s.modalSectionTitle}>Información Personal</Text>

              {isEditMode ? (
                <>
                  <Text style={s.editLabel}>Nombre</Text>
                  <TextInput style={s.editInput} value={editName} onChangeText={setEditName} />
                  <Text style={s.editLabel}>Teléfono</Text>
                  <TextInput style={s.editInput} value={editPhone} onChangeText={setEditPhone} keyboardType="phone-pad" />
                  <Text style={s.editLabel}>Categoría</Text>
                  <TextInput style={s.editInput} value={editCategory} onChangeText={setEditCategory} />
                  <Text style={s.editLabel}>Descripción</Text>
                  <TextInput style={[s.editInput, { height: 80, textAlignVertical: 'top' }]} value={editDescription} onChangeText={setEditDescription} multiline />
                  <Text style={s.editLabel}>Ciudad</Text>
                  <TextInput style={s.editInput} value={editCity} onChangeText={setEditCity} />
                  <Text style={s.editLabel}>Provincia</Text>
                  <TextInput style={s.editInput} value={editProvince} onChangeText={setEditProvince} />
                  <Text style={s.editLabel}>Rubros asignados</Text>
                  {editAreaIds.length === 0 && areas.length > 0 ? (
                    <Text style={{ color: '#EF4444', fontSize: 13, marginBottom: 8, fontWeight: '600' }}>
                      Sin rubros seleccionados — no aparecerá en búsquedas por rubro hasta que asignes al menos uno.
                    </Text>
                  ) : null}
                  {areas.length === 0 ? (
                    <Text style={{ color: '#6B7280', fontSize: 13, marginBottom: 8 }}>No hay rubros creados aún</Text>
                  ) : (
                    areas.map((area) => {
                      const selected = editAreaIds.includes(area.id);
                      return (
                        <TouchableOpacity
                          key={area.id}
                          style={{
                            flexDirection: 'row', alignItems: 'center', paddingVertical: 8,
                            paddingHorizontal: 12, borderRadius: 8, marginBottom: 4,
                            backgroundColor: selected ? '#FFF3E8' : '#F3F4F6',
                            borderWidth: 1, borderColor: selected ? COLORS.primary : '#E5E7EB',
                          }}
                          onPress={() =>
                            setEditAreaIds((prev) =>
                              prev.includes(area.id)
                                ? prev.filter((id) => id !== area.id)
                                : [...prev, area.id]
                            )
                          }
                        >
                          <View style={{
                            width: 20, height: 20, borderRadius: 4, borderWidth: 2,
                            borderColor: selected ? COLORS.primary : '#9CA3AF',
                            backgroundColor: selected ? COLORS.primary : 'transparent',
                            justifyContent: 'center', alignItems: 'center', marginRight: 10,
                          }}>
                            {selected && <Icon name="check" size={14} color="#FFFFFF" />}
                          </View>
                          <Text style={{ flex: 1, fontSize: 14, color: selected ? COLORS.primary : '#374151', fontWeight: selected ? '600' : '400' }}>
                            {area.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </>
              ) : (
                <>
                  <View style={s.modalRow}><Text style={s.modalLabel}>Nombre:</Text><Text style={s.modalValue}>{selectedWorker?.name}</Text></View>
                  {selectedWorker?.ownerName ? (
                    <View style={s.modalRow}><Text style={s.modalLabel}>Registrado por:</Text><Text style={s.modalValue}>{selectedWorker.ownerName}</Text></View>
                  ) : null}
                  <View style={s.modalRow}><Text style={s.modalLabel}>Categoría:</Text><Text style={s.modalValue}>{selectedWorker?.category}</Text></View>
                  <View style={s.modalRow}><Text style={s.modalLabel}>Teléfono:</Text><Text style={s.modalValue}>{selectedWorker?.phone || 'No registrado'}</Text></View>
                  <View style={s.modalRow}><Text style={s.modalLabel}>Email:</Text><Text style={s.modalValue}>{selectedWorker?.email}</Text></View>
                  <View style={s.modalRow}><Text style={s.modalLabel}>CUIL:</Text><Text style={s.modalValue}>{selectedWorker?.document || 'No registrado'}</Text></View>
                  <View style={s.modalRow}><Text style={s.modalLabel}>Ciudad:</Text><Text style={s.modalValue}>{selectedWorker?.city || 'No registrada'}</Text></View>
                  <View style={s.modalRow}><Text style={s.modalLabel}>Provincia:</Text><Text style={s.modalValue}>{selectedWorker?.province || 'No registrada'}</Text></View>
                  <Text style={s.modalSectionTitle}>Servicio</Text>
                  <View style={s.modalRow}><Text style={s.modalLabel}>Descripción:</Text><Text style={s.modalValue}>{selectedWorker?.description || 'Sin descripción'}</Text></View>
                  <View style={s.modalRow}>
                    <Text style={s.modalLabel}>Rubros:</Text>
                    <Text style={[s.modalValue, !selectedWorker?.areaIds?.length && { color: '#EF4444' }]}>
                      {selectedWorker?.areaIds?.length
                        ? selectedWorker.areaIds
                            .map((id) => areas.find((a) => a.id === id)?.name ?? id)
                            .join(', ')
                        : 'Sin rubros asignados — no aparece en búsquedas'}
                    </Text>
                  </View>
                  <Text style={[s.modalSectionTitle, { color: '#FFFFFF' }]}>Estado</Text>
                  <Text style={[
                    s.modalValue,
                    { fontWeight: 'bold', color: selectedWorker?.status === 'approved' ? '#10B981' : selectedWorker?.status === 'rejected' ? '#EF4444' : '#F59E0B' }
                  ]}>
                    {selectedWorker?.status === 'approved' ? 'Aprobado' : selectedWorker?.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                  </Text>
                  {selectedWorker?.status === 'pending' && (
                    <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
                      <TouchableOpacity
                        style={[s.approveBtn, { flex: 1, height: 44 }]}
                        onPress={async () => {
                          await handleApprove(selectedWorker!);
                          setShowDetailModal(false);
                        }}
                      >
                        <Text style={s.approveBtnText}>Aprobar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.rejectBtn, { flex: 1, height: 44 }]}
                        onPress={async () => {
                          await handleReject(selectedWorker!);
                          setShowDetailModal(false);
                        }}
                      >
                        <Text style={s.rejectBtnText}>Rechazar</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {selectedWorker?.status === 'rejected' && !selectedWorker.isMinor && (
                    <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
                      <TouchableOpacity
                        style={[s.approveBtn, { flex: 1, height: 44, backgroundColor: '#FEF3C7' }]}
                        onPress={async () => {
                          await handleSetPending(selectedWorker!);
                          setShowDetailModal(false);
                        }}
                      >
                        <Text style={[s.approveBtnText, { color: '#D97706' }]}>Pendiente</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.approveBtn, { flex: 1, height: 44 }]}
                        onPress={async () => {
                          await handleApprove(selectedWorker!);
                          setShowDetailModal(false);
                        }}
                      >
                        <Text style={s.approveBtnText}>Aprobar</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              {isEditMode && (
                <TouchableOpacity
                  style={[s.approveBtn, { flex: 1, height: 44, opacity: isSaving ? 0.6 : 1 }]}
                  onPress={handleSaveWorkerEdit}
                  disabled={isSaving}
                >
                  <Text style={s.approveBtnText}>{isSaving ? 'Guardando...' : 'Guardar'}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[s.modalCloseBtn, { flex: 1, height: 44, marginTop: 0, backgroundColor: '#F3F4F6', borderRadius: 24, justifyContent: 'center', alignItems: 'center', alignSelf: 'auto' }]}
                onPress={() => setShowDetailModal(false)}
              >
                <Text style={[s.modalCloseBtnText, { color: '#6B7280' }]}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showAreaModal} transparent animationType="fade" onRequestClose={() => setShowAreaModal(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>{editingArea ? 'Editar Rubro' : 'Nuevo Rubro'}</Text>

            <Text style={s.editLabel}>Nombre</Text>
            <TextInput
              style={s.editInput}
              value={areaNameInput}
              onChangeText={setAreaNameInput}
              placeholder="Ej: Plomería"
              placeholderTextColor="#9CA3AF"
            />

            <Text style={s.editLabel}>Descripción</Text>
            <TextInput
              style={[s.editInput, { height: 90, textAlignVertical: 'top' }]}
              value={areaDescriptionInput}
              onChangeText={setAreaDescriptionInput}
              placeholder="Descripción del rubro"
              placeholderTextColor="#9CA3AF"
              multiline
            />

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <TouchableOpacity
                style={[s.approveBtn, { flex: 1, height: 44, opacity: isSavingArea ? 0.6 : 1 }]}
                onPress={handleSaveArea}
                disabled={isSavingArea}
              >
                <Text style={s.approveBtnText}>{isSavingArea ? 'Guardando...' : 'Guardar'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalCloseBtn, { flex: 1, height: 44, marginTop: 0, backgroundColor: '#F3F4F6', borderRadius: 24, justifyContent: 'center', alignItems: 'center', alignSelf: 'auto' }]}
                onPress={() => setShowAreaModal(false)}
              >
                <Text style={[s.modalCloseBtnText, { color: '#6B7280' }]}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showAdModal} transparent animationType="fade" onRequestClose={() => setShowAdModal(false)}>
        <View style={s.modalOverlay}>
          <ScrollView style={s.formModal} contentContainerStyle={s.formModalContent} keyboardShouldPersistTaps="handled">
            <Text style={s.modalTitle}>{editingAd ? 'Editar Publicidad' : 'Nueva Publicidad'}</Text>

            <Text style={s.editLabel}>Nombre</Text>
            <TextInput
              style={s.editInput}
              value={adNameInput}
              onChangeText={setAdNameInput}
              placeholder="Ej: Promo verano"
              placeholderTextColor="#9CA3AF"
            />

            <Text style={s.editLabel}>Imagen</Text>
            <Text style={s.cardSub}>Medida ideal: 1200 × 600 píxeles (2:1), hasta 5 MB.</Text>
            <TextInput
              style={s.editInput}
              value={adImageUrlInput}
              onChangeText={setAdImageUrlInput}
              placeholder="Subila con el botón o pegá un enlace"
              placeholderTextColor="#9CA3AF"
            />

            <TouchableOpacity
              style={[s.filterBtn, { alignSelf: 'flex-start', marginTop: 8 }]}
              onPress={handlePickAdImage}
              disabled={isUploadingAdImage}
            >
              <Text style={s.filterBtnText}>{isUploadingAdImage ? 'Subiendo imagen...' : 'Subir imagen'}</Text>
            </TouchableOpacity>

            {adImageUrlInput ? (
              <Image
                source={{ uri: displayImageUrl(adImageUrlInput, 800) }}
                style={{ width: '100%', maxWidth: 360, aspectRatio: 2, borderRadius: 12, marginTop: 12, backgroundColor: '#F3F4F6' }}
              />
            ) : null}

            <Text style={s.editLabel}>WhatsApp (opcional)</Text>
            <TextInput
              style={s.editInput}
              value={adPhoneInput}
              onChangeText={setAdPhoneInput}
              placeholder="Ej: 3364123456"
              placeholderTextColor="#9CA3AF"
              keyboardType="phone-pad"
            />

            <Text style={s.editLabel}>Página web o redes (opcional)</Text>
            <TextInput
              style={s.editInput}
              value={adLinkInput}
              onChangeText={setAdLinkInput}
              placeholder="Ej: instagram.com/tulocal"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
            />

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <TouchableOpacity
                style={[s.approveBtn, { flex: 1, height: 44, opacity: isSavingAd ? 0.6 : 1 }]}
                onPress={handleSaveAd}
                disabled={isSavingAd}
              >
                <Text style={s.approveBtnText}>{isSavingAd ? 'Guardando...' : 'Guardar'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalCloseBtn, { flex: 1, height: 44, marginTop: 0, backgroundColor: '#F3F4F6', borderRadius: 24, justifyContent: 'center', alignItems: 'center', alignSelf: 'auto' }]}
                onPress={() => setShowAdModal(false)}
              >
                <Text style={[s.modalCloseBtnText, { color: '#6B7280' }]}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    backgroundColor: COLORS.primary, flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 50, paddingBottom: 16,
  },
  headerTitle: { flex: 1, fontSize: 20, fontWeight: 'bold', color: '#FFFFFF' },
  logoutBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  logoutText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  tabsBar: { backgroundColor: '#FFFFFF', maxHeight: 48 },
  tab: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: '#1F2937' },
  tabText: { fontSize: 14, fontWeight: '500', color: '#6B7280' },
  tabTextActive: { color: '#1F2937', fontWeight: '700' },
  content: { flex: 1 },
  minorCard: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#F87171' },
  minorName: { color: '#B91C1C' },
  minorAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  minorActionText: { color: '#B91C1C', fontSize: 14, fontWeight: '600' },
  tabContent: { flex: 1, padding: 16 },
  emptyText: { textAlign: 'center', color: '#6B7280', marginTop: 40, fontSize: 16 },

  // Cards
  card: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 16, marginBottom: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  cardAvatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  cardAvatarSm: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  cardAvatarPlaceholder: { backgroundColor: '#FFF3E8', justifyContent: 'center', alignItems: 'center' },
  cardAvatarText: { fontSize: 18, color: COLORS.primary, fontWeight: 'bold' },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 15, fontWeight: '700', color: '#1F2937', marginBottom: 2 },
  cardSub: { fontSize: 13, color: '#6B7280' },
  cardActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },

  approveBtn: { width: 36, height: 36, borderRadius: 24, backgroundColor: '#D1FAE5', justifyContent: 'center', alignItems: 'center' },
  approveBtnText: { fontSize: 18, color: '#10B981', fontWeight: 'bold' },
  rejectBtn: { width: 36, height: 36, borderRadius: 24, backgroundColor: '#FEE2E2', justifyContent: 'center', alignItems: 'center' },
  rejectBtnText: { fontSize: 18, color: '#EF4444', fontWeight: 'bold' },
  editBtn: { padding: 6 },
  editBtnText: { fontSize: 18 },
  deleteBtn: { padding: 6 },
  deleteBtnText: { fontSize: 18 },

  // Search & Filters
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 24, paddingHorizontal: 16, marginBottom: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: '#1F2937' },
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  filterBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 24, backgroundColor: '#F3F4F6' },
  filterBtnActive: { backgroundColor: COLORS.primary },
  filterBtnText: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  filterBtnTextActive: { color: '#FFFFFF' },

  // FAB
  fab: { position: 'absolute', bottom: 20, right: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fabText: { fontSize: 28, color: '#FFFFFF', fontWeight: 'bold' },

  // Ad thumbnail
  adThumb: { width: 50, height: 40, borderRadius: 6, marginRight: 12 },

  // Ubicación
  statsCardLarge: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, marginBottom: 14, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  statsCardTitle: { fontSize: 17, fontWeight: 'bold', color: '#1F2937' },
  statsCardSub: { fontSize: 13, color: '#6B7280', marginTop: 4 },
  statBox: { flex: 1, backgroundColor: '#F8F9FA', borderRadius: 24, padding: 16, alignItems: 'center' },
  statBoxNumber: { fontSize: 24, fontWeight: 'bold', color: '#1F2937' },
  statBoxLabel: { fontSize: 11, color: '#6B7280', marginTop: 4 },
  cityRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  cityIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#3B82F6', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cityName: { fontSize: 15, fontWeight: '600', color: '#1F2937' },
  citySub: { fontSize: 13, color: '#6B7280' },
  cityBadge: { backgroundColor: '#3B82F6', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  cityBadgeText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },

  // Puntos
  pointsStatsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  pointsStat: { flex: 1, borderRadius: 24, padding: 16, alignItems: 'center' },
  pointsStatNumber: { fontSize: 22, fontWeight: 'bold', color: '#FF7A22' },
  pointsStatLabel: { fontSize: 11, color: 'rgba(255,122,34,0.8)', marginTop: 4 },
  rankToggle: { flexDirection: 'row', backgroundColor: '#F3F4F6', borderRadius: 24, padding: 4, marginBottom: 14 },
  rankToggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 24, alignItems: 'center' },
  rankToggleBtnActive: { backgroundColor: '#FFFFFF' },
  rankToggleText: { fontSize: 14, fontWeight: '500', color: '#6B7280' },
  rankToggleTextActive: { color: '#1F2937' },
  rankCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 24, padding: 14, marginBottom: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  rankNumber: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  rankNumberText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
  rankInfo: { flex: 1 },
  rankName: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  rankSub: { fontSize: 12, color: '#6B7280' },
  rankBadge: { alignItems: 'center' },
  rankBadgeText: { fontSize: 13, fontWeight: 'bold', color: COLORS.primary },

  // Edit inputs
  editLabel: { fontSize: 13, fontWeight: '600', color: '#6B7280', marginBottom: 4, marginTop: 10 },
  editInput: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 24,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: '#1F2937',
    backgroundColor: '#F9FAFB', marginBottom: 4,
  },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalContent: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 24, width: '100%', maxHeight: '80%' },
  formModal: { flexGrow: 0, backgroundColor: '#FFFFFF', borderRadius: 24, width: '100%', maxWidth: 560, maxHeight: '90%' },
  formModalContent: { padding: 24 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1F2937', marginBottom: 16 },
  modalImageWrap: {
    width: '100%',
    height: 220,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
  },
  modalImage: { width: '100%', height: '100%' },
  modalSectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#1F2937', marginTop: 16, marginBottom: 8 },
  modalRow: { flexDirection: 'row', marginBottom: 6 },
  modalLabel: { fontWeight: '600', color: '#1F2937', width: 100 },
  modalValue: { flex: 1, color: '#6B7280' },
  modalCloseBtn: { marginTop: 16, alignSelf: 'flex-end', paddingHorizontal: 20, paddingVertical: 10 },
  modalCloseBtnText: { fontSize: 16, color: COLORS.primary, fontWeight: '600' },
  confirmModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 420,
  },
  confirmMessage: { fontSize: 15, color: '#374151', marginBottom: 18, lineHeight: 22 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  confirmBtn: {
    minWidth: 110,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnCancel: { backgroundColor: '#F3F4F6' },
  confirmBtnCancelText: { color: '#4B5563', fontWeight: '600', fontSize: 14 },
  confirmBtnPrimary: { backgroundColor: COLORS.primary },
  confirmBtnDanger: { backgroundColor: '#EF4444' },
  confirmBtnPrimaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});

export default HomeAdminScreen;
