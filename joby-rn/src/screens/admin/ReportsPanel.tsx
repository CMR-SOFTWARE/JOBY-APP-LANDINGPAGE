import React, { useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../components/ui/Icon';
import { PressableScale } from '../../components/ui/PressableScale';
import { REPORT_CATEGORIES, type Report } from '../../services/safetyService';
import { COLORS } from '../../utils/constants';

type Props = {
  /** null mientras carga por primera vez. */
  reports: Report[] | null;
  error: string | null;
  onReload: () => Promise<void>;
  onSetStatus: (report: Report, status: Report['status']) => Promise<void>;
  /** undefined si el trabajador ya no está en la lista. */
  onOpenWorker: (report: Report) => (() => void) | undefined;
};

const label = (report: Report) => REPORT_CATEGORIES.find((c) => c.id === report.category)?.label ?? 'Otro motivo';

/** Convierte el contacto en un enlace si es un correo o un teléfono. */
function contactUrl(contact: string): string | null {
  if (/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(contact)) return `mailto:${contact}`;
  if (/^[\d\s()+-]{6,}$/.test(contact)) return `tel:${contact.replace(/[^\d+]/g, '')}`;
  return null;
}

export function ReportsPanel({ reports, error, onReload, onSetStatus, onOpenWorker }: Props) {
  const [status, setStatus] = useState<Report['status']>('nuevo');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const reload = async () => {
    setRefreshing(true);
    await onReload();
    setRefreshing(false);
  };

  const toggle = async (report: Report) => {
    setBusyId(report.id);
    await onSetStatus(report, report.status === 'nuevo' ? 'resuelto' : 'nuevo');
    setBusyId(null);
  };

  const count = (value: Report['status']) => (reports ?? []).filter((r) => r.status === value).length;
  const visible = (reports ?? [])
    .filter((r) => r.status === status)
    // Los de menores van primero; el resto ya viene del más nuevo al más viejo.
    .sort((a, b) => Number(b.category === 'csae') - Number(a.category === 'csae'));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload()} colors={[COLORS.primary]} />}
    >
      <View style={styles.filters}>
        {(['nuevo', 'resuelto'] as const).map((value) => {
          const active = status === value;
          return (
            <PressableScale
              key={value}
              onPress={() => setStatus(value)}
              accessibilityState={{ selected: active }}
              style={[styles.filter, active && styles.filterActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {value === 'nuevo' ? 'Por revisar' : 'Resueltos'} ({count(value)})
              </Text>
            </PressableScale>
          );
        })}
        <PressableScale onPress={() => void reload()} disabled={refreshing} accessibilityLabel="Actualizar reportes" style={styles.reload}>
          {refreshing ? <ActivityIndicator color={COLORS.primary} /> : <Icon name="refresh" size={22} color="#C2410C" />}
        </PressableScale>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!reports && !error ? <ActivityIndicator color={COLORS.primary} style={styles.loading} /> : null}
      {reports && visible.length === 0 ? (
        <Text style={styles.empty}>{status === 'nuevo' ? 'No hay reportes por revisar' : 'Todavía no resolviste ningún reporte'}</Text>
      ) : null}

      {visible.map((report) => {
        const openWorker = onOpenWorker(report);
        const link = report.contact ? contactUrl(report.contact) : null;
        const urgent = report.category === 'csae';
        return (
          <View key={report.id} style={[styles.card, urgent && styles.cardUrgent]}>
            <Text style={[styles.category, urgent && styles.categoryUrgent]}>
              {urgent ? 'Urgente: ' : ''}
              {label(report)}
            </Text>
            <Text style={styles.meta}>
              {new Date(report.created_at).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}
            </Text>
            <Text style={styles.details} selectable>{report.details}</Text>
            <Text style={styles.meta}>Perfil: {report.reported_name || 'no indicado'}</Text>
            <Text style={styles.meta}>
              Contacto:{' '}
              {report.contact ? (
                <Text
                  selectable
                  style={link ? styles.link : undefined}
                  onPress={link ? () => void Linking.openURL(link).catch(() => {}) : undefined}
                >
                  {report.contact}
                </Text>
              ) : (
                'no dejó'
              )}
            </Text>
            <View style={styles.actions}>
              {openWorker ? (
                <PressableScale onPress={openWorker} style={styles.secondary}>
                  <Text style={styles.secondaryText}>Ver perfil</Text>
                </PressableScale>
              ) : null}
              <PressableScale
                onPress={() => void toggle(report)}
                disabled={busyId !== null}
                style={[report.status === 'nuevo' ? styles.primary : styles.secondary, busyId !== null && styles.disabled]}
              >
                <Text style={report.status === 'nuevo' ? styles.primaryText : styles.secondaryText}>
                  {busyId === report.id ? 'Guardando…' : report.status === 'nuevo' ? 'Marcar resuelto' : 'Volver a abrir'}
                </Text>
              </PressableScale>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const button = { minHeight: 44, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' } as const;

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filter: { ...button, backgroundColor: '#F3F4F6' },
  filterActive: { backgroundColor: '#C2410C' },
  filterText: { fontSize: 14, fontWeight: '600', color: '#4B5563' },
  filterTextActive: { color: '#FFFFFF' },
  reload: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  loading: { marginTop: 32 },
  empty: { textAlign: 'center', color: '#6B7280', marginTop: 32, fontSize: 16 },
  error: { fontSize: 14, lineHeight: 20, color: '#991B1B', backgroundColor: '#FEE2E2', borderRadius: 12, padding: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#EAE5E1', padding: 16, gap: 6 },
  cardUrgent: { borderColor: '#F87171', backgroundColor: '#FEF2F2' },
  category: { fontSize: 16, fontWeight: '700', color: '#1F2937' },
  categoryUrgent: { color: '#B91C1C' },
  meta: { fontSize: 13, lineHeight: 19, color: '#6B7280' },
  details: { fontSize: 15, lineHeight: 22, color: '#1F2937', marginVertical: 4 },
  link: { color: '#C2410C', textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  primary: { ...button, backgroundColor: '#C2410C' },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  secondary: { ...button, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF' },
  secondaryText: { color: '#374151', fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});

export default ReportsPanel;
