import React from 'react';
import { Linking } from 'react-native';
import { PRIVACY_POLICY_URL } from '../constants/legal';
import { LOCATION_DISCLOSURE_SUMMARY } from '../constants/locationDisclosure';
import { ActionButton } from './ui/ActionButton';
import { LinkText } from './ui/LinkText';
import { Sheet } from './ui/Sheet';

interface Props {
  visible: boolean;
  onAceptar: () => void;
  onRechazar: () => void;
}

/**
 * Aviso destacado de ubicación (requisito Play Store — política de datos del usuario).
 * Debe mostrarse ANTES de llamar al diálogo de permiso del sistema.
 */
const AvisoUbicacion: React.FC<Props> = ({ visible, onAceptar, onRechazar }) => (
  <Sheet visible={visible} onClose={onRechazar} icon="map-marker-radius-outline" title="Permiso de ubicación" text={LOCATION_DISCLOSURE_SUMMARY}>
    <ActionButton label="Aceptar y continuar" onPress={onAceptar} />
    <ActionButton label="No permitir" variant="secondary" onPress={onRechazar} />
    <LinkText label="Ver política de privacidad" onPress={() => void Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})} />
  </Sheet>
);

export default AvisoUbicacion;
