import { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  Modal,
  Linking,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '../src/components/ui/PressableScale';
import { Entrance } from '../src/components/ui/Entrance';
import { Icon } from '../src/components/ui/Icon';
import { HelpButton } from '../src/components/ui/HelpButton';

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
      <StatusBar barStyle="dark-content" backgroundColor="#F5F3EF" />
      <ScrollView
        contentContainerStyle={[
          styles.gradient,
          { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 16 },
        ]}
      >
        <View style={styles.contentCard}>
          <Entrance index={0} style={styles.brandHeader}>
            <LinearGradient
              colors={['#F4A261', '#FF7A2F']}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={styles.brandLogoWrap}
            >
              <Image
                source={require('../assets/images/logo-transparent.png')}
                style={styles.brandLogo}
                contentFit="contain"
              />
            </LinearGradient>
            <Text style={styles.welcomeText}>Bienvenido a la plataforma</Text>
            <Text style={styles.questionText}>¿Cómo querés usar JOBY?</Text>
          </Entrance>

          <Entrance index={2} style={styles.optionsContainer}>
            <PressableScale style={[styles.optionCard, styles.clientCard]} onPress={handleClientPress}>
              <View style={[styles.optionIconWrapper, styles.clientIconWrapper]}>
                <Icon name="account-search-outline" size={28} color="#C2410C" />
              </View>
              <View style={styles.optionCopy}>
                <Text style={styles.optionTitle}>Soy Cliente</Text>
                <Text style={styles.optionSubtitle}>Necesito contratar servicios para el hogar u oficina</Text>
                <Text style={[styles.optionAction, styles.clientAction]}>Comenzar <Icon name="arrow-right" size={16} color="#C2410C" /></Text>
              </View>
            </PressableScale>

            <PressableScale style={[styles.optionCard, styles.workerCard]} onPress={handleWorkerPress}>
              <View style={[styles.optionIconWrapper, styles.workerIconWrapper]}>
                <Icon name="toolbox-outline" size={28} color="#2563EB" />
              </View>
              <View style={styles.optionCopy}>
                <Text style={styles.optionTitle}>Soy Trabajador</Text>
                <Text style={styles.optionSubtitle}>Ofrezco mis servicios profesionales</Text>
                <Text style={[styles.optionAction, styles.workerAction]}>Comenzar <Icon name="arrow-right" size={16} color="#2563EB" /></Text>
              </View>
            </PressableScale>

            <PressableScale style={styles.guestButton} onPress={() => router.push('/client/home')}>
              <Icon name="eye-outline" size={22} color="#C2410C" />
              <Text style={styles.guestText}>Mirar como invitado</Text>
            </PressableScale>
          </Entrance>

          <Entrance index={4} style={styles.featuresList}>
            <View style={styles.featureRow}>
              <Icon name="check" size={18} color="#C2410C" style={styles.featureBullet} />
              <Text style={styles.featureText}>Publicá o encontrá trabajos de forma rápida</Text>
            </View>
            <View style={styles.featureRow}>
              <Icon name="check" size={18} color="#C2410C" style={styles.featureBullet} />
              <Text style={styles.featureText}>Conectá con personas según tus necesidades</Text>
            </View>
            <View style={styles.featureRow}>
              <Icon name="check" size={18} color="#C2410C" style={styles.featureBullet} />
              <Text style={styles.featureText}>Gestioná tus servicios en un solo lugar</Text>
            </View>
          </Entrance>

          <HelpButton label="Ayuda, seguridad y cuenta" onPress={() => router.push('/seguridad')} style={styles.safetyLink} />

          <Text style={styles.developerFooter}>
            Desarrollado por{' '}
            <Text style={styles.developerLink} onPress={handleOpenCmr}>
              CMR
            </Text>
          </Text>
        </View>
      </ScrollView>

      {/* Modal Trabajador */}
      <Modal
        visible={showWorkerDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowWorkerDialog(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Soy trabajador</Text>
            <Text style={styles.modalSubtitle}>¿Ya tenés cuenta en Joby?</Text>

            <View style={styles.modalButtons}>
              <PressableScale style={styles.modalLoginButton} onPress={handleWorkerLogin}>
                <Text style={styles.modalLoginText}>Ya tengo cuenta</Text>
              </PressableScale>

              <PressableScale style={styles.modalRegisterButton} onPress={handleWorkerRegister}>
                <Text style={styles.modalRegisterText}>Quiero registrarme</Text>
              </PressableScale>
            </View>

            <PressableScale onPress={() => setShowWorkerDialog(false)} style={styles.modalCancel}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </PressableScale>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F3EF',
  },
  gradient: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  contentCard: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 0,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandLogoWrap: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#FF7A00',
  },
  brandLogo: {
    width: 210,
    height: 86,
  },
  welcomeText: {
    fontSize: 16,
    fontWeight: '400',
    color: '#374151',
    marginBottom: 16,
  },
  questionText: {
    fontSize: 30,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
    textAlign: 'center',
  },
  optionsContainer: {
    width: '100%',
    gap: 14,
  },
  optionCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  clientCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F5C89B',
  },
  workerCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#BDD2F9',
  },
  guestButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#C2410C',
  },
  guestText: { fontSize: 16, fontWeight: '600', color: '#C2410C' },
  optionIconWrapper: {
    width: 50,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  clientIconWrapper: {
    backgroundColor: '#FFF2E2',
  },
  workerIconWrapper: {
    backgroundColor: '#E8F0FF',
  },
  optionCopy: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  optionSubtitle: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 10,
  },
  optionAction: {
    fontSize: 16,
    fontWeight: '500',
  },
  clientAction: {
    color: '#C2410C',
  },
  workerAction: {
    color: '#2563EB',
  },
  featuresList: {
    width: '100%',
    marginTop: 18,
    paddingHorizontal: 4,
    gap: 8,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureBullet: {
    marginRight: 10,
  },
  featureText: {
    fontSize: 14,
    color: '#1F2937',
    fontWeight: '400',
  },
  safetyLink: {
    marginTop: 20,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  developerFooter: {
    marginTop: 8,
    marginBottom: 24,
    textAlign: 'center',
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '400',
  },
  developerLink: {
    fontSize: 13,
    color: '#F97316',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#6B7280',
    marginBottom: 24,
  },
  modalButtons: {
    alignSelf: 'stretch',
    gap: 12,
    marginBottom: 8,
  },
  modalLoginButton: {
    backgroundColor: '#C2410C',
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLoginText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalRegisterButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C2410C',
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalRegisterText: {
    color: '#C2410C',
    fontSize: 16,
    fontWeight: '600',
  },
  modalCancel: {
    minHeight: 44,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '500',
  },
});
