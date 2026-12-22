import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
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
import { Icon } from '../components/ui/Icon';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { takeClientDestination } from '../auth/returnTo';
import { LegalLinks } from '../components/ui/LegalLinks';
import { TERMS_VERSION } from '../constants/legal';
import { LOCATION_DISCLOSURE_SUMMARY } from '../constants/locationDisclosure';
import { openPrivacyPolicy, requestForegroundLocationPermissionAfterInAppDisclosure } from '../utils/requestForegroundLocationPermission';
import { supabase } from '../config/supabase';
import LocationServiceFlutter from '../services/locationServiceFlutter';
import { refreshAuthUser } from '../auth/session';
import { AGE_GATE_ROUTE, hasClientProfile } from '../auth/clientProfile';
import { birthDateError, formatBirthDate } from '../utils/age';
import { locationStore } from './client/ClientLoginScreen';
import { parseOAuthCodeFromUrl, parseOAuthErrorFromUrl, parseOAuthTokensFromUrl } from '../utils/oauthRedirect';
import { BackButton } from '../components/ui/BackButton';
import { HelpButton } from '../components/ui/HelpButton';
import { webPath, webUrl } from '../utils/webPath';
WebBrowser.maybeCompleteAuthSession();

const SignUpScreen = () => {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [obscureText, setObscureText] = useState(true);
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
    setErrorMsg(msg);
    setSuccessMsg('');
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const handleRegister = async () => {
    if (!email || !password) {
      showError('Por favor completa todos los campos');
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
          showError('Este email ya está registrado con otra contraseña. Usá "Inicia sesión".');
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
            showError('Ya tenés una cuenta de cliente. Usá "Inicia sesión".');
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
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3EFE9" />

      {/* Location Modal */}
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
            {locationStatus ? <Text style={styles.locationStatus}>{locationStatus}</Text> : null}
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
              <TouchableOpacity onPress={() => { setShowLocationModal(false); goToHome(); }} style={{ paddingVertical: 12 }}>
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
                  source={require('../../assets/images/logo-transparent.png')}
                  style={styles.brandLogo}
                  resizeMode="contain"
                />
              </LinearGradient>
            </View>

            <View style={styles.formContainer}>
              <View style={styles.formCard}>
                <Text style={styles.formTitle}>Crear una cuenta</Text>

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

                <Text style={styles.label}>Fecha de nacimiento</Text>
                <TextInput
                  style={styles.input}
                  value={birthDate}
                  onChangeText={(value) => setBirthDate(formatBirthDate(value))}
                  placeholder="DD/MM/AAAA"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="number-pad"
                  maxLength={10}
                  accessibilityLabel="Fecha de nacimiento, día, mes y año"
                />
                <Text style={styles.ageHint}>Tenés que ser mayor de 18 años. No guardamos la fecha.</Text>

                {errorMsg ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}
                {successMsg ? (
                  <View style={styles.successBanner}>
                    <Text style={styles.successText}>{successMsg}</Text>
                  </View>
                ) : null}

                <View style={styles.termsContainer}>
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    aria-checked={acceptedTerms}
                    style={styles.checkboxRow}
                    onPress={() => setAcceptedTerms((prev) => !prev)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>
                      {acceptedTerms ? <Icon name="check" size={16} color="#FFFFFF" /> : null}
                    </View>
                    <Text style={styles.termsText}>Acepto los términos y condiciones y la política de privacidad</Text>
                  </TouchableOpacity>
                  <LegalLinks />
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, isLoading && styles.disabledButton]}
                  onPress={handleRegister}
                  disabled={isLoading}
                >
                  <Text style={styles.primaryButtonText}>
                    {isLoading ? 'Registrando...' : 'Registrarse'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={navigateToLogin} style={styles.signupRow}>
                  <Text style={styles.signupText}>¿Ya tienes una cuenta? </Text>
                  <Text style={styles.signupLinkText}>Inicia sesión</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>O continuar con</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialRow}>
                <TouchableOpacity style={styles.socialButton} onPress={handleGoogleSignup}>
                  <AntDesign name="google" size={18} color="#DB4437" />
                  <Text style={styles.socialButtonText}>Google</Text>
                </TouchableOpacity>
              </View>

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
  ageHint: { fontSize: 13, color: '#6B7280', marginTop: -6, marginBottom: 14 },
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
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: '#2A2A2A',
  },
  eyeButton: {
    padding: 5,
  },
  primaryButton: {
    width: '100%',
    minHeight: 50,
    backgroundColor: '#FF6B00',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  disabledButton: {
    opacity: 0.6,
  },
  primaryButtonText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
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
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  errorBanner: {
    width: '100%',
    backgroundColor: 'rgba(220,38,38,0.9)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  successBanner: {
    width: '100%',
    backgroundColor: 'rgba(22,163,74,0.9)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  successText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  termsContainer: {
    width: '100%',
    marginBottom: 14,
    gap: 8,
  },
  checkboxRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#9CA3AF',
    backgroundColor: '#FFFFFF',
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#FF6B00',
    borderColor: '#FF6B00',
  },
  checkboxMark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
  },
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

export default SignUpScreen;
