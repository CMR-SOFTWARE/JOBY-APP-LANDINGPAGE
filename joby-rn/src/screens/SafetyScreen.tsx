import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase, workerSupabase } from '../config/supabase';
import { refreshAuthUser } from '../auth/session';
import { refreshWorkerAuthUser } from '../auth/workerSession';
import { CHILD_SAFETY_STANDARDS, SAFETY_EMAIL } from '../constants/childSafety';
import { deleteAccount, REPORT_CATEGORIES, sendReport, type ReportCategory } from '../services/safetyService';
import { openPrivacyPolicy } from '../utils/requestForegroundLocationPermission';
import { PressableScale } from '../components/ui/PressableScale';
import { COLORS } from '../utils/constants';
import { BackButton } from '../components/ui/BackButton';

const MIN_DETAILS = 10;

type Session = { kind: 'cliente' | 'trabajador'; email: string };

function confirmDelete(session: Session, onConfirm: () => void) {
  const title = `Eliminar cuenta de ${session.kind}`;
  const message = `Se van a borrar la cuenta ${session.email} y sus datos. No se puede deshacer.`;
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar cuenta', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function SafetyScreen() {
  const insets = useSafeAreaInsets();
  const { workerId, workerName } = useLocalSearchParams<{ workerId?: string; workerName?: string }>();

  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [details, setDetails] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<'sent' | 'error' | null>(null);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    const client = await refreshAuthUser();
    const worker = workerSupabase === supabase ? null : await refreshWorkerAuthUser();
    const found: Session[] = [];
    if (client) found.push({ kind: 'cliente', email: client.email ?? '' });
    if (worker) found.push({ kind: 'trabajador', email: worker.email ?? '' });
    setSessions(found);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSessions().catch(() => {});
    }, [loadSessions])
  );

  const canSend = category !== null && details.trim().length >= MIN_DETAILS && !sending;

  const handleSend = async () => {
    if (!category || !canSend) return;
    setSending(true);
    setResult(null);
    try {
      await sendReport({ category, details, contact, workerId, workerName });
      setResult('sent');
      setDetails('');
      setContact('');
      setCategory(null);
    } catch (error) {
      console.error('[Seguridad] reporte:', error);
      setResult('error');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = (session: Session) =>
    confirmDelete(session, () => {
      setDeleting(true);
      setDeleteMessage(null);
      deleteAccount(session.kind === 'trabajador' ? workerSupabase : supabase)
        .then(async () => {
          await loadSessions();
          setDeleteMessage('Tu cuenta y tus datos fueron eliminados.');
        })
        .catch((error) => {
          console.error('[Seguridad] borrar cuenta:', error);
          setDeleteMessage(`No pudimos eliminar la cuenta. Probá de nuevo o escribinos a ${SAFETY_EMAIL}.`);
        })
        .finally(() => setDeleting(false));
    });


  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar barStyle="light-content" />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <BackButton />
        <Text style={styles.headerTitle}>Ayuda, seguridad y cuenta</Text>
        <View style={styles.back} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.title}>Reportar un problema</Text>
          <Text style={styles.text}>
            {workerName ? `Reporte sobre ${workerName}. ` : ''}Podés hacerlo sin tener cuenta.
          </Text>

          {REPORT_CATEGORIES.map((item) => {
            const active = category === item.id;
            return (
              <PressableScale
                key={item.id}
                onPress={() => setCategory(item.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={[styles.option, active && styles.optionActive]}
              >
                <View style={[styles.radio, active && styles.radioActive]} />
                <Text style={styles.optionText}>{item.label}</Text>
              </PressableScale>
            );
          })}

          <TextInput
            style={[styles.input, styles.textarea]}
            value={details}
            onChangeText={setDetails}
            placeholder="Contanos qué pasó"
            placeholderTextColor="#6B7280"
            multiline
            maxLength={2000}
            accessibilityLabel="Detalle del reporte"
          />
          <TextInput
            style={styles.input}
            value={contact}
            onChangeText={setContact}
            placeholder="Email o teléfono (opcional)"
            placeholderTextColor="#6B7280"
            autoCapitalize="none"
            maxLength={200}
            accessibilityLabel="Contacto opcional"
          />
          <Text style={styles.hint}>No adjuntes ni reenvíes imágenes de menores. Describí dónde las viste.</Text>

          <PressableScale
            onPress={() => void handleSend()}
            disabled={!canSend}
            style={[styles.primary, !canSend && styles.disabled]}
          >
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Enviar reporte</Text>}
          </PressableScale>

          {result === 'sent' ? (
            <Text style={styles.success} accessibilityLiveRegion="polite">
              Recibimos tu reporte. Lo vamos a revisar.
            </Text>
          ) : null}
          {result === 'error' ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              No se pudo enviar. Revisá tu conexión y probá de nuevo, o escribinos a {SAFETY_EMAIL}.
            </Text>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Seguridad infantil</Text>
          {CHILD_SAFETY_STANDARDS.map((item) => (
            <View key={item.title} style={styles.standard}>
              <Text style={styles.subtitle}>{item.title}</Text>
              <Text style={styles.text}>{item.body}</Text>
            </View>
          ))}
          <Text style={styles.link} onPress={() => void Linking.openURL(`mailto:${SAFETY_EMAIL}`).catch(() => {})}>
            {SAFETY_EMAIL}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Tu cuenta</Text>
          {sessions.length === 0 ? (
            <Text style={styles.text}>
              Iniciá sesión para eliminar tu cuenta desde acá. Si no podés entrar, pedilo a {SAFETY_EMAIL}.
            </Text>
          ) : (
            sessions.map((session) => (
              <PressableScale
                key={session.kind}
                onPress={() => handleDelete(session)}
                disabled={deleting}
                style={[styles.danger, deleting && styles.disabled]}
              >
                <Text style={styles.dangerText}>Eliminar cuenta de {session.kind}</Text>
                <Text style={styles.hint}>{session.email}</Text>
              </PressableScale>
            ))
          )}
          {deleting ? <ActivityIndicator color={COLORS.primary} /> : null}
          {deleteMessage ? (
            <Text style={styles.text} accessibilityLiveRegion="polite">
              {deleteMessage}
            </Text>
          ) : null}
          <Text style={styles.hint}>
            Eliminar la cuenta no cancela una suscripción Premium: hacelo desde Google Play.
          </Text>
          <Text style={styles.link} onPress={openPrivacyPolicy}>
            Política de privacidad
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  header: {
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  content: { padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', padding: 16, gap: 10 },
  title: { fontSize: 20, fontWeight: '700', color: '#111827' },
  subtitle: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  text: { fontSize: 15, lineHeight: 22, color: '#374151' },
  hint: { fontSize: 13, lineHeight: 18, color: '#6B7280' },
  standard: { gap: 2 },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  optionActive: { borderColor: COLORS.primary, backgroundColor: '#FFF3E8' },
  optionText: { fontSize: 15, color: '#1F2937', flexShrink: 1 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#9CA3AF' },
  radioActive: { borderColor: COLORS.primary, borderWidth: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#1F2937',
  },
  textarea: { minHeight: 110, textAlignVertical: 'top' },
  primary: { minHeight: 50, borderRadius: 14, backgroundColor: '#C2410C', alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  disabled: { backgroundColor: '#9CA3AF' },
  success: { fontSize: 15, color: '#047857', fontWeight: '600' },
  error: { fontSize: 15, lineHeight: 21, color: '#B91C1C' },
  danger: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: '#FCA5A5', padding: 12, justifyContent: 'center' },
  dangerText: { fontSize: 15, fontWeight: '700', color: '#B91C1C' },
  link: { fontSize: 15, fontWeight: '600', color: '#C2410C', textDecorationLine: 'underline', paddingVertical: 6 },
});
