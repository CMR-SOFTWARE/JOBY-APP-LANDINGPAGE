import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { C, EASE_IN_OUT } from '../../constants/design';

function Part({ filled }: { filled: boolean }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    const to = filled ? 1 : 0;
    progress.set(reduceMotion ? to : withTiming(to, { duration: 280, easing: EASE_IN_OUT }));
  }, [filled, progress, reduceMotion]);
  const fill = useAnimatedStyle(() => ({ opacity: progress.get() > 0 ? 1 : 0, transform: [{ translateX: `${(progress.get() - 1) * 100}%` }] }));
  return (
    <View style={s.part}>
      <Animated.View style={[s.fill, fill]} />
    </View>
  );
}

/** Avance de un formulario por pasos: el tramo nuevo se llena de izquierda a derecha. */
export function StepBar({ step, count }: { step: number; count: number }) {
  return (
    <View style={s.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: count, now: step + 1 }}>
      {Array.from({ length: count }).map((_, i) => (
        <Part key={i} filled={i <= step} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 6 },
  part: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFillObject, borderRadius: 3, backgroundColor: C.action },
});

export default StepBar;
