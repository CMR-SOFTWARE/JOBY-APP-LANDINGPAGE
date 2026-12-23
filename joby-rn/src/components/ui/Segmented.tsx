import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { C, EASE_IN_OUT, SHADOW } from '../../constants/design';
import { haptics } from '../../utils/haptics';

type Props<T extends string> = { options: readonly T[]; value: T; onChange: (value: T) => void; label: string };

const PAD = 4;

/** Selector de opciones: la pastilla se desliza hasta la elegida. */
export function Segmented<T extends string>({ options, value, onChange, label }: Props<T>) {
  const [width, setWidth] = useState(0);
  const reduceMotion = useReducedMotion();
  const index = options.indexOf(value);
  const position = useSharedValue(index);
  const item = width ? (width - PAD * 2) / options.length : 0;

  useEffect(() => {
    position.set(reduceMotion ? index : withTiming(index, { duration: 200, easing: EASE_IN_OUT }));
  }, [index, position, reduceMotion]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() * item }] }), [item]);

  return (
    <View style={s.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist" accessibilityLabel={label}>
      {item ? <Animated.View style={[s.pill, { width: item }, pill]} /> : null}
      {options.map((option) => {
        const active = option === value;
        return (
          <Pressable
            key={option}
            style={s.option}
            accessibilityRole="tab"
            aria-selected={active}
            onPress={() => {
              if (active) return;
              haptics.selection();
              onChange(option);
            }}
          >
            <Text style={[s.text, active && s.textActive]}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: '#EFEBE8', borderRadius: 16, padding: PAD },
  pill: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: 12, backgroundColor: C.surface, ...SHADOW.card },
  option: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, fontWeight: '600', color: C.muted },
  textActive: { color: C.action },
});

export default Segmented;
