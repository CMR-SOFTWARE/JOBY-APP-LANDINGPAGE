import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../components/ui/Icon';
import { PressableScale } from '../../components/ui/PressableScale';

export type Minor = { id: string; name: string; detail: string; kind: 'Cliente' | 'Trabajador' };

/** Etiqueta roja para cualquier lista del panel. */
export function MinorBadge() {
  return (
    <View style={styles.badge}>
      <Icon name="account-cancel-outline" size={16} color="#FFFFFF" />
      <Text style={styles.badgeText}>Menor de edad</Text>
    </View>
  );
}

type Props = {
  minors: Minor[];
  /** No se pudo leer la lista de clientes. */
  error: string | null;
  onEnable: (minor: Minor) => void;
};

export function MinorsPanel({ minors, error, onEnable }: Props) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.intro}>
        Cuentas deshabilitadas: no pueden ingresar ni aparecen en las búsquedas. A quien ya tenía cuenta se le pide la edad la
        próxima vez que entra.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {minors.length === 0 && !error ? <Text style={styles.empty}>No hay cuentas de menores de edad</Text> : null}
      {minors.map((minor) => (
        <View key={`${minor.kind}-${minor.id}`} style={styles.card}>
          <MinorBadge />
          <Text style={styles.name}>{minor.name}</Text>
          <Text style={styles.detail}>{[minor.kind, minor.detail].filter(Boolean).join(' · ')}</Text>
          <PressableScale onPress={() => onEnable(minor)} style={styles.button}>
            <Text style={styles.buttonText}>Volver a habilitar</Text>
          </PressableScale>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: '#B91C1C', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginVertical: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  intro: { fontSize: 14, lineHeight: 20, color: '#4B5563' },
  error: { fontSize: 14, lineHeight: 20, color: '#991B1B', backgroundColor: '#FEE2E2', borderRadius: 12, padding: 12 },
  empty: { textAlign: 'center', color: '#6B7280', marginTop: 32, fontSize: 16 },
  card: { backgroundColor: '#FEF2F2', borderRadius: 16, borderWidth: 1, borderColor: '#F87171', padding: 16, gap: 2 },
  name: { fontSize: 16, fontWeight: '700', color: '#B91C1C' },
  detail: { fontSize: 13, lineHeight: 19, color: '#7F1D1D' },
  button: {
    minHeight: 44, marginTop: 8, alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF',
  },
  buttonText: { color: '#374151', fontSize: 14, fontWeight: '600' },
});
