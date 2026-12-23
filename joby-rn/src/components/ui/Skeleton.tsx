import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/** Bloque gris con pulso suave. Con "reducir movimiento" activo queda fijo. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.5, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.block, style, animated]} />;
}

/** Filas con la misma forma que las tarjetas de trabajador y de rubro. */
export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.rows} accessibilityLabel="Cargando">
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton style={styles.circle} />
          <View style={styles.lines}>
            <Skeleton style={styles.lineLong} />
            <Skeleton style={styles.lineShort} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: '#ECE7E3', borderRadius: 8 },
  rows: { paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 14, marginBottom: 10 },
  circle: { width: 60, height: 60, borderRadius: 20, marginRight: 14 },
  lines: { flex: 1, gap: 10 },
  lineLong: { height: 14, width: '70%' },
  lineShort: { height: 12, width: '45%' },
});
