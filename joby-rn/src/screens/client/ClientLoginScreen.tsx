import React, { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { LegalLinks } from '../../components/ui/LegalLinks';
import { AuthShell } from '../../components/AuthShell';
import { ActionButton } from '../../components/ui/ActionButton';
import { Field } from '../../components/ui/Field';
import { LinkText } from '../../components/ui/LinkText';
import { Notice } from '../../components/ui/Notice';
import { C } from '../../constants/design';
import { haptics } from '../../utils/haptics';
import { GoogleButton } from '../../components/GoogleButton';
import { LocationPermissionSheet } from '../../components/LocationPermissionSheet';
import { requestForegroundLocationPermissionAfterInAppDisclosure } from '../../utils/requestForegroundLocationPermission';
import { AGE_GATE_ROUTE, hasClientProfile } from '../../auth/clientProfile';
import { takeClientDestination } from '../../auth/returnTo';
import { supabase } from '../../config/supabase';
import LocationServiceFlutter from '../../services/locationServiceFlutter';
import { getAuthUser, refreshAuthUser } from '../../auth/session';
import { locationStore } from '../../stores/locationStore';
import { isAdminEmail, isAdminUserId } from '../../config/admin';
import { parseOAuthCodeFromUrl, parseOAuthErrorFromUrl, parseOAuthTokensFromUrl } from '../../utils/oauthRedirect';
import { disabledAccountMessage } from '../../utils/authErrors';
import { webPath, webUrl } from '../../utils/webPath';

export { locationStore };
WebBrowser.maybeCompleteAuthSession();

/**
 * PANTALLA DE LOGIN PARA CLIENTES
 * - Si el usuario es admin �?' redirige a /admin/home
 * - Si el usuario es cliente �?' pide ubicación y va a /client/home
 * - Los workers que entren por acá van al flujo cliente igual
 */
const ClientLoginScreen: React.FC = () => {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');

  const safeNavigate = (path: string) => {
    if (Platform.OS === 'web') {
      try {
        router.replace(path as any);
      } catch {
        (window as any).location.href = webPath(path);
      }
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

  const waitForOAuthSession = async (timeoutMs = 10000, intervalMs = 400) => {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        await refreshAuthUser();
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    return false;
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

      ({ error: signErr } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: enteredPassword,
      }));

      // Android/autofill a veces agrega espacios invisibles.
      if (signErr && trimmedPassword !== enteredPassword && trimmedPassword.length > 0) {
        ({ error: signErr } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: trimmedPassword,
        }));
      }
      if (signErr) throw signErr;
      const authUser = (await refreshAuthUser()) || getAuthUser();
      console.log('[ClientLogin] Auth OK, checking if admin...');

      // Admin tiene acceso directo — whitelist de env vars.
      const isAdminWhitelisted =
        isAdminUserId(authUser?.id) ||
        isAdminEmail(authUser?.email) ||
        isAdminEmail(normalizedEmail);
      if (isAdminWhitelisted) {
        console.log('[ClientLogin] User is admin (whitelist), redirecting to admin panel');
        safeNavigate('/admin/home');
        return;
      }

      // Verificar perfil de cliente en la base de clientes (incluye role para fallback admin).
      const { data: clientProfile, error: clientErr } = await supabase
        .from('client_profiles')
        .select('id, role')
        .eq('id', authUser?.id ?? '')
        .maybeSingle();

      // Fallback: si client_profiles.role = 'admin', redirigir al panel.
      if (clientProfile?.role === 'admin') {
        console.log('[ClientLogin] User is admin (role), redirecting to admin panel');
        safeNavigate('/admin/home');
        return;
      }
      if (clientErr) {
        console.error('[ClientLogin] Error checking client profile:', clientErr);
      }
      const isClientUser = Boolean(clientProfile);
      if (!isClientUser) {
        await supabase.auth.signOut();
        showError('No tenés cuenta de cliente. Registrate como cliente para acceder a esta plataforma.');
        return;
      }

      console.log('[ClientLogin] User is client, showing location modal');
      setShowLocationModal(true);
    } catch (error: any) {
      console.error('[ClientLogin] Error:', error);
      let msg = 'Ocurrió un error al iniciar sesión';
      const disabled = disabledAccountMessage(error);
      if (disabled) msg = disabled;
      else if (error.message?.includes('Invalid login')) msg = 'Email o contraseña incorrectos';
      else if (error.message?.includes('Email not confirmed')) {
        msg = 'Tu email aún no está confirmado. Revisá tu correo y luego volvé a iniciar sesión.';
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
        ? (typeof window !== 'undefined' ? webUrl('/reset-password?role=client') : undefined)
        : 'joby://reset-password?role=client';
    supabase.auth
      .resetPasswordForEmail(normalizedEmail, { redirectTo })
      .then(({ error }) => {
        if (error) throw error;
        setErrorMsg('');
        setSuccessMsg('Te enviamos un email para restablecer tu contraseña');
        setTimeout(() => setSuccessMsg(''), 5000);
      })
      .catch(() => showError('No se pudo enviar el email de recuperación. Intentalo de nuevo.'));
  };

  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      if (Platform.OS === 'web') {
        const { error: oErr } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: webUrl('/auth/callback?role=client') },
        });
        if (oErr) throw oErr;
        // El navegador pasa a Google y vuelve por /auth/callback.
      } else {
        const redirectTo = ExpoLinking.createURL('auth/callback');
        const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            skipBrowserRedirect: true,
          },
        });
        if (oauthError) throw oauthError;
        if (!data?.url) throw new Error('No se pudo iniciar OAuth con Google.');

        const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

        if (authResult.type === 'success' && authResult.url) {
          const oauthErr = parseOAuthErrorFromUrl(authResult.url);
          if (oauthErr) throw new Error(oauthErr);
          const code = parseOAuthCodeFromUrl(authResult.url);
          if (code) {
            const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
            if (exchangeError) throw exchangeError;
          } else {
            const { access_token, refresh_token } = parseOAuthTokensFromUrl(authResult.url);
            if (access_token && refresh_token) {
              const { error: sessionErr } = await supabase.auth.setSession({ access_token, refresh_token });
              if (sessionErr) throw sessionErr;
            } else {
              const hasSession = await waitForOAuthSession(12000, 500);
              if (!hasSession) {
                throw new Error('Google devolvió la autorización, pero no se pudo crear la sesión.');
              }
            }
          }
        } else if (authResult.type === 'dismiss') {
          const hasSession = await waitForOAuthSession(12000, 500);
          if (!hasSession) {
            throw new Error('Inicio de sesión con Google incompleto. Probá de nuevo.');
          }
        } else {
          throw new Error('Inicio de sesión con Google cancelado.');
        }

        const authUser = (await refreshAuthUser()) || getAuthUser();
        const isAdminWhitelisted =
          isAdminUserId(authUser?.id) ||
          isAdminEmail(authUser?.email);
        if (isAdminWhitelisted) {
          safeNavigate('/admin/home');
        } else {
          // Google es solo para clientes. Sin perfil es una cuenta nueva: primero se pide la edad.
          if (authUser && !(await hasClientProfile(authUser.id))) {
            safeNavigate(AGE_GATE_ROUTE);
            return;
          }
          setShowLocationModal(true);
        }
      }
    } catch (error: any) {
      console.error('[ClientLogin Google]', error);
      showError(disabledAccountMessage(error) || error.message || 'No se pudo iniciar sesión con Google');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAllowLocation = async () => {
    setIsGettingLocation(true);
    setLocationStatus('Obteniendo ubicación...');

    if (Platform.OS === 'web') {
      if (!navigator.geolocation) {
        setShowLocationModal(false);
        safeNavigate(takeClientDestination() as string);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;
          // Sin la ciudad no se pueden filtrar los trabajadores ni buscar los locales.
          const place = await LocationServiceFlutter.getLocationFromCoordinates(lat, lng);
          locationStore.set({ lat, lng, city: place?.city || undefined, province: place?.province || undefined });
          setLocationStatus('¡Ubicación obtenida!');
          setIsGettingLocation(false);
          setTimeout(() => {
            setShowLocationModal(false);
            safeNavigate(takeClientDestination() as string);
          }, 600);
        },
        () => {
          setIsGettingLocation(false);
          setShowLocationModal(false);
          safeNavigate(takeClientDestination() as string);
        },
        { timeout: 12000 }
      );
      return;
    }

    try {
      const ok = await requestForegroundLocationPermissionAfterInAppDisclosure();
      if (!ok) {
        setShowLocationModal(false);
        safeNavigate(takeClientDestination() as string);
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const [geo] = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
      locationStore.set({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        city: geo?.city || undefined,
        province: geo?.region || undefined,
      });
      setLocationStatus(`${geo?.city || 'Ubicación detectada'}`);
      await new Promise((r) => setTimeout(r, 700));
      setShowLocationModal(false);
      safeNavigate(takeClientDestination() as string);
    } catch {
      setShowLocationModal(false);
      safeNavigate(takeClientDestination() as string);
    } finally {
      setIsGettingLocation(false);
    }
  };

  const handleSkipLocation = () => {
    setShowLocationModal(false);
    safeNavigate(takeClientDestination() as string);
  };

  const navigateToSignUp = () => {
    router.push('/(auth)/signup');
  };

  return (
    <>
      <LocationPermissionSheet
        visible={showLocationModal}
        busy={isGettingLocation}
        status={locationStatus}
        onAllow={() => void handleAllowLocation()}
        onSkip={handleSkipLocation}
      />
      <AuthShell title="Iniciar sesión" subtitle="Entrá para contactar trabajadores de tu zona.">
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
        <GoogleButton onPress={() => void handleGoogleLogin()} disabled={isLoading} />
        <LegalLinks intro="Al continuar con Google confirmás que sos mayor de 18 años y aceptás los términos y la política de privacidad." />
        <View style={styles.links}>
          <LinkText lead="¿No tenés cuenta?" label="Registrate" onPress={navigateToSignUp} />
          <LinkText label="Seguir como invitado" onPress={() => router.replace('/client/home')} />
        </View>
      </AuthShell>
    </>
  );
};

const styles = StyleSheet.create({
  links: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 },
});

export default ClientLoginScreen;
