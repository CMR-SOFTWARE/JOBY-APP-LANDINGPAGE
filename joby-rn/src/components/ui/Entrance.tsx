import React, { type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, useReducedMotion } from 'react-native-reanimated';

const MAX_STAGGERED = 8;

/**
 * Entrada escalonada para lo que se ve al abrir una pantalla; el resto aparece sin demora.
 * En un FlatList va alrededor de la lista, nunca en cada fila: al recrearse se volverían a animar.
 *
 * En web la hace el CSS de `app/+html.tsx`: con Reanimated el HTML pregenerado sale con
 * `visibility: hidden` y, con "reducir movimiento", el contenido quedaría invisible.
 */
export function Entrance({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  if (Platform.OS === 'web') {
    const web = index < MAX_STAGGERED ? ({ dataSet: { entrance: index } } as object) : null;
    return (
      <View style={style} {...web}>
        {children}
      </View>
    );
  }
  if (reduceMotion || index >= MAX_STAGGERED) return <View style={style}>{children}</View>;
  return (
    <Animated.View
      style={style}
      entering={FadeInDown.duration(240)
        .delay(index * 40)
        .easing(Easing.bezier(0.23, 1, 0.32, 1))
        .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] })}
    >
      {children}
    </Animated.View>
  );
}

export default Entrance;
