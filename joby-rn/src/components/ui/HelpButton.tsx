import React from 'react';
import { Alert, Linking, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { SUPPORT_PHONE, SUPPORT_WHATSAPP_URL } from '../../constants/contact';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

type Props = {
  label?: string;
  /** `brand` va sobre el encabezado naranja; `light`, sobre fondo claro. */
  tone?: 'brand' | 'light';
  /** Por defecto abre WhatsApp con el soporte. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

const openSupport = () =>
  void Linking.openURL(SUPPORT_WHATSAPP_URL).catch(() => Alert.alert('Ayuda', `Escribinos por WhatsApp al ${SUPPORT_PHONE}.`));

/** Único botón de ayuda de la app. */
export function HelpButton({ label = 'Ayuda', tone = 'light', onPress, style }: Props) {
  const color = tone === 'brand' ? '#FFFFFF' : '#C2410C';
  return (
    <PressableScale
      onPress={onPress ?? openSupport}
      accessibilityRole="button"
      accessibilityLabel={onPress ? label : 'Pedir ayuda por WhatsApp'}
      style={[styles.base, style]}
    >
      <Icon name="help-circle-outline" size={20} color={color} />
      <Text style={[styles.text, { color }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  text: { fontSize: 15, fontWeight: '600' },
});

export default HelpButton;
