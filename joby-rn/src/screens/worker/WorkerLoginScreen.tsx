import React, { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { LegalLinks } from '../../components/ui/LegalLinks';
import { AuthShell } from '../../components/AuthShell';
import { ActionButton } from '../../components/ui/ActionButton';
import { Field } from '../../components/ui/Field';
import { LinkText } from '../../components/ui/LinkText';
import { Notice } from '../../components/ui/Notice';
import { C } from '../../constants/design';
import { haptics } from '../../utils/haptics';
import { workerSupabase } from '../../config/supabase';
import { refreshWorkerAuthUser } from '../../auth/workerSession';
import AuthServiceFlutter from '../../services/authServiceFlutter';
import { disabledAccountMessage } from '../../utils/authErrors';
import { webPath, webUrl } from '../../utils/webPath';

/**
 * PANTALLA DE LOGIN PARA TRABAJADORES
 * - Usa exclusivamente la base de trabajadores (`workerSupabase`)
 * - Solo permite acceso a cuentas con perfil en `workers`
 * - Si no existe perfil de trabajador, cierra sesión y muestra error
 */
const WorkerLoginScreen: React.FC = () => {
  const router = useRouter();
  // No usar las mismas credenciales de prueba que el login cliente/admin (opcional: EXPO_PUBLIC_DEV_WORKER_*)
  const [email, setEmail] = useState(process.env.EXPO_PUBLIC_DEV_WORKER_LOGIN_EMAIL ?? '');
  const [password, setPassword] = useState(process.env.EXPO_PUBLIC_DEV_WORKER_LOGIN_PASSWORD ?? '');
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
      // Solo si la navegación no se completó: si no, recargaba la pantalla recién abierta.
      setTimeout(() => {
        if (window.location.pathname === webPath('/worker-login')) window.location.href = webPath(path);
      }, 2000);
    } else {
      router.replace(path as any);
    }
  };

  const showError = (msg: string) => {
    haptics.error();
    setErrorMsg(msg);
    setSuccessMsg('');
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const handleLogin = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      showError('Completá todos los campos');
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
      showError('Escribí tu email primero para recuperar la contraseña');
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
        setSuccessMsg('Se envió un email para restablecer tu contraseña');
        setTimeout(() => setSuccessMsg(''), 5000);
      })
      .catch(() => showError('No se pudo enviar el email de recuperación. Intentalo de nuevo.'));
  };


  const handleRegister = () => {
    router.push('/worker-signup' as any);
  };

  return (
    <AuthShell title="Ingreso de trabajadores" subtitle="Administrá tu perfil, tus rubros y tu disponibilidad.">
      <Field
        label="Email"
        icon="email-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="tu@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
      />
      <View>
        <Field
          label="Contraseña"
          icon="lock-outline"
          password
          value={password}
          onChangeText={setPassword}
          placeholder="Tu contraseña"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          onSubmitEditing={() => void handleLogin()}
        />
        <LinkText label="¿Olvidaste tu contraseña?" onPress={handleForgotPassword} align="flex-start" />
      </View>
      <Notice text={errorMsg} tone="error" />
      <Notice text={successMsg} tone="success" />
      <ActionButton label={isLoading ? 'Ingresando...' : 'Ingresar'} loading={isLoading} onPress={() => void handleLogin()} />
      <View style={styles.links}>
        <LinkText lead="¿No tenés cuenta?" label="Registrate como trabajador" onPress={handleRegister} />
        <LegalLinks />
      </View>
    </AuthShell>
  );
};

const styles = StyleSheet.create({
  links: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 },
});

export default WorkerLoginScreen;
