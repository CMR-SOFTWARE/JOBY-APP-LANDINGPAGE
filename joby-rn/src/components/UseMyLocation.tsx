import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import AvisoUbicacion from './AvisoUbicacion';
import { ActionButton } from './ui/ActionButton';
import { Notice } from './ui/Notice';
import { haptics } from '../utils/haptics';
import { readCurrentPlace, type Place } from '../utils/currentPlace';
import { requestForegroundLocationPermissionAfterInAppDisclosure } from '../utils/requestForegroundLocationPermission';

type Message = { text: string; tone: 'error' | 'success' };

/** Botón que completa la localidad con el GPS. Solo pide el permiso cuando la persona lo toca. */
export function UseMyLocation({ onFound }: { onFound: (place: Place) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [showDisclosure, setShowDisclosure] = useState(false);

  const detect = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const place = await readCurrentPlace();
      if (!place.city || !place.province) {
        setMessage({ text: 'No reconocimos tu localidad. Escribila acá abajo.', tone: 'error' });
        return;
      }
      onFound(place);
      haptics.success();
      setMessage({ text: `Estás en ${place.city}. Revisá que esté bien y guardá los cambios.`, tone: 'success' });
    } catch {
      setMessage({ text: 'No pudimos acceder a tu ubicación. Activala en tu dispositivo o escribí tu localidad.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handlePress = async () => {
    if (Platform.OS !== 'web') {
      // Google Play exige explicar para qué se usa antes de pedir el permiso.
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') return setShowDisclosure(true);
    }
    await detect();
  };

  const handleAccept = async () => {
    setShowDisclosure(false);
    const allowed = await requestForegroundLocationPermissionAfterInAppDisclosure().catch(() => false);
    if (allowed) await detect();
    else setMessage({ text: 'Sin el permiso no podemos ubicarte. Escribí tu localidad acá abajo.', tone: 'error' });
  };

  return (
    <View style={s.box}>
      <ActionButton
        label={busy ? 'Buscando...' : 'Usar mi ubicación actual'}
        icon="crosshairs-gps"
        variant="secondary"
        loading={busy}
        onPress={() => void handlePress()}
      />
      {message ? <Notice text={message.text} tone={message.tone} /> : null}
      <AvisoUbicacion visible={showDisclosure} onAceptar={() => void handleAccept()} onRechazar={() => setShowDisclosure(false)} />
    </View>
  );
}

const s = StyleSheet.create({ box: { gap: 10, marginBottom: 16 } });

export default UseMyLocation;
