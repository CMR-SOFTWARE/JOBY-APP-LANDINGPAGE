import * as Location from 'expo-location';
import { Platform, Alert, Linking } from 'react-native';
import { PRIVACY_POLICY_URL } from '../constants/legal';
import { LOCATION_DISCLOSURE_SUMMARY } from '../constants/locationDisclosure';

/**
 * Solicita permiso de ubicación en primer plano tras un aviso en la app (requisito Play / datos sensibles).
 * En web no aplica; devuelve true para que el llamador use la API del navegador.
 */
export async function requestForegroundLocationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return true;
  }

  const { status: existing } = await Location.getForegroundPermissionsAsync();
  if (existing === 'granted') {
    return true;
  }

  return new Promise((resolve) => {
    const message =
      `${LOCATION_DISCLOSURE_SUMMARY}\n\nPolítica de privacidad:\n${PRIVACY_POLICY_URL}`;

    Alert.alert('Uso de tu ubicación en Joby', message, [
      { text: 'Ahora no', style: 'cancel', onPress: () => resolve(false) },
      {
        text: 'Continuar',
        onPress: () => {
          void (async () => {
            const { status } = await Location.requestForegroundPermissionsAsync();
            resolve(status === 'granted');
          })();
        },
      },
    ]);
  });
}

export function openPrivacyPolicy(): void {
  Linking.openURL(PRIVACY_POLICY_URL).catch(() => {});
}

/**
 * Usar cuando ya mostraste el aviso destacado en pantalla (modal). Solo dispara el diálogo del sistema.
 */
export async function requestForegroundLocationPermissionAfterInAppDisclosure(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return true;
  }
  const { status: existing } = await Location.getForegroundPermissionsAsync();
  if (existing === 'granted') {
    return true;
  }
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}
