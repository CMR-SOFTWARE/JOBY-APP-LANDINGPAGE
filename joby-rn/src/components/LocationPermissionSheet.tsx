import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { C } from '../constants/design';
import { LOCATION_DISCLOSURE_SUMMARY } from '../constants/locationDisclosure';
import { openPrivacyPolicy } from '../utils/requestForegroundLocationPermission';
import { ActionButton } from './ui/ActionButton';
import { LinkText } from './ui/LinkText';
import { Sheet } from './ui/Sheet';

type Props = { visible: boolean; busy: boolean; status: string; onAllow: () => void; onSkip: () => void };

/** Explica para qué se usa la ubicación antes de pedir el permiso, como exige Google Play. */
export function LocationPermissionSheet({ visible, busy, status, onAllow, onSkip }: Props) {
  return (
    <Sheet visible={visible} icon="map-marker-radius-outline" title="¿Dónde estás?" text={LOCATION_DISCLOSURE_SUMMARY}>
      <LinkText label="Política de privacidad" onPress={openPrivacyPolicy} />
      {status ? <Text style={s.status} accessibilityLiveRegion="polite">{status}</Text> : null}
      <ActionButton label={busy ? 'Buscando...' : 'Permitir mi ubicación'} icon="crosshairs-gps" loading={busy} onPress={onAllow} />
      {!busy ? <ActionButton label="Omitir por ahora" variant="plain" onPress={onSkip} /> : null}
    </Sheet>
  );
}

const s = StyleSheet.create({ status: { fontSize: 15, fontWeight: '600', color: C.action, textAlign: 'center' } });

export default LocationPermissionSheet;
