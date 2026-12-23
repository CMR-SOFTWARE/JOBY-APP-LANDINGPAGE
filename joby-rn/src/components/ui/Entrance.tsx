import React, { type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, FadeInLeft, FadeInRight, useReducedMotion } from 'react-native-reanimated';

const MAX_STAGGERED = 8;

type Props = {
  index?: number;
  /** Lado desde el que entra. `right` y `left` son para avanzar o volver entre pasos. */
  from?: 'below' | 'right' | 'left';
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Entrada escalonada para lo que se ve al abrir una pantalla; el resto aparece sin demora.
 * En un FlatList va alrededor de la lista, nunca en cada fila: al recrearse se volverían a animar.
 *
 * En web la hace el CSS de `app/+html.tsx`: con Reanimated el HTML pregenerado sale con
 * `visibility: hidden` y, con "reducir movimiento", el contenido quedaría invisible.
 */
export function Entrance({ index = 0, from = 'below', style, children }: Props) {
  const reduceMotion = useReducedMotion();
  if (Platform.OS === 'web') {
    const web = index < MAX_STAGGERED ? ({ dataSet: from === 'below' ? { entrance: index } : { entrance: index, from } } as object) : null;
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
      entering={(from === 'below' ? FadeInDown : from === 'right' ? FadeInRight : FadeInLeft)
        .duration(240)
        .delay(index * 40)
        .easing(Easing.bezier(0.23, 1, 0.32, 1))
        .withInitialValues({ opacity: 0, transform: from === 'below' ? [{ translateY: 12 }] : [{ translateX: from === 'right' ? 36 : -36 }] })}
    >
      {children}
    </Animated.View>
  );
}

export default Entrance;
