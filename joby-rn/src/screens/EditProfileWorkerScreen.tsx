import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
  Image,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { displayImageUrl } from '../utils/displayImageUrl';
import { getWorkerAuthUser, refreshWorkerAuthUser } from '../auth/workerSession';
import { WorkerModel } from '../models/WorkerModel';
import { AreaModel } from '../models/AreaModel';
import { WorkerService } from '../services/workerService';
import { AreaService } from '../services/areaService';
import { AVAILABLE_CITIES } from '../services/locationServiceFlutter';
import { SupabaseStorageService } from '../services/supabaseStorageService';
import { COLORS } from '../utils/constants';
import { Icon } from '../components/ui/Icon';
import { UseMyLocation } from '../components/UseMyLocation';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Rating } from '../components/ui/Rating';
import { FONT } from '../constants/design';
import { PressableScale } from '../components/ui/PressableScale';

const ARGENTINA_PROVINCES = [
  'Buenos Aires', 'Ciudad Autónoma de Buenos Aires', 'Catamarca', 'Chaco', 'Chubut',
  'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja',
  'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis',
  'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán',
];

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const normalizeProvinceName = (province: string) => {
  const normalized = normalizeText(province);
  const exact = ARGENTINA_PROVINCES.find((item) => normalizeText(item) === normalized);
  if (exact) return exact;

  if (normalized === 'caba') return 'Ciudad Autónoma de Buenos Aires';

  const partial = ARGENTINA_PROVINCES.find((item) =>
    normalized.includes(normalizeText(item)) || normalizeText(item).includes(normalized)
  );
  return partial || province;
};

const toComparableProvince = (province: string) => normalizeText(normalizeProvinceName(province));

const EditProfileWorkerScreen: React.FC = () => {
  const router = useRouter();
  const [worker, setWorker] = useState<WorkerModel | null>(null);
  const [allAreas, setAllAreas] = useState<AreaModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Editable fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [profession, setProfession] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [showProvinceSuggestions, setShowProvinceSuggestions] = useState(false);
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [selectedAreaIds, setSelectedAreaIds] = useState<string[]>([]);

  const provinceSuggestions = useMemo(() => {
    const query = normalizeText(province);
    // Con la provincia ya elegida la lista solo molesta.
    if (ARGENTINA_PROVINCES.some((item) => normalizeText(item) === query)) return [];
    return ARGENTINA_PROVINCES
      .filter((item) => !query || normalizeText(item).includes(query))
      .slice(0, 12);
  }, [province]);

  const citySuggestions = useMemo(() => {
    const query = normalizeText(city);
    const selectedProvince = province ? toComparableProvince(province) : '';
    if (AVAILABLE_CITIES.some((item) => normalizeText(item.name) === query)) return [];

    return AVAILABLE_CITIES
      .filter((item) => {
        const matchesCity = !query || normalizeText(item.name).includes(query);
        if (!matchesCity) return false;
        if (!selectedProvince) return true;
        return toComparableProvince(item.province) === selectedProvince;
      })
      .slice(0, 10);
  }, [city, province]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const user = (await refreshWorkerAuthUser()) || getWorkerAuthUser();
      if (!user) {
        router.replace('/(auth)/worker-login');
        return;
      }

      const workerByUid = await WorkerService.getWorkerById(user.id);
      const workerByEmail = !workerByUid && user.email
        ? await WorkerService.getWorkerByEmail(user.email)
        : null;
      const workerData = workerByUid || workerByEmail;
      if (workerData) {
        setWorker(workerData);
        setName(workerData.name);
        setDescription(workerData.description);
        setPhone(workerData.phone);
        setProfession(workerData.profession || '');
        setCity(workerData.city || '');
        setProvince(workerData.province || '');
        setSelectedAreaIds(workerData.areaIds);
      }

      const areas = await AreaService.getAreasOnce();
      setAllAreas(areas);
    } catch (e) {
      console.error('Error cargando datos:', e);
      Alert.alert('Error', 'No se pudieron cargar los datos del perfil');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!worker) return;
    if (!name.trim()) {
      Alert.alert('Error', 'El nombre es obligatorio');
      return;
    }

    setIsSaving(true);
    try {
      const updatedWorker: WorkerModel = {
        ...worker,
        name: name.trim(),
        description: description.trim(),
        phone: phone.trim(),
        profession: profession.trim(),
        city: city.trim(),
        province: province.trim(),
        areaIds: selectedAreaIds,
      };

      await WorkerService.updateWorker(worker.id, updatedWorker);
      router.replace('/worker/home');
    } catch (e) {
      console.error('Error al guardar:', e);
      Alert.alert('Error', 'No se pudo guardar el perfil');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleArea = (areaId: string) => {
    setSelectedAreaIds((prev) =>
      prev.includes(areaId)
        ? prev.filter((id) => id !== areaId)
        : [...prev, areaId]
    );
  };

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);

  const uploadSelectedPhoto = async (uri: string, mimeType?: string) => {
    if (!worker) return;
    setLocalImageUri(uri);
    const downloadUrl = await SupabaseStorageService.uploadProfileImage(uri, {
      contentType: mimeType ?? undefined,
    });
    await WorkerService.updateWorker(worker.id, { ...worker, imageUrl: downloadUrl });
    setWorker({ ...worker, imageUrl: downloadUrl });
    Alert.alert('Éxito', 'Foto actualizada');
  };

  const openGallery = async () => {
    try {
      setIsUploadingPhoto(true);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      await uploadSelectedPhoto(asset.uri, asset.mimeType ?? undefined);
    } catch (err: any) {
      const msg = err?.message || String(err) || 'Error desconocido';
      Alert.alert('Error al subir foto', msg);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const openCamera = async () => {
    try {
      setIsUploadingPhoto(true);
      const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();
      if (!cameraPermission.granted) {
        Alert.alert('Permisos', 'Se necesita acceso a la cámara para sacar la foto');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        cameraType: ImagePicker.CameraType.front,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      await uploadSelectedPhoto(asset.uri, asset.mimeType ?? undefined);
    } catch (err: any) {
      const msg = err?.message || String(err) || 'Error desconocido';
      Alert.alert('Error al subir foto', msg);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleChangePhoto = async () => {
    if (!worker) return;

    try {
      if (Platform.OS === 'web') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async (e: any) => {
          const file = e.target?.files?.[0];
          if (!file) return;
          setIsUploadingPhoto(true);
          try {
            const uri = URL.createObjectURL(file);
            setLocalImageUri(uri);
            const downloadUrl = await SupabaseStorageService.uploadProfileImage(file);
            const updatedWorker = { ...worker, imageUrl: downloadUrl };
            await WorkerService.updateWorker(worker.id, updatedWorker);
            setWorker(updatedWorker);
            Alert.alert('Éxito', 'Foto actualizada');
          } catch (err) {
            console.error('Error uploading photo:', err);
            Alert.alert('Error', 'No se pudo subir la foto');
          } finally {
            setIsUploadingPhoto(false);
          }
        };
        input.click();
      } else {
        Alert.alert('Cambiar foto', 'Elegí cómo querés actualizar tu foto de perfil', [
          { text: 'Galería', onPress: () => void openGallery() },
          { text: 'Cámara', onPress: () => void openCamera() },
          { text: 'Cancelar', style: 'cancel' },
        ]);
      }
    } catch (err: any) {
      console.error('Error cambiando foto:', err);
      const msg = err?.message || String(err) || 'Error desconocido';
      Alert.alert('Error al subir foto', msg);
    } finally {
      setIsUploadingPhoto(false);
    }
  };


  if (isLoading) {
    return (
      <View style={st.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={st.loadingText}>Cargando perfil...</Text>
      </View>
    );
  }

  return (
    <View style={st.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8F6F4" />

      <ScreenHeader
        title="Editar perfil"
        fallback="/worker/home"
        right={
          <PressableScale onPress={handleSave} disabled={isSaving} style={st.saveButton}>
            <Text style={st.saveButtonText}>{isSaving ? '...' : 'Guardar'}</Text>
          </PressableScale>
        }
      />

      <ScrollView style={st.content} contentContainerStyle={st.column} showsVerticalScrollIndicator={false}>
        {/* Profile Image */}
        <View style={st.imageSection}>
          {(localImageUri || worker?.imageUrl) ? (
            <Image source={{ uri: localImageUri || displayImageUrl(worker?.imageUrl) || undefined }} style={st.profileImage} />
          ) : (
            <View style={st.profileImagePlaceholder}>
              <Text style={st.profileInitial}>{name?.charAt(0).toUpperCase() || '?'}</Text>
            </View>
          )}
          <TouchableOpacity style={st.changePhotoButton} onPress={handleChangePhoto} disabled={isUploadingPhoto}>
            <Text style={st.changePhotoText}>{isUploadingPhoto ? 'Subiendo...' : 'Cambiar foto'}</Text>
          </TouchableOpacity>
        </View>

        {/* Readonly Fields */}
        <View style={st.sectionCard}>
          <Text style={st.sectionLabel}>Información de cuenta</Text>
          <View style={st.readonlyRow}>
            <Text style={st.readonlyLabel}>Email</Text>
            <Text style={st.readonlyValue}>{worker?.email || '-'}</Text>
          </View>
          <View style={st.readonlyRow}>
            <Text style={st.readonlyLabel}>Estado</Text>
            <View style={[st.statusChip, { backgroundColor: worker?.status === 'approved' ? '#D1FAE5' : '#FEF3C7' }]}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: worker?.status === 'approved' ? '#059669' : '#D97706' }}>
                {worker?.status === 'approved' ? 'Aprobado' : worker?.status === 'pending' ? 'Pendiente' : worker?.status || '-'}
              </Text>
            </View>
          </View>
          <View style={st.readonlyRow}>
            <Text style={st.readonlyLabel}>Categoría</Text>
            <Text style={st.readonlyValue}>{worker?.category || '-'}</Text>
          </View>
          <View style={st.readonlyRow}>
            <Text style={st.readonlyLabel}>Opiniones</Text>
            <Rating value={worker?.rating ?? 0} empty="Sin opiniones" />
          </View>
        </View>

        {/* Editable Personal Info */}
        <View style={st.sectionCard}>
          <Text style={st.sectionLabel}>Datos personales</Text>

          <View style={st.inputGroup}>
            <Text style={st.label}>Nombre</Text>
            <TextInput style={st.input} value={name} onChangeText={setName} placeholder="Tu nombre completo" placeholderTextColor="#9CA3AF" />
          </View>

          <View style={st.inputGroup}>
            <Text style={st.label}>Profesión</Text>
            <TextInput style={st.input} value={profession} onChangeText={setProfession} placeholder="Ej: Plomero, Electricista..." placeholderTextColor="#9CA3AF" />
          </View>

          <View style={st.inputGroup}>
            <Text style={st.label}>Descripción</Text>
            <TextInput
              style={[st.input, st.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Describe tus servicios..."
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={st.inputGroup}>
            <Text style={st.label}>Teléfono</Text>
            <TextInput style={st.input} value={phone} onChangeText={setPhone} placeholder="+54 11 1234-5678" placeholderTextColor="#9CA3AF" keyboardType="phone-pad" />
          </View>
        </View>

        {/* Location Section */}
        <View style={st.sectionCard}>
          <Text style={st.sectionLabel}><Icon name="map-marker-outline" size={16} color="#C2410C" /> Ubicación</Text>

          <UseMyLocation
            onFound={(place) => {
              setProvince(normalizeProvinceName(place.province));
              setCity(place.city);
              // Alcanza con la zona (cerca de 1 km): no hace falta guardar el punto exacto.
              const location = { latitude: Number(place.latitude.toFixed(2)), longitude: Number(place.longitude.toFixed(2)) };
              setWorker((current) => (current ? { ...current, location } : current));
              setShowProvinceSuggestions(false);
              setShowCitySuggestions(false);
            }}
          />

          <View style={st.inputGroup}>
            <Text style={st.label}>Provincia</Text>
            <TextInput
              style={st.input}
              value={province}
              onChangeText={(value) => {
                setProvince(value);
                setShowProvinceSuggestions(true);
              }}
              onFocus={() => setShowProvinceSuggestions(true)}
              placeholder="Tu provincia"
              placeholderTextColor="#9CA3AF"
            />
            {showProvinceSuggestions && provinceSuggestions.length > 0 && (
              <View style={st.suggestionsDropdown}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
                  {provinceSuggestions.map((item) => (
                    <TouchableOpacity
                      key={item}
                      style={st.suggestionItem}
                      onPress={() => {
                        setProvince(item);
                        setShowProvinceSuggestions(false);
                        setShowCitySuggestions(true);
                      }}
                    >
                      <Text style={st.suggestionText}>{item}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          <View style={st.inputGroup}>
            <Text style={st.label}>Ciudad</Text>
            <TextInput
              style={st.input}
              value={city}
              onChangeText={(value) => {
                setCity(value);
                setShowCitySuggestions(true);
              }}
              onFocus={() => setShowCitySuggestions(true)}
              placeholder="Tu ciudad"
              placeholderTextColor="#9CA3AF"
            />
            {showCitySuggestions && citySuggestions.length > 0 && (
              <View style={st.suggestionsDropdown}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
                  {citySuggestions.map((item) => (
                    <TouchableOpacity
                      key={`${item.province}-${item.name}`}
                      style={st.suggestionItem}
                      onPress={() => {
                        setCity(item.name);
                        if (!province.trim()) {
                          setProvince(normalizeProvinceName(item.province));
                        }
                        setShowCitySuggestions(false);
                      }}
                    >
                      <Text style={st.suggestionText}>{item.name}</Text>
                      <Text style={st.suggestionSubtext}>{normalizeProvinceName(item.province)}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
        </View>

        {/* Areas Selection */}
        <View style={st.sectionCard}>
          <Text style={st.sectionLabel}><Icon name="hammer-wrench" size={16} color="#C2410C" /> Rubros</Text>
          <Text style={st.sectionSubtitle}>Elegí los rubros en los que trabajás</Text>
          <View style={st.areasGrid}>
            {allAreas.map((area) => (
              <TouchableOpacity
                key={area.id}
                style={[st.areaChip, selectedAreaIds.includes(area.id) && st.areaChipSelected]}
                onPress={() => toggleArea(area.id)}
              >
                <Text style={[st.areaChipText, selectedAreaIds.includes(area.id) && st.areaChipTextSelected]}>
                  {area.icon} {area.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Save Button */}
        <TouchableOpacity
          style={[st.saveMainButton, isSaving && st.disabledButton]}
          onPress={handleSave}
          disabled={isSaving}
        >
          <Text style={st.saveMainButtonText}>{isSaving ? 'Guardando...' : 'Guardar Cambios'}</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
};

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F6F4' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F6F4' },
  loadingText: { marginTop: 12, fontSize: 16, color: '#6B7280' },
  saveButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: 'rgba(28,20,16,0.22)' },
  saveButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  content: { flex: 1 },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },

  // Image
  imageSection: { alignItems: 'center', paddingVertical: 24, backgroundColor: '#FFFFFF', marginBottom: 12, borderRadius: 20, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: '#EAE5E1', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3 },
  profileImage: { width: 100, height: 100, borderRadius: 50, marginBottom: 12 },
  profileImagePlaceholder: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: COLORS.primary,
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  profileInitial: { fontSize: 40, fontWeight: 'bold', color: '#FFFFFF' },
  changePhotoButton: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: COLORS.primary, backgroundColor: '#FFF1E7' },
  changePhotoText: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },

  // Section card
  sectionCard: {
    backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 20, padding: 20, marginBottom: 12,
    borderWidth: 1, borderColor: '#EAE5E1', shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3,
  },
  sectionLabel: { fontSize: 17, fontFamily: FONT.bold, color: '#1F2937', marginBottom: 14 },
  sectionSubtitle: { fontSize: 13, color: '#6B7280', marginBottom: 12 },

  // Readonly
  readonlyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  readonlyLabel: { fontSize: 14, color: '#6B7280' },
  readonlyValue: { fontSize: 14, fontWeight: '600', color: '#1F2937' },
  statusChip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 24 },

  // Form
  inputGroup: { marginBottom: 14 },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#EAE5E1', borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: '#1F2937',
  },
  suggestionsDropdown: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#EAE5E1',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  suggestionItem: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  suggestionText: { fontSize: 14, color: '#1F2937', fontWeight: '600' },
  suggestionSubtext: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  textArea: { height: 100, textAlignVertical: 'top' },

  // Areas
  areasGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  areaChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: '#EAE5E1', backgroundColor: '#F9FAFB' },
  areaChipSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  areaChipText: { fontSize: 14, color: '#374151', fontWeight: '500' },
  areaChipTextSelected: { color: '#FFFFFF' },

  // Save
  saveMainButton: { backgroundColor: COLORS.primary, marginHorizontal: 20, paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 8, shadowColor: '#111827', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 14, elevation: 4 },
  disabledButton: { opacity: 0.6 },
  saveMainButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
});

export default EditProfileWorkerScreen;
