import React, { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { Icon } from '../components/ui/Icon';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { takeClientDestination } from '../auth/returnTo';
import { LegalLinks } from '../components/ui/LegalLinks';
import { AuthShell } from '../components/AuthShell';
import { ActionButton } from '../components/ui/ActionButton';
import { Field } from '../components/ui/Field';
import { LinkText } from '../components/ui/LinkText';
import { Notice } from '../components/ui/Notice';
import { C } from '../constants/design';
import { haptics } from '../utils/haptics';
import { GoogleButton } from '../components/GoogleButton';
import { LocationPermissionSheet } from '../components/LocationPermissionSheet';
import { PressableScale } from '../components/ui/PressableScale';
import { TERMS_VERSION } from '../constants/legal';
import { requestForegroundLocationPermissionAfterInAppDisclosure } from '../utils/requestForegroundLocationPermission';
import { supabase } from '../config/supabase';
import LocationServiceFlutter from '../services/locationServiceFlutter';
import { refreshAuthUser } from '../auth/session';
import { AGE_GATE_ROUTE, hasClientProfile } from '../auth/clientProfile';
import { birthDateError, formatBirthDate } from '../utils/age';
import { locationStore } from './client/ClientLoginScreen';
import { parseOAuthCodeFromUrl, parseOAuthErrorFromUrl, parseOAuthTokensFromUrl } from '../utils/oauthRedirect';
import { webPath, webUrl } from '../utils/webPath';
WebBrowser.maybeCompleteAuthSession();

const SignUpScreen = () => {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const goToHome = () => {
    const destination = takeClientDestination();
    try {
      router.replace(destination);
    } catch {
      if (Platform.OS === 'web') {
        (window as any).location.href = webPath(destination as string);
      }
    }
  };

  const showError = (msg: string) => {
    haptics.error();
    setErrorMsg(msg);
    setSuccessMsg('');
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const handleRegister = async () => {
    if (!email || !password) {
      showError('Completá todos los campos');
      return;
    }
    if (password.length < 6) {
      showError('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    const ageProblem = birthDateError(birthDate);
    if (ageProblem) {
      showError(ageProblem);
      return;
    }
    if (!acceptedTerms) {
      showError('Aceptá los términos y la política de privacidad para registrarte');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const { data: signData, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        // Se guarda cuándo confirmó ser mayor, no la fecha de nacimiento.
        options: { data: { adult_confirmed_at: new Date().toISOString(), terms_version: TERMS_VERSION } },
      });

      // Si el email ya existe en auth (ej: es un trabajador que también quiere ser cliente)
      // intentamos loguear con esas credenciales y crear solo el perfil de cliente.
      if (error?.message?.includes('already registered')) {
        const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (loginErr) {
          showError('Este email ya está registrado con otra contraseña. Usá "Iniciá sesión".');
          return;
        }
        if (loginData.user?.id) {
          // Verificar si ya tiene perfil de cliente
          const { data: existing } = await supabase
            .from('client_profiles')
            .select('id')
            .eq('id', loginData.user.id)
            .maybeSingle();
          if (existing) {
            showError('Ya tenés una cuenta de cliente. Usá "Iniciá sesión".');
            await supabase.auth.signOut();
            return;
          }
          // Crear perfil de cliente para usuario existente
          await supabase.from('client_profiles').insert({
            id: loginData.user.id,
            email: email.trim().toLowerCase(),
            role: 'user',
            created_at: new Date().toISOString(),
          });
          setShowLocationModal(true);
        }
        return;
      }

      if (error) throw error;

      if (signData.user?.id) {
        await supabase.from('client_profiles').upsert({
          id: signData.user.id,
          email: email.trim().toLowerCase(),
          role: 'user',
          created_at: new Date().toISOString(),
        });
      }

      // Si no hay sesión, Supabase requiere confirmación de email.
      if (!signData.session) {
        setSuccessMsg('Cuenta creada. Revisá tu email y confirmá la cuenta antes de iniciar sesión.');
        Alert.alert(
          'Confirmá tu email',
          'Te enviamos un correo de confirmación. Después de confirmar, iniciá sesión desde el panel de cliente.'
        );
        return;
      }

      setShowLocationModal(true);
    } catch (error: any) {
      console.error('[SignUp] Error:', error);
      let msg = 'Ocurrió un error al registrarse';
      if (error.message?.includes('Invalid email')) msg = 'El email no es válido';
      else if (error.message?.includes('Password')) msg = 'La contraseña es muy débil';
      else msg = error.message || msg;
      showError(msg);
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
        goToHome();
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
            goToHome();
          }, 600);
        },
        () => {
          setIsGettingLocation(false);
          setShowLocationModal(false);
          goToHome();
        },
        { timeout: 12000 }
      );
      return;
    }

    try {
      const ok = await requestForegroundLocationPermissionAfterInAppDisclosure();
      if (!ok) { setShowLocationModal(false); goToHome(); return; }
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
      goToHome();
    } catch {
      setShowLocationModal(false);
      goToHome();
    } finally {
      setIsGettingLocation(false);
    }
  };

  const handleGoogleSignup = async () => {
    try {
      if (!acceptedTerms) {
        showError('Aceptá los términos y la política de privacidad para registrarte');
        return;
      }
      setIsLoading(true);
      if (Platform.OS === 'web') {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: webUrl('/auth/callback?role=client') },
        });
        if (error) throw error;
      } else {
        const redirectTo = ExpoLinking.createURL('auth/callback');
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            skipBrowserRedirect: true,
          },
        });
        if (error) throw error;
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
              await new Promise((r) => setTimeout(r, 800));
              const { data: sess } = await supabase.auth.getSession();
              if (!sess.session) {
                throw new Error('Google devolvió la autorización, pero no se pudo crear la sesión.');
              }
              await refreshAuthUser();
            }
          }
        } else if (authResult.type === 'dismiss') {
          await new Promise((r) => setTimeout(r, 800));
          const { data: sess } = await supabase.auth.getSession();
          if (!sess.session) {
            throw new Error('Registro con Google incompleto. Probá de nuevo.');
          }
          await refreshAuthUser();
        } else {
          throw new Error('Registro con Google cancelado.');
        }
        // Sin perfil es una cuenta nueva: primero se pide la edad.
        const { data: currentSess } = await supabase.auth.getSession();
        const user = currentSess.session?.user;
        if (user && !(await hasClientProfile(user.id))) {
          router.replace(AGE_GATE_ROUTE);
          return;
        }
        setShowLocationModal(true);
      }
    } catch (error: any) {
      console.error('[Google SignIn]', error);
      showError(error.message || 'No se pudo iniciar sesión con Google');
    } finally {
      setIsLoading(false);
    }
  };

  const navigateToLogin = () => {
    router.replace('/(auth)/login');
  };

  return (
    <>
      <LocationPermissionSheet
        visible={showLocationModal}
        busy={isGettingLocation}
        status={locationStatus}
        onAllow={() => void handleAllowLocation()}
        onSkip={() => {
          setShowLocationModal(false);
          goToHome();
        }}
      />
      <AuthShell title="Crear una cuenta" subtitle="Es gratis y te lleva menos de un minuto.">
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
        <Field
          label="Contraseña"
          icon="lock-outline"
          password
          value={password}
          onChangeText={setPassword}
          placeholder="Al menos 6 caracteres"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
        />
        <Field
          label="Fecha de nacimiento"
          icon="calendar-blank-outline"
          hint="Tenés que ser mayor de 18 años. No guardamos la fecha."
          value={birthDate}
          onChangeText={(value) => setBirthDate(formatBirthDate(value))}
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          maxLength={10}
          accessibilityLabel="Fecha de nacimiento, día, mes y año"
        />
        <View>
          <PressableScale
            accessibilityRole="checkbox"
            aria-checked={acceptedTerms}
            style={styles.checkboxRow}
            onPress={() => {
              haptics.selection();
              setAcceptedTerms((prev) => !prev);
            }}
          >
            <View style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>
              {acceptedTerms ? <Icon name="check" size={18} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.termsText}>Acepto los términos y condiciones y la política de privacidad</Text>
          </PressableScale>
          <LegalLinks />
        </View>
        <Notice text={errorMsg} tone="error" />
        <Notice text={successMsg} tone="success" />
        <ActionButton label={isLoading ? 'Creando tu cuenta...' : 'Crear cuenta'} loading={isLoading} onPress={() => void handleRegister()} />
        <GoogleButton onPress={() => void handleGoogleSignup()} disabled={isLoading} />
        <View style={styles.links}>
          <LinkText lead="¿Ya tenés una cuenta?" label="Iniciá sesión" onPress={navigateToLogin} />
        </View>
      </AuthShell>
    </>
  );
};

const styles = StyleSheet.create({
  checkboxRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: {
    width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: C.faint, backgroundColor: C.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: C.action, borderColor: C.action },
  termsText: { flex: 1, fontSize: 14, lineHeight: 20, color: C.text },
  links: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 },
});

export default SignUpScreen;
