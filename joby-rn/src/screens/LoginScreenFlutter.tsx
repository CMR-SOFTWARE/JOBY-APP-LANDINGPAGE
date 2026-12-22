import React, { useState } from 'react';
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
  Modal,
  ActivityIndicator,
  Linking,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { LOCATION_DISCLOSURE_SUMMARY } from '../constants/locationDisclosure';
import { openPrivacyPolicy, requestForegroundLocationPermissionAfterInAppDisclosure } from '../utils/requestForegroundLocationPermission';
import { supabase } from '../config/supabase';
import { refreshAuthUser } from '../auth/session';
import AuthServiceFlutter from '../services/authServiceFlutter';
import { parseOAuthCodeFromUrl, parseOAuthErrorFromUrl, parseOAuthTokensFromUrl } from '../utils/oauthRedirect';
import { HelpButton } from '../components/ui/HelpButton';
import { webPath, webUrl } from '../utils/webPath';
WebBrowser.maybeCompleteAuthSession();

// Inline location store - shared via module-level variable
let _savedLocation: { lat: number; lng: number; city?: string } | null = null;
const locationStore = {
  set: (loc: { lat: number; lng: number; city?: string; province?: string }) => { _savedLocation = loc; },
  get: () => _savedLocation,
};
export { locationStore };

const LoginScreenFlutter: React.FC = () => {
  const router = useRouter();
  const { role: chosenRole } = useLocalSearchParams<{ role?: string }>();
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
    console.log('[Nav] Navigating to:', path);
    if (Platform.OS === 'web') {
      try {
        router.replace(path as any);
      } catch {
        console.log('[Nav] router.replace failed, using window.location');
        (window as any).location.href = webPath(path);
      }
      // Fallback if router.replace doesn't trigger within 2 seconds
      setTimeout(() => {
        console.log('[Nav] Fallback redirect to:', path);
        (window as any).location.href = webPath(path);
      }, 2000);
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
      console.log('[Login] Authenticating...');
      let signErr: any = null;
      const enteredPassword = password;
      const trimmedPassword = password.trim();

      ({ error: signErr } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: enteredPassword,
      }));

      if (signErr && trimmedPassword !== enteredPassword && trimmedPassword.length > 0) {
        ({ error: signErr } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: trimmedPassword,
        }));
      }
      if (signErr) throw signErr;
      await refreshAuthUser();
      console.log('[Login] Auth OK, chosen role:', chosenRole);

      // Si el usuario eligió "Cliente" en la pantalla principal, ir directo al flujo cliente
      if (chosenRole === 'client') {
        console.log('[Login] Routing as client (user chose Cliente)');
        setShowLocationModal(true);
      } else {
        // Para workers y admins, verificar en Firestore
        const userType = await AuthServiceFlutter.getUserType();
        console.log('[Login] User type from Firestore:', userType);

        switch (userType) {
          case 'admin':
            safeNavigate('/admin/home');
            break;
          case 'worker':
            safeNavigate('/worker/home');
            break;
          case 'client':
          default:
            setShowLocationModal(true);
            break;
        }
      }
    } catch (error: any) {
      console.error('[Login] Error:', error);
      let msg = 'Ocurrió un error al iniciar sesión';
      if (error.message?.includes('Invalid login')) msg = 'Email o contraseña incorrectos';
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
        setSuccessMsg('Se envió un email para restablecer su contraseña');
        setTimeout(() => setSuccessMsg(''), 5000);
      })
      .catch(() => showError('No se pudo enviar el email de recuperación'));
  };

  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      if (Platform.OS === 'web') {
        const { error: oErr } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: typeof window !== 'undefined' ? webUrl('/auth/callback?role=client') : undefined },
        });
        if (oErr) throw oErr;
        if (chosenRole === 'client') {
          setShowLocationModal(true);
        } else {
          const userType = await AuthServiceFlutter.getUserType();
          switch (userType) {
            case 'admin': safeNavigate('/admin/home'); break;
            case 'worker': safeNavigate('/worker/home'); break;
            default: setShowLocationModal(true); break;
          }
        }
      } else {
        const redirectTo = ExpoLinking.createURL('auth/callback');
        const { data, error: oErr } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            skipBrowserRedirect: true,
          },
        });
        if (oErr) throw oErr;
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
            throw new Error('Inicio de sesión con Google incompleto. Probá de nuevo.');
          }
          await refreshAuthUser();
        } else {
          throw new Error('Inicio de sesión con Google cancelado.');
        }

        if (chosenRole === 'client') {
          setShowLocationModal(true);
        } else {
          const userType = await AuthServiceFlutter.getUserType();
          switch (userType) {
            case 'admin':
              safeNavigate('/admin/home');
              break;
            case 'worker':
              safeNavigate('/worker/home');
              break;
            default:
              setShowLocationModal(true);
              break;
          }
        }
      }
    } catch (error: any) {
      console.error('[Google Login]', error);
      showError(error.message || 'No se pudo iniciar sesión con Google');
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
        safeNavigate('/client/home');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locationStore.set({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocationStatus('¡Ubicación obtenida!');
          setIsGettingLocation(false);
          setTimeout(() => {
            setShowLocationModal(false);
            safeNavigate('/client/home');
          }, 600);
        },
        () => {
          setIsGettingLocation(false);
          setShowLocationModal(false);
          safeNavigate('/client/home');
        },
        { timeout: 12000 }
      );
      return;
    }

    try {
      const ok = await requestForegroundLocationPermissionAfterInAppDisclosure();
      if (!ok) {
        setShowLocationModal(false);
        safeNavigate('/client/home');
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
      setLocationStatus(`📍 ${geo?.city || 'Ubicación detectada'}`);
      await new Promise((r) => setTimeout(r, 700));
      setShowLocationModal(false);
      safeNavigate('/client/home');
    } catch {
      setShowLocationModal(false);
      safeNavigate('/client/home');
    } finally {
      setIsGettingLocation(false);
    }
  };

  const handleSkipLocation = () => {
    setShowLocationModal(false);
    safeNavigate('/client/home');
  };

  const handleBack = () => {
    router.back();
  };

  const navigateToSignUp = () => {
    router.push('/(auth)/signup');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Location Permission Modal */}
      <Modal visible={showLocationModal} transparent animationType="fade">
        <LinearGradient colors={['#FF8C3A', '#FFFFFF', '#E86A10']} style={styles.locationOverlay}>
          <View style={styles.locationContent}>
            <View style={styles.locationIconCircle}>
              <Text style={{ fontSize: 52 }}>📍</Text>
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
                <Text style={{ fontSize: 20 }}>📍</Text>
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
          </View>
          <Text style={styles.locationNote}>Tu ubicación solo se usa para mostrarte trabajadores cercanos.</Text>
        </LinearGradient>
      </Modal>

      <LinearGradient colors={['#FF8C3A', '#FFFFFF', '#E86A10']} style={styles.gradient}>
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity onPress={handleBack} style={styles.backButton}>
                <Text style={styles.backIcon}>⬅</Text>
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Iniciar Sesión</Text>
              <HelpButton tone="brand" />
            </View>

            {/* Form */}
            <View style={styles.formContainer}>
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
                >
                  <Text style={styles.eyeIcon}>{obscureText ? '🙈' : '👁️'}</Text>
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
                style={[styles.actionButton, isLoading && styles.disabledButton]}
                onPress={handleLogin}
                disabled={isLoading}
              >
                <Text style={styles.actionButtonText}>
                  {isLoading ? 'Iniciando...' : 'Iniciar Sesión'}
                </Text>
              </TouchableOpacity>

              {/* Google */}
              <TouchableOpacity style={styles.actionButton} onPress={handleGoogleLogin}>
                <Text style={styles.actionButtonText}>Continuar con Google</Text>
              </TouchableOpacity>

              {/* Forgot password */}
              <TouchableOpacity onPress={handleForgotPassword}>
                <Text style={styles.linkText}>¿Olvidó su contraseña?</Text>
              </TouchableOpacity>

              {/* Sign up */}
              <TouchableOpacity onPress={navigateToSignUp}>
                <Text style={styles.linkText}>¿No tienes cuenta?</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 20,
  },
  backButton: {
    padding: 8,
  },
  backIcon: {
    fontSize: 24,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  formContainer: {
    paddingHorizontal: 32,
    paddingTop: 20,
    alignItems: 'center',
  },
  input: {
    width: '100%',
    height: 55,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 15,
    paddingHorizontal: 20,
    fontSize: 16,
    color: '#1F2937',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  passwordContainer: {
    width: '100%',
    height: 55,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: '#1F2937',
  },
  eyeButton: {
    padding: 5,
  },
  eyeIcon: {
    fontSize: 20,
  },
  actionButton: {
    width: '70%',
    height: 50,
    backgroundColor: '#FF7A22',
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  disabledButton: {
    opacity: 0.6,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  linkText: {
    fontSize: 15,
    color: '#FFFFFF',
    fontWeight: '500',
    marginTop: 16,
    textAlign: 'center',
  },
  errorBanner: {
    width: '100%',
    backgroundColor: 'rgba(220,38,38,0.9)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  successBanner: {
    width: '100%',
    backgroundColor: 'rgba(22,163,74,0.9)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  // Location modal
  locationOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  locationContent: { alignItems: 'center', width: '100%' },
  locationIconCircle: {
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: 'rgba(255,122,34,0.2)',
    justifyContent: 'center', alignItems: 'center', marginBottom: 32,
  },
  locationTitle: { fontSize: 32, fontWeight: '900', color: '#FF7A22', marginBottom: 16, textAlign: 'center' },
  locationDisclosureScroll: { maxHeight: 140, marginBottom: 8, width: '100%', maxWidth: 380 },
  locationSubtitle: {
    fontSize: 15, color: 'rgba(255,122,34,0.9)', textAlign: 'center',
    lineHeight: 22, marginBottom: 8, maxWidth: 380,
  },
  locationPrivacyLink: {
    fontSize: 14, color: '#FF7A22', fontWeight: '600', textDecorationLine: 'underline', textAlign: 'center', marginBottom: 12,
  },
  locationStatus: { fontSize: 15, color: '#FF7A22', fontWeight: '600', marginBottom: 20, textAlign: 'center' },
  locationAllowBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#FF7A22',
    paddingVertical: 18, paddingHorizontal: 32, borderRadius: 24,
    marginBottom: 20, width: '100%', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 6,
  },
  locationAllowText: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  locationSkipText: { fontSize: 15, color: 'rgba(255,122,34,0.75)', fontWeight: '500' },
  locationNote: {
    position: 'absolute', bottom: 40, fontSize: 12,
    color: 'rgba(255,122,34,0.6)', textAlign: 'center', paddingHorizontal: 32,
  },
});

export default LoginScreenFlutter;
