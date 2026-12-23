import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AntDesign } from '@expo/vector-icons';
import { C, RADIUS } from '../constants/design';
import { PressableScale } from './ui/PressableScale';

/** Separador y botón para continuar con Google. */
export function GoogleButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <>
      <View style={s.divider}>
        <View style={s.line} />
        <Text style={s.or}>o</Text>
        <View style={s.line} />
      </View>
      <PressableScale style={s.button} onPress={onPress} disabled={disabled}>
        <AntDesign name="google" size={19} color="#DB4437" />
        <Text style={s.label}>Continuar con Google</Text>
      </PressableScale>
    </>
  );
}

const s = StyleSheet.create({
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: C.line },
  or: { fontSize: 14, color: C.muted },
  button: {
    minHeight: 54, borderRadius: RADIUS.control, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  label: { fontSize: 16, fontWeight: '600', color: C.ink },
});

export default GoogleButton;
