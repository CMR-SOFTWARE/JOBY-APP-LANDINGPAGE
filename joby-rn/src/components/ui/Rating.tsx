import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C } from '../../constants/design';
import { Icon } from './Icon';

/** Puntaje. Sin opiniones no muestra 0.0, que parece una mala nota. */
export function Rating({ value, count, size = 15, empty }: { value: number; count?: number; size?: number; empty?: string }) {
  if (!(value > 0)) return empty ? <Text style={s.fresh}>{empty}</Text> : null;
  return (
    <View style={s.row} accessible accessibilityLabel={`${value.toFixed(1)} de 5${count ? `, ${count} opiniones` : ''}`}>
      <Icon name="star" size={size + 2} color={C.star} />
      <Text style={[s.value, { fontSize: size }]}>{value.toFixed(1)}</Text>
      {count ? <Text style={s.count}>({count})</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  value: { fontWeight: '700', color: C.ink },
  count: { fontSize: 13, color: C.muted },
  fresh: { fontSize: 13, fontWeight: '600', color: C.muted },
});

export default Rating;
