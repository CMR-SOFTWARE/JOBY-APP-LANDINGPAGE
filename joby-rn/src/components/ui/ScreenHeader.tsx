import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Href } from 'expo-router';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { FONT, GRADIENT, GRADIENT_DIRECTION, RADIUS } from '../../constants/design';
import { BACK_BUTTON_SIZE, BackButton } from './BackButton';

type Props = {
  /** Texto, o un nodo cuando el título cambia con el desplazamiento. */
  title?: ReactNode;
  fallback?: Href;
  onBack?: () => void;
  right?: ReactNode;
  /** Contenido debajo de la fila del título. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Anima solo el fondo, para un encabezado que aparece al bajar. */
  backgroundStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
};

/** Único encabezado naranja de la app. */
export function ScreenHeader({ title, fallback, onBack, right, children, style, backgroundStyle }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: insets.top + 12 }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, backgroundStyle]}>
        <LinearGradient colors={GRADIENT.header} {...GRADIENT_DIRECTION} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <View style={s.column}>
        <View style={s.row}>
          <BackButton fallback={fallback} onPress={onBack} />
          {typeof title === 'string' ? (
            <Text style={s.title} numberOfLines={2} accessibilityRole="header" aria-level={1}>{title}</Text>
          ) : (
            <View style={s.center}>{title}</View>
          )}
          {right ?? <View style={s.spacer} />}
        </View>
        {children}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  header: { overflow: 'hidden', paddingHorizontal: 16, paddingBottom: 16, borderBottomLeftRadius: RADIUS.sheet, borderBottomRightRadius: RADIUS.sheet },
  column: { width: '100%', maxWidth: 1088, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 20, lineHeight: 26, fontFamily: FONT.bold, color: '#FFFFFF', textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  spacer: { width: BACK_BUTTON_SIZE },
});

export default ScreenHeader;
