import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { C, EASE_OUT, RADIUS } from '../../constants/design';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

type Props = TextInputProps & { label: string; icon?: IconName; hint?: string; password?: boolean };

/** Campo de formulario: etiqueta, icono y borde que se enciende al escribir. `password` agrega el botón de mostrar. */
export function Field({ label, icon, hint, password = false, onFocus, onBlur, ...input }: Props) {
  const [hidden, setHidden] = useState(password);
  const focus = useSharedValue(0);
  const ring = useAnimatedStyle(() => ({ opacity: focus.get() }));
  const light = (to: number) => focus.set(withTiming(to, { duration: 150, easing: EASE_OUT }));

  return (
    <View style={s.wrap}>
      <Text style={s.label}>{label}</Text>
      <View style={s.box}>
        <Animated.View style={[s.ring, ring]} pointerEvents="none" />
        {icon ? <Icon name={icon} size={20} color={C.faint} style={s.icon} /> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={C.faint}
          {...input}
          secureTextEntry={hidden}
          onFocus={(e) => {
            light(1);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            light(0);
            onBlur?.(e);
          }}
          style={s.input}
        />
        {password ? (
          <PressableScale
            style={s.eye}
            onPress={() => setHidden((v) => !v)}
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}
          >
            <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} size={22} color={C.muted} />
          </PressableScale>
        ) : null}
      </View>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 8 },
  label: { fontSize: 14, fontWeight: '600', color: C.text },
  box: { minHeight: 54, flexDirection: 'row', alignItems: 'center', backgroundColor: C.field, borderRadius: RADIUS.control },
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: C.action,
    backgroundColor: C.surface,
  },
  icon: { marginLeft: 16 },
  // En la web, sin posición propia el texto queda debajo del recuadro del foco.
  input: { position: 'relative', zIndex: 1, flex: 1, minWidth: 0, minHeight: 54, paddingHorizontal: 12, fontSize: 16, color: C.ink, outlineWidth: 0 },
  eye: { width: 48, height: 48, marginRight: 4, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13, lineHeight: 18, color: C.muted },
});

export default Field;
