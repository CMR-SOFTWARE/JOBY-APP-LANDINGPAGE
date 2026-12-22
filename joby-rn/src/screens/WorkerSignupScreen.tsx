import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  ActivityIndicator,
  Linking,
  BackHandler,
  type TextInputProps,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { PRIVACY_POLICY_URL } from '../constants/locationDisclosure';
import { requestForegroundLocationPermissionAfterInAppDisclosure } from '../utils/requestForegroundLocationPermission';
import AvisoUbicacion from '../components/AvisoUbicacion';
import { SUPPORT_PHONE } from '../constants/contact';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { workerSupabase } from '../config/supabase';
import { AreaModel } from '../models/AreaModel';
import { AreaService } from '../services/areaService';
import { AVAILABLE_CITIES } from '../services/locationServiceFlutter';
import { areaIconName } from '../utils/areaIcon';
import { COLORS } from '../utils/constants';
import { birthDateError, formatBirthDate, MIN_AGE } from '../utils/age';
import { profileSourceToBase64 } from '../utils/imageUriForUpload';
import { messageFromFunctionsInvokeError } from '../utils/functionsInvokeErrorMessage';
import { BackButton } from '../components/ui/BackButton';
import { Entrance } from '../components/ui/Entrance';
import { Icon, type IconName } from '../components/ui/Icon';
import { PressableScale } from '../components/ui/PressableScale';
import { HelpButton } from '../components/ui/HelpButton';

const STEPS = [
  { title: '¿Quién sos?', text: 'Empecemos con tus datos.' },
  { title: '¿Qué trabajo hacés?', text: 'Así te encuentran los clientes que te necesitan.' },
  { title: '¿Dónde trabajás?', text: 'Te mostramos a clientes de tu zona.' },
  { title: '¿Cómo te contactan?', text: 'Los clientes te van a escribir a este número.' },
  { title: 'Creá tu acceso', text: 'Con esto vas a entrar a Joby cuando te aprobemos.' },
];

const CATEGORIES: { id: string; label: string; icon: IconName }[] = [
  { id: 'Particular', label: 'Por mi cuenta', icon: 'account-hard-hat-outline' },
  { id: 'Local', label: 'Tengo un local', icon: 'storefront-outline' },
];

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

  const partial = ARGENTINA_PROVINCES.find((item) =>
    normalized.includes(normalizeText(item)) || normalizeText(item).includes(normalized)
  );
  return partial || province;
};

const toComparableProvince = (province: string) => {
  if (normalizeText(province) === 'caba') return normalizeText('Ciudad Autónoma de Buenos Aires');
  return normalizeText(normalizeProvinceName(province));
};

/** Límite aproximado de body JSON en Edge Function (~6MB en base64). */
const MAX_PROFILE_IMAGE_BASE64_LEN = 6_000_000;

const WorkerSignupScreen: React.FC = () => {
  const TERMS_URL = PRIVACY_POLICY_URL;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  /** Ya tocó Continuar en este paso: recién ahí se marcan los errores. */
  const [tried, setTried] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Form state
  const [category, setCategory] = useState<string>('Particular');
  const [businessName, setBusinessName] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [cuil, setCuil] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [description, setDescription] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Areas
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [selectedAreaIds, setSelectedAreaIds] = useState<string[]>([]);
  const [isLoadingAreas, setIsLoadingAreas] = useState(true);
  const [areaSearch, setAreaSearch] = useState('');

  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [showProvincePicker, setShowProvincePicker] = useState(false);
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [profileImageUri, setProfileImageUri] = useState<string | null>(null);
  const [profileImageSource, setProfileImageSource] = useState<string | Blob | null>(null);
  /** Mime reportado por el picker (necesario en Android para subir bien a Supabase). */
  const [profileImageMimeHint, setProfileImageMimeHint] = useState<string | undefined>();
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showAvisoUbicacion, setShowAvisoUbicacion] = useState(false);

  useEffect(() => {
    const unsub = AreaService.getAreas((loaded) => {
      setAreas(loaded);
      setIsLoadingAreas(false);
    });
    return () => unsub();
  }, []);

  const citySuggestions = useMemo(() => {
    const cityQuery = normalizeText(city);
    if (!cityQuery) return [];

    const selectedProvince = province ? toComparableProvince(province) : '';

    return AVAILABLE_CITIES
      .filter((item) => {
        const matchesCity = normalizeText(item.name).includes(cityQuery);
        if (!matchesCity) return false;

        if (!selectedProvince) return true;
        return toComparableProvince(item.province) === selectedProvince;
      })
      .slice(0, 8);
  }, [city, province]);

  const completeLocationFromCoords = async (lat: number, lng: number) => {
    let detectedProvince = '';
    let detectedCity = '';

    try {
      const [geo] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (geo) {
        detectedProvince = geo.region || geo.subregion || '';
        detectedCity = geo.city || geo.district || geo.subregion || '';
      }
    } catch {
      // continue with web fallback
    }

    if (Platform.OS === 'web' && (!detectedProvince || !detectedCity)) {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
        );
        if (response.ok) {
          const data = await response.json();
          const address = data?.address || {};

          detectedProvince = detectedProvince || address.state || address.region || '';
          detectedCity =
            detectedCity ||
            address.city ||
            address.town ||
            address.village ||
            address.municipality ||
            address.county ||
            '';
        }
      } catch {
        // keep empty if fallback fails
      }
    }

    if (detectedProvince) {
      const normalizedProvince = normalizeProvinceName(detectedProvince);
      setProvince(normalizedProvince);
      detectedProvince = normalizedProvince;
    }
    if (detectedCity) setCity(detectedCity);

    if (!detectedProvince && !detectedCity) {
      return null;
    }

    return { province: detectedProvince, city: detectedCity };
  };

  const applyPickedImage = (asset: ImagePicker.ImagePickerAsset & { file?: Blob }) => {
    setProfileImageUri(asset.uri);
    setProfileImageMimeHint(asset.mimeType ?? undefined);
    // En web, usar File/Blob evita "Failed to fetch" con URIs locales del picker.
    if (Platform.OS === 'web' && asset.file) {
      setProfileImageSource(asset.file);
    } else {
      setProfileImageSource(asset.uri);
    }
  };

  const pickFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled && result.assets.length > 0) {
        applyPickedImage(result.assets[0] as ImagePicker.ImagePickerAsset & { file?: Blob });
      }
    } catch (e) {
      Alert.alert('Error', 'No se pudo seleccionar la imagen');
    }
  };

  const takePhoto = async () => {
    try {
      const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();
      if (!cameraPermission.granted) {
        Alert.alert('Permisos', 'Se necesita acceso a la cámara para sacar la foto');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        cameraType: ImagePicker.CameraType.front,
      });
      if (!result.canceled && result.assets.length > 0) {
        applyPickedImage(result.assets[0] as ImagePicker.ImagePickerAsset & { file?: Blob });
      }
    } catch {
      Alert.alert('Error', 'No se pudo tomar la foto');
    }
  };

  const handlePickImage = async () => {
    if (Platform.OS === 'web') {
      await pickFromGallery();
      return;
    }
    Alert.alert('Foto de perfil', 'Elegí cómo querés cargar tu foto', [
      { text: 'Galería', onPress: () => void pickFromGallery() },
      { text: 'Cámara', onPress: () => void takePhoto() },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const readLocation = async () => {
    setIsGettingLocation(true);
    setLocationNotice(null);
    try {
      const coords =
        Platform.OS === 'web'
          ? await new Promise<GeolocationCoordinates>((resolve, reject) =>
              navigator.geolocation.getCurrentPosition((pos) => resolve(pos.coords), reject, { timeout: 10000, enableHighAccuracy: true })
            )
          : (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
      setLocationCoords({ lat: coords.latitude, lng: coords.longitude });
      const found = await completeLocationFromCoords(coords.latitude, coords.longitude);
      setShowCitySuggestions(false);
      setLocationNotice(
        found?.province && found.city
          ? 'Encontramos tu ubicación. Revisá que esté bien.'
          : 'Guardamos tu ubicación. Completá los datos que falten.'
      );
    } catch {
      setLocationNotice('No pudimos obtener tu ubicación. Completá los datos a mano.');
    } finally {
      setIsGettingLocation(false);
    }
  };

  const handleGetLocation = async () => {
    if (Platform.OS === 'web') return readLocation();
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === 'granted') return readLocation();
    // Google Play exige este aviso antes del permiso del sistema.
    setShowAvisoUbicacion(true);
  };

  const handleAvisoUbicacionAceptar = async () => {
    setShowAvisoUbicacion(false);
    const allowed = await requestForegroundLocationPermissionAfterInAppDisclosure().catch(() => false);
    if (allowed) await readLocation();
    else setLocationNotice('Sin el permiso no podemos ubicarte. Completá los datos a mano.');
  };

  const isBusiness = category === 'Local';
  // Los elegidos quedan siempre a la vista, aunque no coincidan con la búsqueda.
  const visibleAreas = areas.filter(
    (area) => selectedAreaIds.includes(area.id) || normalizeText(area.name).includes(normalizeText(areaSearch))
  );

  const toggleArea = (areaId: string) => {
    setSelectedAreaIds((prev) =>
      prev.includes(areaId) ? prev.filter((id) => id !== areaId) : [...prev, areaId]
    );
  };

  const handleOpenTerms = async () => {
    try {
      await Linking.openURL(TERMS_URL);
    } catch {
      Alert.alert('Error', 'No se pudo abrir términos y condiciones');
    }
  };

  const finishRegistration = async () => {
    setIsLoading(true);
    setSubmitError(null);
    try {
      // La foto va en base64 a `register-worker`, que crea el usuario, la sube y guarda el perfil como pendiente.
      let photo: { base64: string; mime: string } | undefined;
      if (profileImageSource) {
        photo = await profileSourceToBase64(profileImageSource, profileImageMimeHint).catch((e) => {
          console.warn('[Registro] foto:', e);
          return undefined;
        });
        if (!photo || photo.base64.length > MAX_PROFILE_IMAGE_BASE64_LEN) {
          setProfileImageUri(null);
          setProfileImageSource(null);
          setSubmitError('No pudimos usar esa foto. Elegí otra en el paso anterior, o tocá "Enviar solicitud" para seguir sin foto.');
          return;
        }
      }

      const personName = `${lastName.trim()}, ${firstName.trim()}`;
      const { data, error } = await workerSupabase.functions.invoke<{ ok?: boolean; error?: string }>('register-worker', {
        body: {
          email: email.trim().toLowerCase(),
          password,
          birthDate,
          profileImageBase64: photo?.base64,
          profileImageMime: photo?.mime,
          worker: {
            name: isBusiness ? businessName.trim() : personName,
            ownerName: isBusiness ? personName : undefined,
            phone: phone.trim(),
            document: cuil.trim(),
            category,
            description: description.trim(),
            areaIds: selectedAreaIds,
            city: city.trim(),
            province: province.trim(),
            location: { latitude: locationCoords?.lat ?? 0, longitude: locationCoords?.lng ?? 0 },
          },
        },
      });
      if (error) throw new Error(await messageFromFunctionsInvokeError(error));
      if (!data?.ok) throw new Error(data?.error || 'No se pudo completar el registro.');

      // Tiene que esperar la aprobación antes de usar la app como trabajador.
      await workerSupabase.auth.signOut().catch(() => {});
      setSent(true);
    } catch (e) {
      console.error('[Registro]', e);
      const message = e instanceof Error ? e.message : '';
      setSubmitError(message || 'No pudimos enviar la solicitud. Revisá tu conexión y probá de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  /** Lo que falta en cada paso: { campo: mensaje }. Vacío si se puede seguir. */
  const problemsAt = (index: number): Record<string, string> => {
    const found: Record<string, string> = {};
    const digits = (value: string) => value.replace(/\D/g, '').length;
    if (index === 0) {
      if (!firstName.trim()) found.firstName = 'Ingresá tu nombre';
      if (!lastName.trim()) found.lastName = 'Ingresá tu apellido';
      const ageProblem = birthDateError(birthDate);
      if (ageProblem) found.birthDate = ageProblem;
      if (digits(cuil) !== 11) found.cuil = 'El CUIL tiene 11 números';
    } else if (index === 1) {
      if (isBusiness && !businessName.trim()) found.businessName = 'Ingresá el nombre del local';
      if (selectedAreaIds.length === 0) found.areas = 'Elegí al menos un rubro';
    } else if (index === 2) {
      if (!province.trim()) found.province = 'Elegí tu provincia';
      if (!city.trim()) found.city = 'Ingresá tu ciudad o localidad';
    } else if (index === 3) {
      if (digits(phone) < 10) found.phone = 'Ingresá el número completo, con código de área';
    } else {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = 'Revisá el correo electrónico';
      if (password.length < 6) found.password = 'Usá al menos 6 caracteres';
      if (!acceptedTerms) found.terms = 'Aceptá los términos y condiciones para seguir';
    }
    return found;
  };

  const handleNext = () => {
    const found = problemsAt(step);
    setTried(true);
    if (Object.keys(found).length > 0) return;
    if (step === STEPS.length - 1) return void finishRegistration();
    setTried(false);
    setStep(step + 1);
  };

  const handleBack = useCallback(() => {
    if (isLoading) return;
    if (step > 0 && !sent) {
      setTried(false);
      setSubmitError(null);
      setStep(step - 1);
    } else if (!sent && router.canGoBack()) router.back();
    else router.replace('/');
  }, [isLoading, step, sent, router]);

  // El botón de volver del teléfono retrocede un paso, igual que el de la pantalla.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack]);

  // Los errores aparecen al tocar Continuar y se van solos al corregir.
  const problems = tried ? problemsAt(step) : {};

  const field = (key: string, label: string, props: TextInputProps, hint?: string) => (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        style={[s.input, problems[key] ? s.inputError : null]}
        placeholderTextColor="#6B7280"
        accessibilityLabel={label}
        {...props}
      />
      {problems[key] ? <Text style={s.error}>{problems[key]}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <>
            {field('firstName', 'Nombre', { value: firstName, onChangeText: setFirstName, autoComplete: 'given-name' })}
            {field('lastName', 'Apellido', { value: lastName, onChangeText: setLastName, autoComplete: 'family-name' })}
            {field(
              'birthDate',
              'Fecha de nacimiento',
              {
                value: birthDate,
                onChangeText: (value) => setBirthDate(formatBirthDate(value)),
                placeholder: 'DD/MM/AAAA',
                keyboardType: 'number-pad',
                maxLength: 10,
              },
              `Tenés que ser mayor de ${MIN_AGE} años. No guardamos la fecha.`
            )}
            {field(
              'cuil',
              'CUIL',
              { value: cuil, onChangeText: setCuil, placeholder: '20-12345678-9', keyboardType: 'number-pad', maxLength: 13 },
              'Lo usamos para verificar tu identidad. Los clientes no lo ven.'
            )}
          </>
        );
      case 1:
        return (
          <>
            <View style={s.field}>
              <Text style={s.label}>¿Cómo trabajás?</Text>
              <View style={s.options} accessibilityRole="radiogroup">
                {CATEGORIES.map((option) => {
                  const selected = category === option.id;
                  return (
                    <PressableScale
                      key={option.id}
                      style={[s.option, selected && s.optionSelected]}
                      onPress={() => setCategory(option.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                    >
                      <Icon name={option.icon} size={26} color={selected ? '#C2410C' : '#6B7280'} />
                      <Text style={[s.optionText, selected && s.optionTextSelected]}>{option.label}</Text>
                    </PressableScale>
                  );
                })}
              </View>
            </View>
            {isBusiness
              ? field(
                  'businessName',
                  'Nombre del local',
                  { value: businessName, onChangeText: setBusinessName, placeholder: 'Por ejemplo: Ferretería El Tornillo' },
                  'Es el nombre que ven los clientes. El tuyo lo guardamos solo para nosotros.'
                )
              : null}
            <View style={s.field}>
              <Text style={s.label}>Rubros</Text>
              <Text style={s.hint}>
                {selectedAreaIds.length > 0 ? `Elegiste ${selectedAreaIds.length}. Podés sumar más.` : 'Podés elegir más de uno.'}
              </Text>
              {areas.length > 8 ? (
                <View style={s.search}>
                  <Icon name="magnify" size={22} color="#6B7280" />
                  <TextInput
                    style={s.searchInput}
                    value={areaSearch}
                    onChangeText={setAreaSearch}
                    placeholder="Buscar rubro"
                    placeholderTextColor="#6B7280"
                    accessibilityLabel="Buscar rubro"
                  />
                </View>
              ) : null}
              {areas.length > 0 && visibleAreas.length === 0 ? (
                <Text style={s.hint}>No encontramos ese rubro. Probá con otra palabra o escribinos desde Ayuda.</Text>
              ) : null}
              {isLoadingAreas ? <ActivityIndicator color={COLORS.primary} style={s.loading} /> : null}
              {!isLoadingAreas && areas.length === 0 ? (
                <Text style={s.error}>No pudimos cargar los rubros. Revisá tu conexión y volvé a entrar.</Text>
              ) : null}
              <View style={s.chips}>
                {visibleAreas.map((area) => {
                  const selected = selectedAreaIds.includes(area.id);
                  return (
                    <PressableScale
                      key={area.id}
                      style={[s.chip, selected && s.chipSelected]}
                      onPress={() => toggleArea(area.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                    >
                      <Icon name={selected ? 'check' : areaIconName(area.name)} size={18} color={selected ? '#FFFFFF' : '#C2410C'} />
                      <Text style={[s.chipText, selected && s.chipTextSelected]}>{area.name}</Text>
                    </PressableScale>
                  );
                })}
              </View>
              {problems.areas ? <Text style={s.error}>{problems.areas}</Text> : null}
            </View>
            {field('description', 'Contá qué hacés (opcional)', {
              value: description,
              onChangeText: setDescription,
              placeholder: 'Por ejemplo: instalaciones y arreglos, 10 años de experiencia',
              multiline: true,
              style: [s.input, s.textArea],
            })}
          </>
        );
      case 2:
        return (
          <>
            <PressableScale style={s.secondary} onPress={() => void handleGetLocation()} disabled={isGettingLocation}>
              {isGettingLocation ? <ActivityIndicator color="#C2410C" /> : <Icon name="crosshairs-gps" size={22} color="#C2410C" />}
              <Text style={s.secondaryText}>{isGettingLocation ? 'Buscando…' : 'Usar mi ubicación actual'}</Text>
            </PressableScale>
            {locationNotice ? <Text style={s.hint}>{locationNotice}</Text> : null}
            <View style={s.field}>
              <Text style={s.label}>Provincia</Text>
              <PressableScale
                style={[s.input, s.select, problems.province ? s.inputError : null]}
                onPress={() => setShowProvincePicker(!showProvincePicker)}
                accessibilityLabel={`Provincia: ${province || 'sin elegir'}`}
                accessibilityState={{ expanded: showProvincePicker }}
              >
                <Text style={province ? s.selectText : s.selectPlaceholder}>{province || 'Elegí tu provincia'}</Text>
                <Icon name={showProvincePicker ? 'chevron-up' : 'chevron-down'} size={24} color="#6B7280" />
              </PressableScale>
              {showProvincePicker ? (
                <ScrollView nestedScrollEnabled style={s.dropdown} keyboardShouldPersistTaps="handled">
                  {ARGENTINA_PROVINCES.map((p) => (
                    <TouchableOpacity
                      key={p}
                      style={[s.dropdownItem, province === p && s.dropdownItemSelected]}
                      onPress={() => {
                        setProvince(p);
                        setShowProvincePicker(false);
                      }}
                    >
                      <Text style={s.selectText}>{p}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : null}
              {problems.province ? <Text style={s.error}>{problems.province}</Text> : null}
            </View>
            {field('city', 'Ciudad o localidad', {
              value: city,
              onChangeText: (value) => {
                setCity(value);
                setShowCitySuggestions(true);
              },
              placeholder: 'Por ejemplo: San Nicolás',
            })}
            {showCitySuggestions && citySuggestions.length > 0 ? (
              <ScrollView nestedScrollEnabled style={s.dropdown} keyboardShouldPersistTaps="handled">
                {citySuggestions.map((item) => (
                  <TouchableOpacity
                    key={`${item.province}-${item.name}`}
                    style={s.dropdownItem}
                    onPress={() => {
                      setCity(item.name);
                      if (!province) setProvince(normalizeProvinceName(item.province));
                      setShowCitySuggestions(false);
                    }}
                  >
                    <Text style={s.selectText}>{item.name}</Text>
                    <Text style={s.hint}>{normalizeProvinceName(item.province)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
          </>
        );
      case 3:
        return (
          <>
            {field(
              'phone',
              'Teléfono con WhatsApp',
              { value: phone, onChangeText: setPhone, placeholder: '3364 123456', keyboardType: 'phone-pad', autoComplete: 'tel' },
              'Con código de área, sin 0 ni 15. Ahí te avisamos cuando te aprobemos.'
            )}
            <View style={s.field}>
              <Text style={s.label}>{isBusiness ? 'Foto o logo del local (opcional)' : 'Foto de perfil (opcional)'}</Text>
              <View style={s.photoRow}>
                {profileImageUri ? (
                  <Image source={{ uri: profileImageUri }} style={s.photo} accessibilityLabel="Tu foto de perfil" />
                ) : (
                  <View style={[s.photo, s.photoEmpty]}>
                    <Icon name="account-outline" size={40} color="#6B7280" />
                  </View>
                )}
                <PressableScale style={[s.secondary, s.photoButton]} onPress={() => void handlePickImage()}>
                  <Icon name="camera-outline" size={22} color="#C2410C" />
                  <Text style={s.secondaryText}>{profileImageUri ? 'Cambiar foto' : 'Elegir foto'}</Text>
                </PressableScale>
              </View>
              <Text style={s.hint}>
                {isBusiness ? 'Así los clientes reconocen tu local.' : 'Una foto clara de tu cara genera más confianza.'}
              </Text>
            </View>
          </>
        );
      default:
        return (
          <>
            {field('email', 'Correo electrónico', {
              value: email,
              onChangeText: setEmail,
              placeholder: 'nombre@correo.com',
              keyboardType: 'email-address',
              autoCapitalize: 'none',
              autoComplete: 'email',
            })}
            <View style={s.field}>
              <Text style={s.label}>Contraseña</Text>
              <View>
                <TextInput
                  style={[s.input, s.passwordInput, problems.password ? s.inputError : null]}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="new-password"
                  accessibilityLabel="Contraseña"
                />
                <TouchableOpacity
                  style={s.eye}
                  onPress={() => setShowPassword(!showPassword)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={24} color="#6B7280" />
                </TouchableOpacity>
              </View>
              {problems.password ? (
                <Text style={s.error}>{problems.password}</Text>
              ) : (
                <Text style={s.hint}>Al menos 6 caracteres. Tocá el ojo para revisarla.</Text>
              )}
            </View>
            <View style={s.field}>
              <TouchableOpacity
                style={s.terms}
                onPress={() => setAcceptedTerms(!acceptedTerms)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedTerms }}
              >
                <Icon
                  name={acceptedTerms ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={26}
                  color={acceptedTerms ? '#C2410C' : '#6B7280'}
                />
                <Text style={s.termsText}>Acepto los términos y condiciones</Text>
              </TouchableOpacity>
              <Text style={s.link} onPress={() => void handleOpenTerms()} accessibilityRole="link">
                Leer términos y condiciones
              </Text>
              {problems.terms ? <Text style={s.error}>{problems.terms}</Text> : null}
            </View>
          </>
        );
    }
  };

  if (sent) {
    return (
      <View style={[s.container, s.done, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#F6F7F9" />
        <Icon name="check-circle-outline" size={72} color="#047857" />
        <Text style={[s.title, s.centered]} accessibilityRole="header">¡Listo, {firstName.trim()}!</Text>
        <Text style={[s.subtitle, s.centered]}>
          Recibimos tu solicitud. La vamos a revisar y te avisamos por WhatsApp desde el {SUPPORT_PHONE}. Después vas a poder
          ingresar con tu correo y contraseña.
        </Text>
        <PressableScale style={[s.primary, s.donePrimary]} onPress={() => router.replace('/')}>
          <Text style={s.primaryText}>Volver al inicio</Text>
        </PressableScale>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <AvisoUbicacion
        visible={showAvisoUbicacion}
        onAceptar={handleAvisoUbicacionAceptar}
        onRechazar={() => setShowAvisoUbicacion(false)}
      />
      <StatusBar barStyle="dark-content" backgroundColor="#F6F7F9" />

      <View style={[s.column, s.header, { paddingTop: insets.top + 12 }]}>
        <View style={s.headerRow}>
          <BackButton tone="light" onPress={handleBack} />
          <Text style={s.headerText}>Paso {step + 1} de {STEPS.length}</Text>
          <HelpButton />
        </View>
        <View
          style={s.progress}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}
        >
          {STEPS.map((item, index) => (
            <View key={item.title} style={[s.progressPart, index <= step && s.progressDone]} />
          ))}
        </View>
      </View>

      {/* La clave hace que cada paso empiece desde arriba. */}
      <ScrollView key={step} style={s.scroll} contentContainerStyle={[s.column, s.content]} keyboardShouldPersistTaps="handled">
        <Entrance style={s.step}>
          <View>
            <Text style={s.title} accessibilityRole="header">{STEPS[step].title}</Text>
            <Text style={s.subtitle}>{STEPS[step].text}</Text>
          </View>
          {renderStep()}
        </Entrance>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={s.column}>
          {submitError ? <Text style={[s.error, s.submitError]} accessibilityLiveRegion="polite">{submitError}</Text> : null}
          <PressableScale style={[s.primary, isLoading && s.disabled]} onPress={handleNext} disabled={isLoading}>
            {isLoading ? <ActivityIndicator color="#FFFFFF" /> : null}
            <Text style={s.primaryText}>
              {isLoading ? 'Enviando…' : step === STEPS.length - 1 ? 'Enviar solicitud' : 'Continuar'}
            </Text>
          </PressableScale>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F7F9' },
  column: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  header: { gap: 14, paddingBottom: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerText: { fontSize: 15, fontWeight: '600', color: '#4B5563' },
  progress: { flexDirection: 'row', gap: 6 },
  progressPart: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E5E7EB' },
  progressDone: { backgroundColor: COLORS.primary },
  scroll: { flex: 1 },
  content: { paddingTop: 12, paddingBottom: 32 },
  step: { gap: 20 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700', color: '#111827' },
  subtitle: { fontSize: 16, lineHeight: 23, color: '#4B5563', marginTop: 4 },
  centered: { textAlign: 'center' },

  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: '600', color: '#1F2937' },
  hint: { fontSize: 14, lineHeight: 20, color: '#6B7280' },
  error: { fontSize: 14, lineHeight: 20, color: '#B91C1C' },
  input: {
    minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF',
    paddingHorizontal: 16, fontSize: 16, color: '#1F2937',
  },
  inputError: { borderColor: '#B91C1C' },
  textArea: { minHeight: 96, paddingTop: 14, textAlignVertical: 'top' },
  passwordInput: { paddingRight: 56 },
  eye: { position: 'absolute', right: 4, top: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontSize: 16, color: '#1F2937' },
  selectPlaceholder: { fontSize: 16, color: '#6B7280' },
  dropdown: { maxHeight: 240, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#FFFFFF' },
  dropdownItem: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  dropdownItemSelected: { backgroundColor: '#FFF3E8' },

  search: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, marginBottom: 6,
    borderRadius: 12, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF',
  },
  searchInput: { flex: 1, minHeight: 46, fontSize: 16, color: '#1F2937' },
  loading: { marginVertical: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 22,
    borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#C2410C', borderColor: '#C2410C' },
  chipText: { fontSize: 15, color: '#374151', fontWeight: '500' },
  chipTextSelected: { color: '#FFFFFF' },
  options: { flexDirection: 'row', gap: 12 },
  option: {
    flex: 1, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, borderRadius: 12,
    borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF',
  },
  optionSelected: { borderColor: '#C2410C', backgroundColor: '#FFF3E8' },
  optionText: { fontSize: 15, fontWeight: '500', color: '#374151', textAlign: 'center' },
  optionTextSelected: { color: '#C2410C', fontWeight: '700' },

  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  photo: { width: 88, height: 88, borderRadius: 44 },
  photoEmpty: { backgroundColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' },
  photoButton: { flex: 1 },
  terms: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  termsText: { flex: 1, fontSize: 16, color: '#1F2937' },
  link: { fontSize: 15, color: '#C2410C', textDecorationLine: 'underline', paddingVertical: 8 },

  footer: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 12 },
  submitError: { marginBottom: 10 },
  primary: {
    minHeight: 54, flexDirection: 'row', gap: 10, borderRadius: 14, backgroundColor: '#C2410C',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24,
  },
  primaryText: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  secondary: {
    minHeight: 52, flexDirection: 'row', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: '#C2410C',
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  secondaryText: { fontSize: 16, fontWeight: '600', color: '#C2410C' },
  disabled: { opacity: 0.6 },
  done: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  donePrimary: { marginTop: 16, alignSelf: 'stretch', maxWidth: 480 },
});

export default WorkerSignupScreen;
