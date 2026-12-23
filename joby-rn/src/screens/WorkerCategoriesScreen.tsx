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
import { ActionButton } from '../components/ui/ActionButton';
import { PressableScale } from '../components/ui/PressableScale';
import { FONT } from '../constants/design';
import { ScreenHeader } from '../components/ui/ScreenHeader';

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
      Alert.alert('Error', 'Elegí al menos un rubro');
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
      <StatusBar barStyle="dark-content" backgroundColor="#F8F6F4" />

      <ScreenHeader
        title="Mis rubros"
        fallback="/worker/home"
        right={
          <PressableScale onPress={handleSave} disabled={isSaving} style={st.saveBtn}>
            <Text style={st.saveBtnText}>{isSaving ? '...' : 'Guardar'}</Text>
          </PressableScale>
        }
      />

      <View style={st.content}>
        <View style={st.infoCard}>
          <Text style={st.infoTitle}>
            {worker?.name || getWorkerAuthUser()?.email?.split('@')[0] || 'Trabajador'}
          </Text>
          <Text style={st.infoDesc}>
            Elegí los rubros en los que ofrecés tus servicios. ({selectedIds.length} seleccionados)
          </Text>
        </View>

        <View style={st.listCard}>
          <Text style={st.sectionTitle}>Rubros disponibles</Text>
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
                    <Icon name={selected ? 'check' : 'plus'} size={18} color={selected ? '#FFFFFF' : '#6B625C'} />
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>

      {/* Bottom save button */}
      <View style={st.footer}>
        <ActionButton label={isSaving ? 'Guardando...' : 'Guardar rubros'} loading={isSaving} onPress={handleSave} style={st.bottomSaveBtn} />
      </View>
    </View>
  );
};

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F6F4' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F6F4' },
  loadingText: { marginTop: 12, fontSize: 16, color: '#6B7280' },
  saveBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: 'rgba(28,20,16,0.22)' },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 12, width: '100%', maxWidth: 760, alignSelf: 'center' },
  footer: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  infoCard: {
    backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, marginBottom: 14,
    borderWidth: 1, borderColor: '#EAE5E1', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  infoTitle: { fontSize: 17, fontFamily: FONT.bold, color: '#1F2937', marginBottom: 6 },
  infoDesc: { fontSize: 14, color: '#4B5563' },
  listCard: {
    flex: 1, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18,
    borderWidth: 1, borderColor: '#EAE5E1', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  sectionTitle: { fontSize: 17, fontFamily: FONT.bold, color: '#1F2937', marginBottom: 14 },
  areaItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#F8F6F4', borderRadius: 14, marginBottom: 8,
    borderWidth: 1, borderColor: '#EAE5E1',
  },
  areaItemSelected: { backgroundColor: 'rgba(255,122,34,0.1)' },
  areaLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 },
  areaName: { fontSize: 15, fontWeight: '500', color: '#1F2937' },
  areaNameSelected: { color: COLORS.primary, fontWeight: '700' },
  checkCircle: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: '#EAE5E1',
    justifyContent: 'center', alignItems: 'center',
  },
  checkCircleSelected: { backgroundColor: COLORS.primary },
  bottomSaveBtn: { marginHorizontal: 20, marginTop: 12, marginBottom: 30 },
});

export default WorkerCategoriesScreen;
