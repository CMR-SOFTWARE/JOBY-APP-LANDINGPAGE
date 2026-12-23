import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { C, EASE_OUT } from '../../constants/design';
import { Icon } from './Icon';

/** Tilde de "salió bien": aparece el círculo, entra la tilde y se abre una onda. Solo para el final de un trámite. */
export function SuccessMark() {
  const reduceMotion = useReducedMotion();
  const circle = useSharedValue(reduceMotion ? 1 : 0);
  const check = useSharedValue(reduceMotion ? 1 : 0);
  const wave = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    circle.set(withSpring(1, { duration: 450, dampingRatio: 0.7 }));
    check.set(withDelay(160, withSpring(1, { duration: 450, dampingRatio: 0.6 })));
    wave.set(withDelay(200, withTiming(1, { duration: 900, easing: EASE_OUT })));
  }, [circle, check, wave, reduceMotion]);
  const circleStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, circle.get() * 2), transform: [{ scale: 0.7 + circle.get() * 0.3 }] }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, check.get() * 2), transform: [{ scale: 0.5 + check.get() * 0.5 }, { rotate: `${(1 - check.get()) * -20}deg` }] }));
  const waveStyle = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - wave.get()), transform: [{ scale: 1 + wave.get() * 0.9 }] }));
  return (
    <View style={s.box} accessible={false}>
      <Animated.View style={[s.circle, s.wave, waveStyle]} />
      <Animated.View style={[s.circle, circleStyle]}>
        <Animated.View style={checkStyle}>
          <Icon name="check" size={52} color="#FFFFFF" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { width: 96, height: 96, marginBottom: 12 },
  circle: { ...StyleSheet.absoluteFillObject, borderRadius: 48, backgroundColor: C.success, alignItems: 'center', justifyContent: 'center' },
  wave: { backgroundColor: C.success },
});

export default SuccessMark;
