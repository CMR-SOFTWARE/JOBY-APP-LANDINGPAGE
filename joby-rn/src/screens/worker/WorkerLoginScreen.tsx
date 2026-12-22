import React, { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Linking,
  Image,
} from 'react-native';
import { Icon } from '../../components/ui/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { PRIVACY_POLICY_URL } from '../../constants/locationDisclosure';
import { workerSupabase } from '../../config/supabase';
import { refreshWorkerAuthUser } from '../../auth/workerSession';
import AuthServiceFlutter from '../../services/authServiceFlutter';
import { disabledAccountMessage } from '../../utils/authErrors';
import { BackButton } from '../../components/ui/BackButton';
import { HelpButton } from '../../components/ui/HelpButton';
import { webPath, webUrl } from '../../utils/webPath';

/**
 * PANTALLA DE LOGIN PARA TRABAJADORES
 * - Usa exclusivamente la base de trabajadores (`workerSupabase`)
 * - Solo permite acceso a cuentas con perfil en `workers`
 * - Si no existe perfil de trabajador, cierra sesión y muestra error
 */
const WorkerLoginScreen: React.FC = () => {
  const TERMS_URL = PRIVACY_POLICY_URL;
  const router = useRouter();
  // No usar las mismas credenciales de prueba que el login cliente/admin (opcional: EXPO_PUBLIC_DEV_WORKER_*)
  const [email, setEmail] = useState(process.env.EXPO_PUBLIC_DEV_WORKER_LOGIN_EMAIL ?? '');
  const [password, setPassword] = useState(process.env.EXPO_PUBLIC_DEV_WORKER_LOGIN_PASSWORD ?? '');
  const [obscureText, setObscureText] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const safeNavigate = (path: string) => {
    console.log('[WorkerLogin] Navigating to:', path);
    if (Platform.OS === 'web') {
      try {
        router.replace(path as any);
      } catch {
        (window as any).location.href = webPath(path);
      }
      setTimeout(() => { (window as any).location.href = webPath(path); }, 2000);
    } else {
      router.replace(path as any);
    }
  };

  const showError = (msg: string) => {
    setErrorMsg(msg);
    setSuccessMsg('');
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const handleLogin = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      showError('Por favor completa todos los campos');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    try {
      let signErr: any = null;
      const enteredPassword = password;
      const trimmedPassword = password.trim();

      let signInData: { session: Session | null } | null = null;
      ({ data: signInData, error: signErr } = await workerSupabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: enteredPassword,
      }));

      // Android/autofill suele pegar espacios invisibles al inicio/fin.
      // Si falla el primer intento y hay diferencia al trim, reintentar con password saneada.
      if (signErr && trimmedPassword !== enteredPassword && trimmedPassword.length > 0) {
        ({ data: signInData, error: signErr } = await workerSupabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: trimmedPassword,
        }));
      }

      if (signErr) throw signErr;

      // Usar el usuario devuelto por signIn (evita depender del cache/getSession justo después del login).
      let authedUser = signInData?.session?.user ?? null;
      await refreshWorkerAuthUser();
      if (!authedUser) {
        authedUser = (await refreshWorkerAuthUser()) ?? null;
      }
      if (!authedUser) {
        await workerSupabase.auth.signOut();
        showError('No se pudo obtener la sesión. Probá de nuevo.');
        return;
      }

      console.log('[WorkerLogin] Auth OK, checking worker...');

      // En esta pantalla importa primero si hay fila en `workers` (independiente del login cliente/admin).
      const workerRow = await AuthServiceFlutter.fetchWorkerRowForUser(authedUser.id, authedUser.email);
      if (workerRow) {
        const st = String(workerRow.status ?? '').toLowerCase();
        if (st === 'approved') {
          safeNavigate('/worker/home');
          return;
        }
        await workerSupabase.auth.signOut();
        if (st === 'rejected') {
          const reason = String(workerRow.rejection_reason ?? '').trim();
          showError(
            reason
              ? `Tu solicitud fue rechazada. Motivo: ${reason}`
              : 'Tu solicitud fue rechazada por administración.'
          );
          return;
        }
        showError(
          'Tu solicitud está pendiente de aprobación. Cuando un administrador la acepte, podrás ingresar con tu email y contraseña.'
        );
        return;
      }

      await workerSupabase.auth.signOut();
      showError(
        'Esta cuenta no está registrada como trabajador. Ingresá con una cuenta de trabajador.'
      );
    } catch (error: any) {
      console.error('[WorkerLogin] Error:', error);
      let msg = 'Ocurrió un error al iniciar sesión';
      const disabled = disabledAccountMessage(error);
      const code = String(error?.code ?? '').toLowerCase();
      const rawMessage = String(error?.message ?? '');
      const normalizedMessage = rawMessage.toLowerCase();
      if (disabled) {
        msg = disabled;
      } else if (
        code === 'invalid_credentials' ||
        normalizedMessage.includes('invalid login') ||
        normalizedMessage.includes('invalid credentials')
      ) {
        msg = 'No se pudo iniciar sesión. Verificá el email y la contraseña.';
      } else if (
        code === 'email_not_confirmed' ||
        normalizedMessage.includes('email not confirmed') ||
        normalizedMessage.includes('not confirmed')
      ) {
        msg =
          'Tu cuenta figura con email sin confirmar en Auth. En Joby el trabajador no tiene que validar el correo: si te registraste con el formulario actual y ves esto, avisá a soporte. Cuentas antiguas pueden confirmarse desde Supabase → Authentication → Users.';
      }
      else msg = error.message || msg;
      showError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      showError('Ingrese su email primero para recuperar la contraseña');
      return;
    }
    const redirectTo =
      Platform.OS === 'web'
        ? webUrl('/reset-password?role=worker')
        : 'joby://reset-password?role=worker';
    workerSupabase.auth
      .resetPasswordForEmail(normalizedEmail, { redirectTo })
      .then(({ error }) => {
        if (error) throw error;
        setErrorMsg('');
        setSuccessMsg('Se envió un email para restablecer su contraseña');
        setTimeout(() => setSuccessMsg(''), 5000);
      })
      .catch(() => showError('No se pudo enviar el email de recuperación. Intentalo de nuevo.'));
  };


  const handleRegister = () => {
    router.push('/worker-signup' as any);
  };

  const handleOpenTerms = async () => {
    try {
      await Linking.openURL(TERMS_URL);
    } catch {
      showError('No se pudo abrir términos y condiciones');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F6F7F9" />

      <LinearGradient
        colors={['#F6F7F9', '#EEF1F4']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.gradient}
      >
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {/* Header */}
            <View style={styles.header}>
              <BackButton tone="light" />
              <Text style={styles.headerTitle}>Iniciar sesión</Text>
              <HelpButton />
            </View>

            <View style={styles.logoSection}>
              <View style={styles.logoBadge}>
                <Image
                  source={require('../../../assets/images/logo-transparent.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
            </View>

            {/* Form */}
            <View style={styles.formContainer}>
              <Text style={styles.formTitle}>Iniciar sesión</Text>

              <Text style={styles.inputLabel}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Ingrese su email"
                placeholderTextColor="#888"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={styles.inputLabel}>Contraseña</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Ingrese su contraseña"
                  placeholderTextColor="#888"
                  secureTextEntry={obscureText}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="default"
                />
                <TouchableOpacity
                  onPress={() => setObscureText(!obscureText)}
                  style={styles.eyeButton}
                  accessibilityRole="button"
                  accessibilityLabel={obscureText ? 'Mostrar contraseña' : 'Ocultar contraseña'}
                >
                  <Icon name={obscureText ? 'eye-outline' : 'eye-off-outline'} size={22} color="#6B7280" />
                </TouchableOpacity>
              </View>

              {/* Error/Success Banner */}
              {errorMsg ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.bannerText}>{errorMsg}</Text>
                </View>
              ) : null}
              {successMsg ? (
                <View style={styles.successBanner}>
                  <Text style={styles.bannerText}>{successMsg}</Text>
                </View>
              ) : null}

              {/* Iniciar Sesión */}
              <TouchableOpacity
                style={[styles.primaryButton, isLoading && styles.disabledButton]}
                onPress={handleLogin}
                disabled={isLoading}
              >
                <Text style={styles.primaryButtonText}>
                  {isLoading ? 'Iniciando...' : 'Iniciar Sesión'}
                </Text>
              </TouchableOpacity>

              {/* Forgot password */}
              <TouchableOpacity onPress={handleForgotPassword}>
                <Text style={styles.tertiaryLink}>¿Olvidó su contraseña?</Text>
              </TouchableOpacity>

              {/* Register as worker */}
              <TouchableOpacity onPress={handleRegister}>
                <Text style={styles.tertiaryLink}>¿No tienes cuenta? Registrarse como trabajador</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={handleOpenTerms}>
                <Text style={styles.termsLink}>Ver términos y condiciones</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F3EF' },
  gradient: { flex: 1 },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 24 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 24, paddingTop: 56, paddingBottom: 8,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1F2937' },
  logoSection: { alignItems: 'center', marginTop: 8, marginBottom: 18 },
  logoBadge: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#FF7A22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: { width: 28, height: 28 },
  formContainer: {
    marginHorizontal: 20,
    marginTop: 0,
    paddingHorizontal: 20,
    paddingVertical: 20,
    alignItems: 'stretch',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
  },
  formTitle: { fontSize: 36, fontWeight: '700', color: '#111827', marginBottom: 14 },
  inputLabel: { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 8 },
  input: {
    width: '100%', height: 48, backgroundColor: '#F3F4F6',
    borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB',
    paddingHorizontal: 14, fontSize: 15, color: '#2A2A2A',
    marginBottom: 16,
  },
  passwordContainer: {
    width: '100%', height: 48, backgroundColor: '#F3F4F6',
    borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB',
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, marginBottom: 16,
  },
  passwordInput: { flex: 1, fontSize: 15, color: '#2A2A2A' },
  eyeButton: { padding: 5 },
  primaryButton: {
    width: '100%', minHeight: 50, backgroundColor: '#FF7A22',
    borderRadius: 8, justifyContent: 'center', alignItems: 'center',
    marginBottom: 14,
  },
  disabledButton: { opacity: 0.6 },
  primaryButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  tertiaryLink: { fontSize: 14, color: '#FF7A22', fontWeight: '500', marginTop: 10, textAlign: 'center' },
  termsLink: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
    marginTop: 10,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  errorBanner: {
    width: '100%', backgroundColor: 'rgba(220,38,38,0.9)', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16,
  },
  successBanner: {
    width: '100%', backgroundColor: 'rgba(22,163,74,0.9)', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16,
  },
  bannerText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});

export default WorkerLoginScreen;
