import React from 'react';
import { ActivityIndicator, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C, GRADIENT, GRADIENT_DIRECTION, RADIUS } from '../../constants/design';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'plain' | 'whatsapp';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

const TEXT = { primary: '#FFFFFF', whatsapp: '#FFFFFF', secondary: C.action, plain: C.muted } as const;

/** Botón de acción de la app. `primary` es la acción principal: va una sola por pantalla. */
export function ActionButton({ label, onPress, variant = 'primary', icon, loading = false, disabled = false, style }: Props) {
  const color = TEXT[variant];
  const off = disabled || loading;
  return (
    <PressableScale
      onPress={onPress}
      disabled={off}
      accessibilityState={{ disabled: off, busy: loading }}
      style={[s.base, s[variant], style]}
    >
      {variant === 'primary' ? (
        <LinearGradient colors={GRADIENT.button} {...GRADIENT_DIRECTION} style={StyleSheet.absoluteFill} />
      ) : null}
      {loading ? <ActivityIndicator color={color} /> : icon ? <Icon name={icon} size={20} color={color} /> : null}
      <Text style={[s.label, { color }]}>{label}</Text>
    </PressableScale>
  );
}

const s = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: RADIUS.control,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  primary: { backgroundColor: C.action },
  whatsapp: { backgroundColor: '#0B7A5B' },
  secondary: { backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.tintStrong },
  plain: { minHeight: 48 },
  label: { fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
});

export default ActionButton;
