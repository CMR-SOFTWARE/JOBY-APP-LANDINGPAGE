import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getWorkerAuthUser, refreshWorkerAuthUser } from '../auth/workerSession';
import { AreaModel } from '../models/AreaModel';
import { AreaService } from '../services/areaService';
import { WorkerService } from '../services/workerService';
import { WorkerModel } from '../models/WorkerModel';
import { COLORS } from '../utils/constants';
import { Icon } from '../components/ui/Icon';
import { areaIconName } from '../utils/areaIcon';
import { BackButton } from '../components/ui/BackButton';

const WorkerCategoriesScreen: React.FC = () => {
  const router = useRouter();
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [worker, setWorker] = useState<WorkerModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const user = (await refreshWorkerAuthUser()) || getWorkerAuthUser();
      if (!user) { router.replace('/(auth)/worker-login'); return; }

      const allAreas = await AreaService.getAreasOnce();
      setAreas(allAreas);

      const workerData = await WorkerService.getWorkerByEmail(user.email || '');
      if (workerData) {
        setWorker(workerData);
        setSelectedIds(workerData.areaIds || []);
      }
    } catch (e) {
      console.error('Error cargando rubros:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleArea = (areaId: string) => {
    setSelectedIds((prev) =>
      prev.includes(areaId) ? prev.filter((id) => id !== areaId) : [...prev, areaId]
    );
  };

  const handleSave = async () => {
    if (!worker) {
      Alert.alert('Error', 'No se encontró el perfil del trabajador');
      return;
    }
    if (selectedIds.length === 0) {
      Alert.alert('Error', 'Selecciona al menos un rubro');
      return;
    }

    setIsSaving(true);
    try {
      await WorkerService.updateWorker(worker.id, { ...worker, areaIds: selectedIds });
      router.replace('/worker/home');
    } catch (e) {
      console.error('Error al guardar:', e);
      Alert.alert('Error', 'No se pudieron guardar los rubros');
    } finally {
      setIsSaving(false);
    }
  };


  if (isLoading) {
    return (
      <View style={st.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={st.loadingText}>Cargando rubros...</Text>
      </View>
    );
  }

  return (
    <View style={st.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F6F7F9" />

      <View style={st.header}>
        <BackButton tone="light" fallback="/worker/home" />
        <Text style={st.headerTitle}>Mis Rubros</Text>
        <TouchableOpacity onPress={handleSave} disabled={isSaving} style={st.saveBtn}>
          <Text style={st.saveBtnText}>{isSaving ? '...' : 'Guardar'}</Text>
        </TouchableOpacity>
      </View>

      <View style={st.content}>
        <View style={st.infoCard}>
          <Text style={st.infoTitle}>
            {worker?.name || getWorkerAuthUser()?.email?.split('@')[0] || 'Trabajador'}
          </Text>
          <Text style={st.infoDesc}>
            Selecciona los rubros en los que ofreces tus servicios. ({selectedIds.length} seleccionados)
          </Text>
        </View>

        <View style={st.listCard}>
          <Text style={st.sectionTitle}>Rubros Disponibles</Text>
          <FlatList
            data={areas}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const selected = selectedIds.includes(item.id);
              return (
                <TouchableOpacity
                  style={[st.areaItem, selected && st.areaItemSelected]}
                  onPress={() => toggleArea(item.id)}
                >
                  <View style={st.areaLeft}>
                    <Icon name={areaIconName(item.name)} size={24} color="#C2410C" />
                    <Text style={[st.areaName, selected && st.areaNameSelected]}>{item.name}</Text>
                  </View>
                  <View style={[st.checkCircle, selected && st.checkCircleSelected]}>
                    <Text style={[st.checkText, selected && st.checkTextSelected]}>
                      {selected ? '✓' : '+'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>

      {/* Bottom save button */}
      <TouchableOpacity
        style={[st.bottomSaveBtn, isSaving && { opacity: 0.6 }]}
        onPress={handleSave}
        disabled={isSaving}
      >
        <Text style={st.bottomSaveBtnText}>{isSaving ? 'Guardando...' : 'Guardar Rubros'}</Text>
      </TouchableOpacity>
    </View>
  );
};

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F7F9' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F6F7F9' },
  loadingText: { marginTop: 12, fontSize: 16, color: '#6B7280' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 50, paddingBottom: 16, backgroundColor: '#FFFFFF',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#111827' },
  saveBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF0E6', borderRadius: 14, borderWidth: 1, borderColor: '#FFD5B8' },
  saveBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  infoCard: {
    backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, marginBottom: 14,
    borderWidth: 1, borderColor: '#E5E7EB', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  infoTitle: { fontSize: 16, fontWeight: 'bold', color: '#1F2937', marginBottom: 6 },
  infoDesc: { fontSize: 14, color: '#4B5563' },
  listCard: {
    flex: 1, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18,
    borderWidth: 1, borderColor: '#E5E7EB', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: '#1F2937', marginBottom: 14 },
  areaItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#F8F9FA', borderRadius: 14, marginBottom: 8,
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  areaItemSelected: { backgroundColor: 'rgba(255,122,34,0.1)' },
  areaLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 },
  areaName: { fontSize: 15, fontWeight: '500', color: '#1F2937' },
  areaNameSelected: { color: COLORS.primary, fontWeight: '700' },
  checkCircle: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: '#E5E7EB',
    justifyContent: 'center', alignItems: 'center',
  },
  checkCircleSelected: { backgroundColor: COLORS.primary },
  checkText: { fontSize: 16, color: '#6B7280', fontWeight: 'bold' },
  checkTextSelected: { color: '#FFFFFF' },
  bottomSaveBtn: {
    backgroundColor: COLORS.primary, marginHorizontal: 20, marginBottom: 30, paddingVertical: 16,
    borderRadius: 16, alignItems: 'center',
    shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 14, elevation: 4,
  },
  bottomSaveBtnText: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF' },
});

export default WorkerCategoriesScreen;
