import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
} from 'react-native';
import { PRIVACY_POLICY_URL } from '../constants/locationDisclosure';
import { COLORS } from '../utils/constants';
import { Icon } from './ui/Icon';

interface Props {
  visible: boolean;
  onAceptar: () => void;
  onRechazar: () => void;
}

/**
 * Aviso destacado de ubicación (requisito Play Store — política de datos del usuario).
 * Debe mostrarse ANTES de llamar al diálogo de permiso del sistema.
 */
const AvisoUbicacion: React.FC<Props> = ({ visible, onAceptar, onRechazar }) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onRechazar}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Icon name="map-marker-radius-outline" size={52} color="#C2410C" style={styles.icono} />
          <Text style={styles.titulo}>Permiso de ubicación</Text>
          <Text style={styles.descripcion}>
            JOBY usa tu ubicación para mostrarte trabajadores cercanos y para
            que los clientes sepan que estás en camino.{'\n\n'}
            Tu ubicación solo se usa mientras la app está abierta.
          </Text>

          <TouchableOpacity style={styles.btnAceptar} onPress={onAceptar}>
            <Text style={styles.btnAceptarText}>Aceptar y continuar</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnRechazar} onPress={onRechazar}>
            <Text style={styles.btnRechazarText}>No permitir</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkPrivacidad}
            onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})}
          >
            <Text style={styles.linkPrivacidadText}>Ver política de privacidad</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
  },
  icono: {
    marginBottom: 12,
  },
  titulo: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2937',
    marginBottom: 12,
    textAlign: 'center',
  },
  descripcion: {
    fontSize: 15,
    color: '#4B5563',
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  btnAceptar: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 10,
  },
  btnAceptarText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  btnRechazar: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  btnRechazarText: {
    color: '#6B7280',
    fontWeight: '600',
    fontSize: 15,
  },
  linkPrivacidad: {
    paddingVertical: 4,
  },
  linkPrivacidadText: {
    fontSize: 12,
    color: COLORS.primary,
    textDecorationLine: 'underline',
  },
});

export default AvisoUbicacion;
