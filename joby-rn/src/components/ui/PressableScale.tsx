import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const TIMING = { duration: 130, easing: Easing.bezier(0.23, 1, 0.32, 1) };

type Props = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

/** Botón o tarjeta que cede apenas al tocarlo. Corre en el hilo de UI. */
export function PressableScale({ style, onPressIn, onPressOut, disabled, ...rest }: Props) {
  const pressed = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const animated = useAnimatedStyle(() => ({
    opacity: 1 - pressed.value * 0.12,
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * 0.03 }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        pressed.value = withTiming(1, TIMING);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = withTiming(0, TIMING);
        onPressOut?.(e);
      }}
      style={[style, animated]}
    />
  );
}

export default PressableScale;
