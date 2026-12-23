import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { C } from '../../constants/design';
import { Entrance } from './Entrance';
import { Icon } from './Icon';

/** Aviso de error o de éxito dentro de un formulario. */
export function Notice({ text, tone }: { text: string; tone: 'error' | 'success' }) {
  if (!text) return null;
  const color = tone === 'error' ? C.danger : C.success;
  return (
    <Entrance style={[s.box, { backgroundColor: tone === 'error' ? C.dangerTint : C.successTint }]}>
      <Icon name={tone === 'error' ? 'alert-circle-outline' : 'check-circle-outline'} size={20} color={color} />
      <Text style={[s.text, { color }]} accessibilityLiveRegion="polite" accessibilityRole="alert">{text}</Text>
    </Entrance>
  );
}

const s = StyleSheet.create({
  box: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  text: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
});

export default Notice;
