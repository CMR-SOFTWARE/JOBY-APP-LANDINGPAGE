import React, { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, EASE_OUT, EASE_SHEET, FONT, RADIUS, SHADOW, SPRING_SHEET, WIDE } from '../../constants/design';
import { Icon, type IconName } from './Icon';

type Props = {
  visible: boolean;
  /** Sin `onClose` la hoja no se puede cerrar tocando afuera ni arrastrando. */
  onClose?: () => void;
  icon?: IconName;
  title: string;
  text?: string;
  children: ReactNode;
};

/**
 * Hoja que sube desde abajo en el celular y ventana centrada en la computadora.
 * Se cierra arrastrando la manija: alcanza con un movimiento corto y rápido.
 */
export function Sheet({ visible, onClose, icon, title, text, children }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const wide = width >= WIDE;
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);

  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      drag.set(0);
      progress.set(withTiming(1, { duration: 300, easing: EASE_SHEET }));
      return;
    }
    progress.set(withTiming(0, { duration: 200, easing: EASE_OUT }));
    // Se desmonta por tiempo: si la animación se cancela, la ventana no queda tapando la pantalla.
    const id = setTimeout(() => setMounted(false), 210);
    return () => clearTimeout(id);
  }, [drag, progress, visible]);

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const panel = useAnimatedStyle(() => {
    const p = progress.get();
    if (reduceMotion) return { opacity: p, transform: [] };
    if (wide) return { opacity: p, transform: [{ scale: interpolate(p, [0, 1], [0.96, 1]) }] };
    return { opacity: 1, transform: [{ translateY: (1 - p) * height + drag.get() }] };
  });

  const pan = Gesture.Pan()
    .enabled(!wide && Boolean(onClose))
    .onUpdate((e) => {
      // Hacia arriba ofrece resistencia en lugar de frenarse en seco.
      drag.set(e.translationY > 0 ? e.translationY : e.translationY / 6);
    })
    .onEnd((e) => {
      if ((e.translationY > 110 || e.velocityY > 600) && onClose) runOnJS(onClose)();
      else drag.set(withSpring(0, { ...SPRING_SHEET, velocity: e.velocityY }));
    });

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={s.fill}>
        <KeyboardAvoidingView style={[s.fill, wide ? s.centered : s.bottom]} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
          <Animated.View style={[StyleSheet.absoluteFill, s.backdrop, backdrop]}>
            <Pressable style={s.fill} onPress={onClose} accessibilityLabel="Cerrar" tabIndex={-1} />
          </Animated.View>
          <Animated.View style={[s.panel, wide ? s.panelWide : s.panelPhone, { maxHeight: height * 0.92 }, panel]} accessibilityViewIsModal>
            {!wide ? (
              <GestureDetector gesture={pan}>
                <View style={s.handleArea}>
                  <View style={s.handle} />
                </View>
              </GestureDetector>
            ) : null}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[s.content, { paddingTop: wide ? 28 : 8, paddingBottom: wide ? 24 : insets.bottom + 20 }]}
            >
              {icon ? (
                <View style={s.icon}>
                  <Icon name={icon} size={30} color={C.action} />
                </View>
              ) : null}
              <Text style={s.title} accessibilityRole="header" aria-level={2}>{title}</Text>
              {text ? <Text style={s.text}>{text}</Text> : null}
              <View style={s.body}>{children}</View>
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  bottom: { justifyContent: 'flex-end' },
  centered: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  backdrop: { backgroundColor: 'rgba(28,20,16,0.55)' },
  panel: { width: '100%', backgroundColor: C.surface, ...SHADOW.floating },
  panelPhone: { borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet },
  panelWide: { maxWidth: 420, borderRadius: RADIUS.sheet },
  handleArea: { height: 32, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: C.line },
  content: { paddingHorizontal: 24, alignItems: 'center' },
  icon: { width: 60, height: 60, borderRadius: 20, backgroundColor: C.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  title: { fontSize: 22, lineHeight: 28, fontFamily: FONT.bold, color: C.ink, textAlign: 'center' },
  text: { marginTop: 8, fontSize: 16, lineHeight: 23, color: C.muted, textAlign: 'center' },
  body: { alignSelf: 'stretch', marginTop: 20, gap: 12 },
});

export default Sheet;
