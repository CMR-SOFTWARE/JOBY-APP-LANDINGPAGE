import React, { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Location from 'expo-location';
import AvisoUbicacion from './AvisoUbicacion';
import { Icon } from './ui/Icon';
import { PressableScale } from './ui/PressableScale';
import LocationServiceFlutter from '../services/locationServiceFlutter';
import { locationStore, type UserLocation } from '../stores/locationStore';
import { requestForegroundLocationPermissionAfterInAppDisclosure } from '../utils/requestForegroundLocationPermission';

type Props = { visible: boolean; onClose: () => void };

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const CITIES = LocationServiceFlutter.getAvailableCities();

async function readPosition(): Promise<UserLocation> {
  if (Platform.OS === 'web') {
    const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation
        ? navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 12000 })
        : reject(new Error('sin geolocalización'))
    );
    const place = await LocationServiceFlutter.getLocationFromCoordinates(coords.latitude, coords.longitude);
    return { lat: coords.latitude, lng: coords.longitude, city: place?.city || undefined, province: place?.province || undefined };
  }
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const [place] = await Location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude });
  return { lat: coords.latitude, lng: coords.longitude, city: place?.city || undefined, province: place?.region || undefined };
}

/** Pide la localidad: con el GPS o escribiéndola. Sin ella no se muestran trabajadores ni locales. */
export function LocationModal({ visible, onClose }: Props) {
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showDisclosure, setShowDisclosure] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const saved = locationStore.get();
    setCity(saved?.city ?? '');
    setProvince(saved?.province ?? '');
    setNotice(null);
  }, [visible]);

  const detect = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const position = await readPosition();
      if (!position.city) {
        setNotice('No reconocimos tu localidad. Escribila acá abajo.');
        return;
      }
      locationStore.set(position);
      onClose();
    } catch {
      setNotice('No pudimos acceder a tu ubicación. Activala en tu dispositivo o escribí tu localidad.');
    } finally {
      setBusy(false);
    }
  };

  const handleUseCurrent = async () => {
    if (Platform.OS !== 'web') {
      // Google Play exige explicar para qué se usa antes de pedir el permiso.
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') return setShowDisclosure(true);
    }
    await detect();
  };

  const handleAccept = async () => {
    setShowDisclosure(false);
    if (await requestForegroundLocationPermissionAfterInAppDisclosure()) await detect();
    else setNotice('Sin el permiso no podemos detectar tu localidad. Podés escribirla acá abajo.');
  };

  const handleSave = () => {
    const name = city.trim();
    if (!name) {
      setNotice('Escribí tu localidad para continuar.');
      return;
    }
    const known = CITIES.find((c) => plain(c.name) === plain(name) && (!province.trim() || plain(c.province) === plain(province)));
    // Con 0 las coordenadas se buscan por el nombre: las del GPS pueden ser de otra ciudad.
    locationStore.set({
      lat: known?.latitude ?? 0,
      lng: known?.longitude ?? 0,
      city: known?.name ?? name,
      province: province.trim() || known?.province || undefined,
    });
    onClose();
  };

  const suggestions = plain(city)
    ? CITIES.filter((c) => plain(c.name).includes(plain(city)) && plain(c.name) !== plain(city)).slice(0, 5)
    : [];

  return (
    <>
      <AvisoUbicacion visible={showDisclosure} onAceptar={() => void handleAccept()} onRechazar={() => setShowDisclosure(false)} />
      <Modal visible={visible && !showDisclosure} transparent animationType="fade" onRequestClose={onClose}>
        <View style={s.overlay}>
          <ScrollView style={s.card} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" accessibilityViewIsModal>
            <Icon name="map-marker-radius-outline" size={40} color="#C2410C" style={s.icon} />
            <Text style={s.title} accessibilityRole="header">Activá tu ubicación</Text>
            <Text style={s.text}>Filtramos los particulares y los locales por localidad. Si no la activás, no vamos a poder mostrarte ninguno.</Text>

            <PressableScale style={[s.button, s.primary, busy && s.busy]} disabled={busy} onPress={() => void handleUseCurrent()}>
              <Text style={s.primaryText}>{busy ? 'Buscando...' : 'Usar mi ubicación'}</Text>
            </PressableScale>

            {notice ? <Text style={s.notice} accessibilityLiveRegion="polite">{notice}</Text> : null}

            <Text style={s.label}>O escribí tu localidad</Text>
            <TextInput
              style={s.input}
              value={city}
              onChangeText={setCity}
              placeholder="Localidad"
              placeholderTextColor="#6B7280"
              accessibilityLabel="Localidad"
            />
            {suggestions.length > 0 ? (
              <View style={s.suggestions}>
                {suggestions.map((c) => (
                  <TouchableOpacity
                    key={`${c.province}-${c.name}`}
                    style={s.suggestion}
                    onPress={() => {
                      setCity(c.name);
                      setProvince(c.province);
                    }}
                  >
                    <Text style={s.suggestionText}>{c.name}, {c.province}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            <TextInput
              style={s.input}
              value={province}
              onChangeText={setProvince}
              placeholder="Provincia"
              placeholderTextColor="#6B7280"
              accessibilityLabel="Provincia"
            />
            <PressableScale style={[s.button, s.secondary]} onPress={handleSave}>
              <Text style={s.secondaryText}>Guardar localidad</Text>
            </PressableScale>

            <PressableScale style={s.close} onPress={onClose}>
              <Text style={s.closeText}>Ahora no</Text>
            </PressableScale>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { flexGrow: 0, width: '100%', maxWidth: 400, maxHeight: '92%', backgroundColor: '#FFFFFF', borderRadius: 20 },
  content: { padding: 24, gap: 12 },
  icon: { alignSelf: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: '#1F2937', textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 23, color: '#4B5563', textAlign: 'center' },
  button: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: '#C2410C' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  busy: { opacity: 0.7 },
  secondary: { borderWidth: 1, borderColor: '#C2410C' },
  secondaryText: { color: '#C2410C', fontSize: 16, fontWeight: '600' },
  notice: { fontSize: 14, lineHeight: 20, color: '#B91C1C', textAlign: 'center' },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginTop: 4 },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 24, paddingHorizontal: 16, fontSize: 16, color: '#1F2937' },
  suggestions: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, overflow: 'hidden' },
  suggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  suggestionText: { fontSize: 15, color: '#374151' },
  close: { minHeight: 44, alignSelf: 'center', paddingHorizontal: 24, justifyContent: 'center' },
  closeText: { fontSize: 16, color: '#4B5563', fontWeight: '500' },
});
