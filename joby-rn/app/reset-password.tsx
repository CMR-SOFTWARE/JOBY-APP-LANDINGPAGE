import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { supabase, workerSupabase } from '../src/config/supabase';
import { BackButton } from '../src/components/ui/BackButton';

type Role = 'worker' | 'client';

type ParsedAuth = {
  access_token?: string;
  refresh_token?: string;
  code?: string;
  type?: string;
  role?: Role;
};

async function tryExchangeCode(code: string, preferredRole: Role): Promise<boolean> {
  const primaryClient = preferredRole === 'worker' ? workerSupabase : supabase;
  const secondaryClient = preferredRole === 'worker' ? supabase : workerSupabase;

  const primary = await primaryClient.auth.exchangeCodeForSession(code);
  if (!primary.error) return true;

  const secondary = await secondaryClient.auth.exchangeCodeForSession(code);
  return !secondary.error;
}

async function trySetSession(
  accessToken: string,
  refreshToken: string,
  preferredRole: Role
): Promise<boolean> {
  const primaryClient = preferredRole === 'worker' ? workerSupabase : supabase;
  const secondaryClient = preferredRole === 'worker' ? supabase : workerSupabase;

  const primary = await primaryClient.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (!primary.error) return true;

  const secondary = await secondaryClient.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  return !secondary.error;
}

function parseUrlAuth(url: string | null): ParsedAuth {
  if (!url) return {};
  const [base, hashPart] = url.split('#');
  const queryParams = ExpoLinking.parse(base).queryParams ?? {};
  const hashParams = new URLSearchParams(hashPart ?? '');
  const roleRaw = (queryParams.role as string | undefined) ?? hashParams.get('role') ?? undefined;
  return {
    access_token:
      (queryParams.access_token as string | undefined) ?? hashParams.get('access_token') ?? undefined,
    refresh_token:
      (queryParams.refresh_token as string | undefined) ?? hashParams.get('refresh_token') ?? undefined,
    code:
      (queryParams.code as string | undefined) ?? hashParams.get('code') ?? undefined,
    type:
      (queryParams.type as string | undefined) ?? hashParams.get('type') ?? undefined,
    role: roleRaw === 'worker' ? 'worker' : 'client',
  };
}

async function applyTokensFromUrl(url: string | null): Promise<boolean> {
  const parsed = parseUrlAuth(url);
  const preferredRole: Role = parsed.role === 'worker' ? 'worker' : 'client';

  // Nuevo flujo PKCE (Supabase v2): viene un `code` en la URL
  if (parsed.code) {
    const ok = await tryExchangeCode(parsed.code, preferredRole);
    if (!ok) {
      Alert.alert('Recuperar contraseña', 'El enlace expiró o no es válido. Solicitá uno nuevo.');
      return false;
    }
    return true;
  }

  // Flujo legacy: access_token + refresh_token en el fragmento
  if (parsed.access_token && parsed.refresh_token) {
    const ok = await trySetSession(parsed.access_token, parsed.refresh_token, preferredRole);
    if (!ok) {
      Alert.alert('Recuperar contraseña', 'El enlace expiró o no es válido. Solicitá uno nuevo.');
      return false;
    }
    return true;
  }

  // Fallback importante para web: detectSessionInUrl puede consumir el token
  // antes de que esta pantalla lea la URL. Si ya hay sesión válida, permitimos
  // continuar con el cambio de contraseña.
  const authClient = preferredRole === 'worker' ? workerSupabase : supabase;
  const { data, error } = await authClient.auth.getSession();
  if (!error && data.session?.user) {
    return true;
  }

  // Fallback adicional para Android: según cómo abra el deep link,
  // la sesión puede quedar en el otro cliente o sin role explícito.
  const [{ data: clientSession }, { data: workerSession }] = await Promise.all([
    supabase.auth.getSession(),
    workerSupabase.auth.getSession(),
  ]);
  if (clientSession.session?.user || workerSession.session?.user) {
    return true;
  }

  return false;
}

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [sessionOk, setSessionOk] = useState(false);
  const [role, setRole] = useState<Role>(params.role === 'worker' ? 'worker' : 'client');
  const sessionSet = useRef(false);

  useEffect(() => {
    const init = async () => {
      const url = await ExpoLinking.getInitialURL();
      if (url && !sessionSet.current) {
        sessionSet.current = true;
        const parsed = parseUrlAuth(url);
        if (parsed.role) setRole(parsed.role);
        const ok = await applyTokensFromUrl(url);
        setSessionOk(ok);
      } else if (!url) {
        // Si Android abre la ruta pero no expone la URL completa, igual
        // intentamos detectar una sesión ya creada por el flujo de recovery.
        const [{ data: clientSession }, { data: workerSession }] = await Promise.all([
          supabase.auth.getSession(),
          workerSupabase.auth.getSession(),
        ]);
        setSessionOk(Boolean(clientSession.session?.user || workerSession.session?.user));
      }
      setReady(true);
    };
    void init();

    const sub = ExpoLinking.addEventListener('url', async ({ url }) => {
      if (sessionSet.current) return;
      sessionSet.current = true;
      const parsed = parseUrlAuth(url);
      if (parsed.role) setRole(parsed.role);
      const ok = await applyTokensFromUrl(url);
      setSessionOk(ok);
      setReady(true);
    });

    return () => sub.remove();
  }, []);

  const onSave = async () => {
    if (password.length < 6) {
      Alert.alert('Contraseña', 'Debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Contraseña', 'Las contraseñas no coinciden.');
      return;
    }
    setLoading(true);
    // Si role no viene en URL o llega inconsistente, intentamos con el cliente
    // esperado y hacemos fallback al otro que tenga sesión activa.
    const primaryClient = role === 'worker' ? workerSupabase : supabase;
    const secondaryClient = role === 'worker' ? supabase : workerSupabase;

    let { error } = await primaryClient.auth.updateUser({ password });
    if (error) {
      const { data: secondarySession } = await secondaryClient.auth.getSession();
      if (secondarySession.session?.user) {
        const fallback = await secondaryClient.auth.updateUser({ password });
        error = fallback.error;
      }
    }
    setLoading(false);
    if (error) {
      Alert.alert('Error', error.message || 'No se pudo actualizar la contraseña.');
      return;
    }
    Alert.alert('Listo', 'Tu contraseña fue actualizada.', [
      { text: 'OK', onPress: () => router.replace('/' as any) },
    ]);
  };

  if (!ready) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#C2410C" />
        <Text style={styles.subtitle}>Verificando enlace...</Text>
      </View>
    );
  }

  if (!sessionOk) {
    return (
      <View style={styles.container}>
        <BackButton
          tone="light"
          onPress={() => router.replace(role === 'worker' ? '/(auth)/worker-login' : '/(auth)/client-login')}
          style={styles.back}
        />
        <Text style={styles.title}>Enlace inválido</Text>
        <Text style={styles.subtitle}>
          El enlace expiró o ya fue usado. Solicitá uno nuevo desde la pantalla de login.
        </Text>
        <TouchableOpacity style={styles.button} onPress={() => router.replace(role === 'worker' ? '/(auth)/worker-login' as any : '/(auth)/login')}>
          <Text style={styles.buttonText}>Ir al login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BackButton
        tone="light"
        onPress={() => router.replace(role === 'worker' ? '/(auth)/worker-login' : '/(auth)/client-login')}
        style={styles.back}
      />
      <Text style={styles.title}>Nueva contraseña</Text>
      <TextInput
        style={styles.input}
        secureTextEntry={!showPassword}
        placeholder="Nueva contraseña"
        placeholderTextColor="#9CA3AF"
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
      />
      <TouchableOpacity style={styles.passwordToggle} onPress={() => setShowPassword((v) => !v)}>
        <Text style={styles.passwordToggleText}>{showPassword ? 'Ocultar' : 'Ver'} contraseña</Text>
      </TouchableOpacity>
      <TextInput
        style={styles.input}
        secureTextEntry={!showConfirmPassword}
        placeholder="Repetir contraseña"
        placeholderTextColor="#9CA3AF"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        autoCapitalize="none"
      />
      <TouchableOpacity
        style={styles.passwordToggle}
        onPress={() => setShowConfirmPassword((v) => !v)}
      >
        <Text style={styles.passwordToggleText}>
          {showConfirmPassword ? 'Ocultar' : 'Ver'} repetir contraseña
        </Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.button} onPress={() => void onSave()} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Guardando...' : 'Guardar contraseña'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { position: 'absolute', top: 52, left: 16 },
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    padding: 20,
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
    color: '#111827',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 22,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAE5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 4,
    color: '#111827',
    fontSize: 16,
  },
  passwordToggle: {
    marginTop: -4,
    marginBottom: 8,
    alignSelf: 'flex-end',
  },
  passwordToggleText: {
    color: '#C2410C',
    fontSize: 13,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#C2410C',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },
});
