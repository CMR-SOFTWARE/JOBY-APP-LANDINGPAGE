import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Linking, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton } from '../src/components/ui/ActionButton';
import { Entrance } from '../src/components/ui/Entrance';
import { HelpButton } from '../src/components/ui/HelpButton';
import { Icon, type IconName } from '../src/components/ui/Icon';
import { PressableScale } from '../src/components/ui/PressableScale';
import { Sheet } from '../src/components/ui/Sheet';
import { C, FONT, GRADIENT, GRADIENT_DIRECTION, RADIUS, SHADOW } from '../src/constants/design';

const BENEFITS: [IconName, string][] = [
  ['map-marker-check-outline', 'Trabajadores de tu localidad'],
  ['shield-check-outline', 'Revisamos cada solicitud antes de publicarla'],
  ['message-text-outline', 'Contacto directo, sin intermediarios'],
];

function RoleCard({ dark = false, icon, title, text, onPress }: { dark?: boolean; icon: IconName; title: string; text: string; onPress: () => void }) {
  return (
    <PressableScale style={[styles.role, dark && styles.roleDark]} onPress={onPress} accessibilityLabel={`${title}. ${text}`}>
      {dark ? <LinearGradient colors={GRADIENT.dark} {...GRADIENT_DIRECTION} style={StyleSheet.absoluteFill} /> : null}
      <View style={[styles.roleIcon, dark && styles.roleIconDark]}>
        <Icon name={icon} size={30} color={dark ? '#FFB27F' : C.action} />
      </View>
      <View style={styles.roleCopy}>
        <Text style={[styles.roleTitle, dark && styles.onDark]}>{title}</Text>
        <Text style={[styles.roleText, dark && styles.onDarkSoft]}>{text}</Text>
      </View>
      <Icon name="arrow-right" size={22} color={dark ? '#FFB27F' : C.action} />
    </PressableScale>
  );
}

export default function IndexScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [showWorkerDialog, setShowWorkerDialog] = useState(false);

  const handleClientPress = () => {
    router.push('/(auth)/client-login');
  };

  const handleWorkerPress = () => {
    setShowWorkerDialog(true);
  };

  const handleWorkerLogin = () => {
    setShowWorkerDialog(false);
    router.push('/(auth)/worker-login');
  };

  const handleWorkerRegister = () => {
    setShowWorkerDialog(false);
    router.push('/worker-signup');
  };

  const CMR_INSTAGRAM_URL = 'https://www.instagram.com/cmrsoftware.sn/';

  const handleOpenCmr = () => {
    void Linking.openURL(CMR_INSTAGRAM_URL);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
        <LinearGradient colors={GRADIENT.header} {...GRADIENT_DIRECTION} style={[styles.hero, { paddingTop: insets.top + 32 }]}>
          <Entrance style={styles.heroContent}>
            <Image
              source={require('../assets/images/logo-transparent.png')}
              style={styles.logo}
              contentFit="contain"
              accessibilityLabel="Joby"
            />
            <Text style={styles.question} accessibilityRole="header" aria-level={1}>¿Cómo querés usar Joby?</Text>
          </Entrance>
        </LinearGradient>

        <View style={styles.column}>
          <Entrance index={1}>
            <RoleCard
              icon="account-search-outline"
              title="Soy cliente"
              text="Necesito contratar un servicio"
              onPress={handleClientPress}
            />
          </Entrance>
          <Entrance index={2}>
            <RoleCard
              dark
              icon="toolbox-outline"
              title="Soy trabajador"
              text="Quiero ofrecer mis servicios"
              onPress={handleWorkerPress}
            />
          </Entrance>
          <Entrance index={3}>
            <ActionButton label="Mirar como invitado" icon="eye-outline" variant="secondary" onPress={() => router.push('/client/home')} />
          </Entrance>

          <Entrance index={4} style={styles.benefits}>
            {BENEFITS.map(([icon, text]) => (
              <View key={text} style={styles.benefit}>
                <Icon name={icon} size={22} color={C.action} />
                <Text style={styles.benefitText}>{text}</Text>
              </View>
            ))}
          </Entrance>

          <View style={styles.footer}>
            <HelpButton label="Ayuda, seguridad y cuenta" onPress={() => router.push('/seguridad')} />
            <PressableScale onPress={handleOpenCmr} accessibilityRole="link" style={styles.developer}>
              <Text style={styles.developerText}>
                Desarrollado por <Text style={styles.developerLink}>CMR</Text>
              </Text>
            </PressableScale>
          </View>
        </View>
      </ScrollView>

      <Sheet
        visible={showWorkerDialog}
        onClose={() => setShowWorkerDialog(false)}
        icon="toolbox-outline"
        title="Soy trabajador"
        text="¿Ya tenés cuenta en Joby?"
      >
        <ActionButton label="Quiero registrarme" onPress={handleWorkerRegister} />
        <ActionButton label="Ya tengo cuenta" variant="secondary" onPress={handleWorkerLogin} />
        <ActionButton label="Cancelar" variant="plain" onPress={() => setShowWorkerDialog(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  hero: { paddingHorizontal: 24, paddingBottom: 84, borderBottomLeftRadius: 40, borderBottomRightRadius: 40 },
  heroContent: { alignItems: 'center', gap: 18 },
  logo: { width: 224, height: 92 },
  question: { fontSize: 28, lineHeight: 35, fontFamily: FONT.extraBold, color: '#FFFFFF', textAlign: 'center', maxWidth: 320 },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 16, marginTop: -52, gap: 14 },
  role: {
    minHeight: 104, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18,
    borderRadius: 24, backgroundColor: C.surface, overflow: 'hidden', ...SHADOW.floating,
  },
  roleDark: { backgroundColor: C.ink },
  roleIcon: { width: 60, height: 60, borderRadius: 20, backgroundColor: C.tint, alignItems: 'center', justifyContent: 'center' },
  roleIconDark: { backgroundColor: 'rgba(255,178,127,0.14)' },
  roleCopy: { flex: 1, gap: 4 },
  roleTitle: { fontSize: 19, fontFamily: FONT.bold, color: C.ink },
  roleText: { fontSize: 15, lineHeight: 21, color: C.muted },
  onDark: { color: '#FFFFFF' },
  onDarkSoft: { color: '#D9CFC9' },
  benefits: { marginTop: 10, padding: 18, gap: 14, borderRadius: RADIUS.card, backgroundColor: '#F1EDEA' },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitText: { flex: 1, fontSize: 15, lineHeight: 21, color: C.text },
  footer: { alignItems: 'center', marginTop: 4 },
  developer: { minHeight: 44, justifyContent: 'center' },
  developerText: { fontSize: 13, color: C.muted },
  developerLink: { color: C.action, fontWeight: '700' },
});
