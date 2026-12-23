import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmAdult, createAdultClientProfile, declareMinor, hasClientProfile, isAdultConfirmed } from '../../auth/clientProfile';
import { takeClientDestination } from '../../auth/returnTo';
import { refreshAuthUser } from '../../auth/session';
import { refreshWorkerAuthUser } from '../../auth/workerSession';
import { PressableScale } from '../../components/ui/PressableScale';
import { supabase, workerSupabase } from '../../config/supabase';
import { SAFETY_EMAIL } from '../../constants/childSafety';
import { deleteAccount } from '../../services/safetyService';
import { ageOn, birthDateError, formatBirthDate, MIN_AGE, parseBirthDate } from '../../utils/age';
import { BackButton } from '../../components/ui/BackButton';
import { FONT } from '../../constants/design';

/** Pide la edad en el primer ingreso con Google y a las cuentas creadas antes de este control. */
export default function AgeGateScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { cuenta } = useLocalSearchParams<{ cuenta?: string }>();
  const isWorker = cuenta === 'trabajador';
  const client = isWorker ? workerSupabase : supabase;
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Edad menor a la mínima, a la espera de que la persona confirme que no se equivocó al escribir. */
  const [minorAge, setMinorAge] = useState<number | null>(null);
  const [rejected, setRejected] = useState(false);
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    void (async () => {
      const user = await (isWorker ? refreshWorkerAuthUser() : refreshAuthUser());
      if (!user) return router.replace(isWorker ? '/(auth)/worker-login' : '/(auth)/client-login');
      // Si no se puede leer el perfil se toma como cuenta existente: así nunca se borra por error.
      const exists = isWorker || (await hasClientProfile(user.id).catch(() => true));
      if (exists && isAdultConfirmed(user)) return router.replace(isWorker ? '/worker/home' : takeClientDestination());
      setIsNew(!exists);
    })();
  }, [router, isWorker]);

  const leave = async () => {
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
    router.replace('/');
  };

  const handleContinue = async () => {
    const date = parseBirthDate(birthDate);
    const age = date ? ageOn(date) : -1;
    const problem = birthDateError(birthDate);
    if (problem) {
      if (age >= 0 && age < MIN_AGE) setMinorAge(age);
      else setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (isWorker) {
        await confirmAdult(client);
      } else {
        const user = await refreshAuthUser();
        if (!user) return router.replace('/(auth)/client-login');
        await createAdultClientProfile(user);
      }
      router.replace(isWorker ? '/worker/home' : takeClientDestination());
    } catch (e) {
      console.error('[Edad]', e);
      setError('No pudimos guardar tu respuesta. Revisá tu conexión y probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const handleMinor = async () => {
    setError(null);
    setBusy(true);
    try {
      // Google ya creó el usuario nuevo: se borra para no guardar datos de un menor.
      if (isNew) await deleteAccount(client);
      else await declareMinor(client, isWorker ? 'worker' : 'client');
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      setRejected(true);
    } catch (e) {
      console.error('[Edad] menor:', e);
      setError('No pudimos completar el paso. Revisá tu conexión y probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const editDate = () => {
    setMinorAge(null);
    setError(null);
  };

  const [title, text] = rejected
    ? isNew
      ? ['No podemos crear tu cuenta', `Joby es solo para mayores de ${MIN_AGE} años.`]
      : ['Tu cuenta quedó deshabilitada', `Joby es solo para mayores de ${MIN_AGE} años. Si es un error, escribinos a ${SAFETY_EMAIL}.`]
    : minorAge !== null
      ? ['Revisá la fecha', `Escribiste ${birthDate}: tenés ${minorAge} ${minorAge === 1 ? 'año' : 'años'}. Joby es solo para mayores de ${MIN_AGE}. Si la fecha es correcta, ${isNew ? 'no podemos crear tu cuenta' : 'vamos a deshabilitar tu cuenta'}.`]
      : [isNew ? 'Un paso más' : 'Confirmá tu edad', `Joby es solo para mayores de ${MIN_AGE} años. Usamos tu fecha de nacimiento para comprobarlo y no la guardamos.`];

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {!rejected ? <BackButton tone="light" onPress={minorAge !== null ? editDate : () => void leave()} /> : null}
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        <Text style={styles.text}>{text}</Text>

        {!rejected && minorAge === null ? (
          <>
            <Text style={styles.label}>Fecha de nacimiento</Text>
            <TextInput
              style={styles.input}
              value={birthDate}
              onChangeText={(value) => setBirthDate(formatBirthDate(value))}
              placeholder="DD/MM/AAAA"
              placeholderTextColor="#6B7280"
              keyboardType="number-pad"
              maxLength={10}
              accessibilityLabel="Fecha de nacimiento, día, mes y año"
            />
          </>
        ) : null}
        {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}

        {rejected ? (
          <PressableScale onPress={() => void leave()} style={styles.primary}>
            <Text style={styles.primaryText}>Volver al inicio</Text>
          </PressableScale>
        ) : (
          <PressableScale
            onPress={minorAge !== null ? editDate : () => void handleContinue()}
            disabled={busy}
            style={[styles.primary, busy && styles.disabled]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryText}>{minorAge !== null ? 'Corregir la fecha' : 'Continuar'}</Text>
            )}
          </PressableScale>
        )}
        {minorAge !== null && !rejected ? (
          <PressableScale onPress={() => void handleMinor()} disabled={busy} style={styles.secondary}>
            <Text style={styles.secondaryText}>La fecha es correcta</Text>
          </PressableScale>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3EFE9' },
  content: { flexGrow: 1, paddingHorizontal: 24, gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { fontSize: 26, lineHeight: 32, fontFamily: FONT.extraBold, color: '#1C1410' },
  text: { fontSize: 16, lineHeight: 23, color: '#4B5563' },
  label: { fontSize: 14, fontWeight: '500', color: '#111827', marginTop: 12 },
  input: { height: 54, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, color: '#1F2937', backgroundColor: '#FFFFFF' },
  error: { fontSize: 15, lineHeight: 21, color: '#B91C1C' },
  primary: { minHeight: 54, borderRadius: 16, backgroundColor: '#C2410C', alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  secondary: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '600', color: '#4B5563' },
});
