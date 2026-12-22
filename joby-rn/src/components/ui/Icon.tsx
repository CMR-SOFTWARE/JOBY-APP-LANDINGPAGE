import React from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

type Props = { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> };

/**
 * Única familia de iconos de la app. Es decorativo: el texto o la etiqueta del botón dice qué hace.
 * También se puede poner dentro de un <Text>, delante de las palabras.
 */
export function Icon({ name, size = 20, color = '#6B7280', style }: Props) {
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={color}
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no"
      aria-hidden
    />
  );
}

export default Icon;
