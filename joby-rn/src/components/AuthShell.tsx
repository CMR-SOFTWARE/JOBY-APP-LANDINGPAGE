import React, { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FONT, GRADIENT, GRADIENT_DIRECTION, RADIUS, SHADOW } from '../constants/design';
import { BackButton } from './ui/BackButton';
import { Entrance } from './ui/Entrance';
import { HelpButton } from './ui/HelpButton';

type Props = { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode };

/** Marco común de ingreso y registro: encabezado de marca y formulario en una tarjeta encima. */
export function AuthShell({ title, subtitle, children, footer }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />
      <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={GRADIENT.header} {...GRADIENT_DIRECTION} style={[s.hero, { paddingTop: insets.top + 12 }]}>
            <View style={s.bar}>
              <BackButton />
              <HelpButton tone="brand" />
            </View>
            <Image source={require('../../assets/images/logo-transparent.png')} style={s.logo} contentFit="contain" accessibilityLabel="Joby" />
          </LinearGradient>
          <View style={s.column}>
            <Entrance style={s.card}>
              <View>
                <Text style={s.title} accessibilityRole="header" aria-level={1}>{title}</Text>
                {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
              </View>
              {children}
            </Entrance>
            {footer ? <Entrance index={2} style={s.footer}>{footer}</Entrance> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  hero: { paddingHorizontal: 16, paddingBottom: 72, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 1088, alignSelf: 'center' },
  logo: { width: 176, height: 72, alignSelf: 'center' },
  column: { width: '100%', maxWidth: 472, alignSelf: 'center', paddingHorizontal: 16, marginTop: -52 },
  card: { backgroundColor: C.surface, borderRadius: RADIUS.sheet, padding: 22, gap: 18, ...SHADOW.floating },
  title: { fontSize: 26, lineHeight: 32, fontFamily: FONT.extraBold, color: C.ink },
  subtitle: { marginTop: 6, fontSize: 15, lineHeight: 22, color: C.muted },
  footer: { marginTop: 22, gap: 14 },
});

export default AuthShell;
