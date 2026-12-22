import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

type Props = {
  /** Adónde ir si no hay pantalla anterior (por ejemplo, al abrir un enlace directo). */
  fallback?: Href;
  /** `brand` va sobre el encabezado naranja; `light`, sobre fondo claro. */
  tone?: 'brand' | 'light';
  /** Reemplaza la acción normal de volver. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** Ancho del botón, para equilibrar los encabezados con título centrado. */
export const BACK_BUTTON_SIZE = 44;

/** Único botón de volver de la app. */
export function BackButton({ fallback = '/', tone = 'brand', onPress, style }: Props) {
  const router = useRouter();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(fallback));
  return (
    <PressableScale
      onPress={onPress ?? goBack}
      accessibilityRole="button"
      accessibilityLabel="Volver"
      style={[styles.base, tone === 'brand' ? styles.brand : styles.light, style]}
    >
      <Icon name="arrow-left" size={24} color={tone === 'brand' ? '#FFFFFF' : '#C2410C'} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    width: BACK_BUTTON_SIZE,
    height: BACK_BUTTON_SIZE,
    borderRadius: BACK_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { backgroundColor: 'rgba(255,255,255,0.2)' },
  light: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB' },
});

export default BackButton;
