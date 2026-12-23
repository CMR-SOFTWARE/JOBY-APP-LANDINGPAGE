import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { C } from '../../constants/design';
import { PressableScale } from './PressableScale';

/** Enlace de una línea con alto cómodo para el dedo. `lead` es la parte sin resaltar. */
export function LinkText({ lead, label, onPress, align = 'center' }: { lead?: string; label: string; onPress: () => void; align?: 'center' | 'flex-start' }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="link" style={[s.box, { alignSelf: align }]}>
      <Text style={s.lead}>
        {lead ? `${lead} ` : ''}
        <Text style={s.link}>{label}</Text>
      </Text>
    </PressableScale>
  );
}

const s = StyleSheet.create({
  box: { minHeight: 44, justifyContent: 'center' },
  lead: { fontSize: 15, color: C.muted, textAlign: 'center' },
  link: { color: C.action, fontWeight: '700' },
});

export default LinkText;
