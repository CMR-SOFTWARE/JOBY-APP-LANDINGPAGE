// Placeholder para disponibilidad
import { View, Text, StyleSheet } from 'react-native';
import { BackButton } from '../../src/components/ui/BackButton';

export default function AvailabilityPage() {
  return (
    <View style={styles.container}>
      <BackButton tone="light" fallback="/worker/home" style={styles.back} />
      <Text style={styles.title}>Disponibilidad</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { position: 'absolute', top: 52, left: 16 },
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    color: '#FF7A22',
    fontWeight: 'bold',
  },
});
