import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { C, EASE_OUT } from '../../constants/design';

const STAY = 2800;

/** Ejemplos que rotan dentro de un buscador vacío. No recibe toques y el lector de pantalla no lo lee. */
export function RotatingHint({ prefix, words }: { prefix: string; words: string[] }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const shown = useSharedValue(1);
  const count = words.length;

  useEffect(() => {
    if (reduceMotion || count < 2) return;
    const timer = setInterval(() => {
      shown.set(withSequence(withTiming(0, { duration: 160, easing: EASE_OUT }), withDelay(40, withTiming(1, { duration: 260, easing: EASE_OUT }))));
      swap = setTimeout(() => setIndex((i) => (i + 1) % count), 170);
    }, STAY);
    let swap: ReturnType<typeof setTimeout>;
    return () => {
      clearInterval(timer);
      clearTimeout(swap);
    };
  }, [count, reduceMotion, shown]);

  const word = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 8 }] }));
  return (
    <View style={s.box} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      <Animated.Text style={s.text}>{prefix} </Animated.Text>
      <Animated.Text style={[s.text, s.word, word]} numberOfLines={1}>{words[index % count]}</Animated.Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { ...StyleSheet.absoluteFillObject, flexDirection: 'row', alignItems: 'center' },
  text: { fontSize: 16, color: C.faint },
  word: { flexShrink: 1, color: C.muted },
});

export default RotatingHint;
