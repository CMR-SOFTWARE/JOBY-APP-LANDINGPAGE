import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PressableScale } from './ui/PressableScale';
import { Icon } from './ui/Icon';
import { forgetReturn, returnToWorker } from '../auth/returnTo';

type Props = { visible: boolean; onClose: () => void; text: string; workerId?: string };

/** Lo que ve un invitado cuando quiere contactar. Después de ingresar vuelve al perfil que estaba mirando. */
export function RegisterPrompt({ visible, onClose, text, workerId }: Props) {
  const router = useRouter();
  const go = (path: '/(auth)/signup' | '/(auth)/client-login') => {
    if (workerId) returnToWorker(workerId);
    else forgetReturn();
    onClose();
    router.push(path);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={s.card} accessibilityViewIsModal>
          <Icon name="account-lock-outline" size={40} color="#C2410C" />
          <Text style={s.title} accessibilityRole="header">Registrate para contactar</Text>
          <Text style={s.text}>{text}</Text>
          <PressableScale style={[s.button, s.primary]} onPress={() => go('/(auth)/signup')}>
            <Text style={s.primaryText}>Crear cuenta gratis</Text>
          </PressableScale>
          <PressableScale style={[s.button, s.secondary]} onPress={() => go('/(auth)/client-login')}>
            <Text style={s.secondaryText}>Ya tengo cuenta</Text>
          </PressableScale>
          <PressableScale style={s.close} onPress={onClose}>
            <Text style={s.closeText}>Seguir mirando</Text>
          </PressableScale>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, alignItems: 'center', gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#1F2937', textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 23, color: '#4B5563', textAlign: 'center', marginBottom: 4 },
  button: { alignSelf: 'stretch', minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: '#C2410C' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondary: { borderWidth: 1, borderColor: '#C2410C' },
  secondaryText: { color: '#C2410C', fontSize: 16, fontWeight: '600' },
  close: { minHeight: 44, paddingHorizontal: 24, justifyContent: 'center' },
  closeText: { fontSize: 16, color: '#4B5563', fontWeight: '500' },
});
