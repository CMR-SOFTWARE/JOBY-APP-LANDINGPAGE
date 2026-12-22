import React, { useEffect } from 'react';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Icon } from './Icon';

/** Flecha de una sección desplegable: gira para mostrar si está abierta. */
export function Chevron({ open, color = '#6B7280' }: { open: boolean; color?: string }) {
  const reduceMotion = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    const to = open ? 1 : 0;
    turn.set(reduceMotion ? to : withTiming(to, { duration: 180, easing: Easing.bezier(0.77, 0, 0.175, 1) }));
  }, [open, reduceMotion, turn]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 180}deg` }] }));
  return (
    <Animated.View style={style}>
      <Icon name="chevron-down" size={22} color={color} />
    </Animated.View>
  );
}

export default Chevron;
