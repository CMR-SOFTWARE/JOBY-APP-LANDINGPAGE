import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import AvisoUbicacion from './AvisoUbicacion';
import { ActionButton } from './ui/ActionButton';
import { Field } from './ui/Field';
import { Notice } from './ui/Notice';
import { Sheet } from './ui/Sheet';
import { C } from '../constants/design';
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
      <Sheet
        visible={visible && !showDisclosure}
        onClose={onClose}
        icon="map-marker-radius-outline"
        title="Activá tu ubicación"
        text="Filtramos los particulares y los locales por localidad. Si no la activás, no vamos a poder mostrarte ninguno."
      >
        <ActionButton label={busy ? 'Buscando...' : 'Usar mi ubicación'} icon="crosshairs-gps" loading={busy} onPress={() => void handleUseCurrent()} />
        <Notice text={notice ?? ''} tone="error" />
        <Field label="O escribí tu localidad" icon="map-marker-outline" value={city} onChangeText={setCity} placeholder="Localidad" />
        {suggestions.length > 0 ? (
          <View style={s.suggestions}>
            {suggestions.map((c) => (
              <PressableScale
                key={`${c.province}-${c.name}`}
                style={s.suggestion}
                onPress={() => {
                  setCity(c.name);
                  setProvince(c.province);
                }}
              >
                <Text style={s.suggestionText}>{c.name}, {c.province}</Text>
              </PressableScale>
            ))}
          </View>
        ) : null}
        <Field label="Provincia" icon="map-outline" value={province} onChangeText={setProvince} placeholder="Provincia" />
        <ActionButton label="Guardar localidad" variant="secondary" onPress={handleSave} />
        <ActionButton label="Ahora no" variant="plain" onPress={onClose} />
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  suggestions: { borderRadius: 16, backgroundColor: C.field, overflow: 'hidden' },
  suggestion: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  suggestionText: { fontSize: 16, color: C.text },
});
