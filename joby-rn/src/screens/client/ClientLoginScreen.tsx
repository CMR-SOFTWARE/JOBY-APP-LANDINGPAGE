import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  StatusBar,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  ActivityIndicator,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import { AntDesign } from '@expo/vector-icons';
import { Icon } from '../../components/ui/Icon';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { LegalLinks } from '../../components/ui/LegalLinks';
import { LOCATION_DISCLOSURE_SUMMARY } from '../../constants/locationDisclosure';
import { openPrivacyPolicy, requestForegroundLocationPermissionAfterInAppDisclosure } from '../../utils/requestForegroundLocationPermission';
import { AGE_GATE_ROUTE, hasClientProfile } from '../../auth/clientProfile';
import { takeClientDestination } from '../../auth/returnTo';
import { supabase } from '../../config/supabase';
import LocationServiceFlutter from '../../services/locationServiceFlutter';
import { getAuthUser, refreshAuthUser } from '../../auth/session';
import { locationStore } from '../../stores/locationStore';
import { isAdminEmail, isAdminUserId } from '../../config/admin';
import { parseOAuthCodeFromUrl, parseOAuthErrorFromUrl, parseOAuthTokensFromUrl } from '../../utils/oauthRedirect';
import { disabledAccountMessage } from '../../utils/authErrors';
import { BackButton } from '../../components/ui/BackButton';
import { HelpButton } from '../../components/ui/HelpButton';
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
  const [obscureText, setObscureText] = useState(true);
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
      showError('Por favor completa todos los campos');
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
      showError('Ingrese su email primero para recuperar la contraseña');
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
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3EFE9" />

      {/* Location Permission Modal */}
      <Modal visible={showLocationModal} transparent animationType="fade">
        <LinearGradient colors={['rgba(17,24,39,0.35)', 'rgba(17,24,39,0.35)']} style={styles.locationOverlay}>
          <View style={styles.locationContent}>
            <View style={styles.locationIconCircle}>
              <Icon name="map-marker-radius-outline" size={52} color="#C2410C" />
            </View>
            <Text style={styles.locationTitle}>¿Dónde estás?</Text>
            <ScrollView style={styles.locationDisclosureScroll} showsVerticalScrollIndicator>
              <Text style={styles.locationSubtitle}>{LOCATION_DISCLOSURE_SUMMARY}</Text>
            </ScrollView>
            <TouchableOpacity onPress={openPrivacyPolicy} style={{ paddingVertical: 8 }}>
              <Text style={styles.locationPrivacyLink}>Política de privacidad</Text>
            </TouchableOpacity>
            {locationStatus ? (
              <Text style={styles.locationStatus}>{locationStatus}</Text>
            ) : null}
            {!isGettingLocation ? (
              <TouchableOpacity style={styles.locationAllowBtn} onPress={handleAllowLocation}>
                <Icon name="crosshairs-gps" size={20} color="#FFFFFF" />
                <Text style={styles.locationAllowText}>Permitir acceso a mi ubicación</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ alignItems: 'center', gap: 14, marginBottom: 20 }}>
                <ActivityIndicator size="large" color="#FF7A22" />
                <Text style={{ color: '#FF7A22', fontSize: 15, fontWeight: '500' }}>{locationStatus}</Text>
              </View>
            )}
            {!isGettingLocation && (
              <TouchableOpacity onPress={handleSkipLocation} style={{ paddingVertical: 12 }}>
                <Text style={styles.locationSkipText}>Omitir por ahora</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.locationNote}>Tu ubicación solo se usa para mostrarte trabajadores cercanos.</Text>
          </View>
        </LinearGradient>
      </Modal>

      <LinearGradient
        colors={['#F3EFE9', '#F3EFE9']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.gradient}
      >
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <View style={styles.topBar}>
              <BackButton tone="light" />
              <HelpButton />
            </View>
            <View style={styles.brandSection}>
              <LinearGradient
                colors={['#F4A261', '#FF7A2F']}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={styles.brandLogoWrap}
              >
                <Image
                  source={require('../../../assets/images/logo-transparent.png')}
                  style={styles.brandLogo}
                  resizeMode="contain"
                />
              </LinearGradient>
            </View>

            <View style={styles.formContainer}>
              <View style={styles.formCard}>
                <Text style={styles.formTitle}>Iniciar sesión</Text>

                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="tu@email.com"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Text style={styles.label}>Contraseña</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor="#9CA3AF"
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

                <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotLinkBtn}>
                  <Text style={styles.forgotLinkText}>¿Olvidaste tu contraseña?</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.primaryButton, isLoading && styles.disabledButton]}
                  onPress={handleLogin}
                  disabled={isLoading}
                >
                  <Text style={styles.primaryButtonText}>{isLoading ? 'Ingresando...' : 'Ingresar'}</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={navigateToSignUp} style={styles.signupRow}>
                  <Text style={styles.signupText}>¿No tenés cuenta? </Text>
                  <Text style={styles.signupLinkText}>Registrate</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.replace('/client/home')} style={styles.signupRow}>
                  <Text style={styles.signupLinkText}>Seguir como invitado</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>O continuar con</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialRow}>
                <TouchableOpacity style={styles.socialButton} onPress={handleGoogleLogin}>
                  <AntDesign name="google" size={18} color="#DB4437" />
                  <Text style={styles.socialButtonText}>Google</Text>
                </TouchableOpacity>
              </View>
              <LegalLinks intro="Al continuar con Google confirmás que sos mayor de 18 años y aceptás los términos y la política de privacidad." />

            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  container: { flex: 1, backgroundColor: '#F3EFE9' },
  gradient: { flex: 1 },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 48, paddingBottom: 28 },
  brandSection: { alignItems: 'center', marginBottom: 18 },
  brandLogoWrap: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FF7A00',
  },
  brandLogo: { width: 210, height: 86 },
  formContainer: { alignItems: 'center', width: '100%' },
  formCard: {
    width: '100%',
    backgroundColor: '#F7F7F8',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    padding: 18,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  formTitle: { fontSize: 35, fontWeight: '700', color: '#111827', marginBottom: 14 },
  label: { fontSize: 14, fontWeight: '500', color: '#111827', marginBottom: 8 },
  input: {
    width: '100%',
    height: 52,
    backgroundColor: '#EBEDF0',
    borderRadius: 8,
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#2A2A2A',
    marginBottom: 14,
  },
  passwordContainer: {
    width: '100%',
    height: 52,
    backgroundColor: '#EBEDF0',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  passwordInput: { flex: 1, fontSize: 16, color: '#2A2A2A' },
  eyeButton: { padding: 6 },
  forgotLinkBtn: { alignSelf: 'flex-start', marginBottom: 14 },
  forgotLinkText: { fontSize: 14, color: '#FF5A00', fontWeight: '500' },
  primaryButton: {
    width: '100%',
    minHeight: 50,
    backgroundColor: '#FF6B00',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  primaryButtonText: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  signupRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  signupText: { fontSize: 14, color: '#374151' },
  signupLinkText: { fontSize: 14, color: '#FF5A00', fontWeight: '500' },
  dividerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#D1D5DB' },
  dividerText: { marginHorizontal: 12, color: '#6B7280', fontSize: 15 },
  socialRow: { width: '100%', flexDirection: 'row', gap: 10, marginBottom: 18 },
  socialButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F7F7F8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  socialButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  disabledButton: { opacity: 0.6 },
  errorBanner: {
    width: '100%', backgroundColor: 'rgba(220,38,38,0.9)', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16,
  },
  successBanner: {
    width: '100%', backgroundColor: 'rgba(22,163,74,0.9)', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16,
  },
  bannerText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  // Location modal
  locationOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  locationContent: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#F7F7F8',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  locationIconCircle: {
    width: 90, height: 90, borderRadius: 45,
    backgroundColor: 'rgba(255,122,34,0.2)',
    justifyContent: 'center', alignItems: 'center', marginBottom: 18,
  },
  locationTitle: { fontSize: 28, fontWeight: '700', color: '#111827', marginBottom: 10, textAlign: 'center' },
  locationDisclosureScroll: { maxHeight: 140, marginBottom: 8, width: '100%', maxWidth: 360 },
  locationSubtitle: {
    fontSize: 15, color: '#374151', textAlign: 'center',
    lineHeight: 22, marginBottom: 8, maxWidth: 360,
  },
  locationPrivacyLink: {
    fontSize: 14, color: '#FF6B00', fontWeight: '600', textDecorationLine: 'underline', textAlign: 'center', marginBottom: 12,
  },
  locationStatus: { fontSize: 15, color: '#FF6B00', fontWeight: '600', marginBottom: 16, textAlign: 'center' },
  locationAllowBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#FF6B00',
    minHeight: 50,
    paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8,
    marginBottom: 20, width: '100%', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 3,
  },
  locationAllowText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  locationSkipText: { fontSize: 15, color: '#6B7280', fontWeight: '500' },
  locationNote: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 2,
    maxWidth: 320,
  },
});

export default ClientLoginScreen;
