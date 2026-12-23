import { useEffect } from 'react';
import { ActivityIndicator, Platform, View, Text, StyleSheet } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '../../src/config/supabase';
import { refreshAuthUser } from '../../src/auth/session';
import { AGE_GATE_ROUTE, hasClientProfile } from '../../src/auth/clientProfile';
import { takeClientDestination } from '../../src/auth/returnTo';
import { isAdminEmail, isAdminUserId } from '../../src/config/admin';
import { parseOAuthCodeFromUrl } from '../../src/utils/oauthRedirect';

/**
 * Ruta de callback para OAuth con Google en Android.
 * Cuando WebBrowser.openAuthSessionAsync no intercepta el deep link,
 * Expo Router lo resuelve acá y maneja el code exchange.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string | string[] }>();

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    void handleCallback();
  }, []);

  const handleCallback = async () => {
    try {
      // 1. Intentar obtener el code desde los params del router (caso más común)
      const raw = params.code;
      let code = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw[0] : undefined;

      // 2. Si no está en params, intentar desde la URL inicial del deep link
      if (!code) {
        const initial = await Linking.getInitialURL();
        if (initial) code = parseOAuthCodeFromUrl(initial) ?? undefined;
      }

      // 3. En web el cliente de Supabase procesa la URL solo al iniciar; getSession espera a que termine.
      const existing = Platform.OS === 'web' ? (await supabase.auth.getSession()).data.session : null;

      // 4. Sin code ni sesión → volver al login
      if (!code && !existing) {
        console.warn('[AuthCallback] No se encontró code en la URL de callback');
        router.replace('/(auth)/login');
        return;
      }

      const { error } =
        code && !existing ? await supabase.auth.exchangeCodeForSession(code) : { error: null };
      if (error) {
        console.error('[AuthCallback] exchangeCodeForSession error:', error.message);
        router.replace('/(auth)/login');
        return;
      }

      const authUser = (await refreshAuthUser()) || null;
      const isAdmin =
        isAdminUserId(authUser?.id) ||
        isAdminEmail(authUser?.email ?? '');

      if (isAdmin) {
        router.replace('/admin/home');
      } else {
        // Google es solo para clientes. Sin perfil es una cuenta nueva: primero se pide la edad.
        const isNew = authUser && !(await hasClientProfile(authUser.id));
        router.replace(isNew ? AGE_GATE_ROUTE : takeClientDestination());
      }
    } catch (e) {
      console.error('[AuthCallback] Error inesperado:', e);
      router.replace('/(auth)/login');
    }
  };

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#C2410C" />
      <Text style={styles.text}>Iniciando sesión...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3EFE9',
    gap: 16,
  },
  text: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '500',
  },
});
