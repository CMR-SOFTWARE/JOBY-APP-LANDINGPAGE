import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { EASE_OUT } from '../../constants/design';

/** Punto de estado. Con `live` late despacio, para mostrar que la persona está disponible ahora. Uno por pantalla. */
export function LiveDot({ color, live = false }: { color: string; live?: boolean }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const beating = live && !reduceMotion;
  useEffect(() => {
    if (!beating) return;
    progress.set(0);
    progress.set(withRepeat(withTiming(1, { duration: 2200, easing: EASE_OUT }), -1));
    return () => cancelAnimation(progress);
  }, [beating, progress]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - progress.get()), transform: [{ scale: 1 + progress.get() * 2 }] }));
  return (
    <View style={s.dot}>
      {beating ? <Animated.View style={[s.fill, { backgroundColor: color }, ring]} /> : null}
      <View style={[s.fill, { backgroundColor: color }]} />
    </View>
  );
}

const s = StyleSheet.create({
  dot: { width: 8, height: 8, marginRight: 6 },
  fill: { ...StyleSheet.absoluteFillObject, borderRadius: 4 },
});

export default LiveDot;
