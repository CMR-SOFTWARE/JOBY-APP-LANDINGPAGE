import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import type { User } from '@supabase/supabase-js';
import { initialWebUrl, supabase, workerSupabase } from '../src/config/supabase';
import { AuthShell } from '../src/components/AuthShell';
import { ActionButton } from '../src/components/ui/ActionButton';
import { Field } from '../src/components/ui/Field';
import { Notice } from '../src/components/ui/Notice';
import { C } from '../src/constants/design';

type Role = 'worker' | 'client';

const authOf = (role: Role) => (role === 'worker' ? workerSupabase : supabase).auth;

function readLink(url: string): { role?: Role; access?: string; refresh?: string; code?: string } {
  const [base, hash = ''] = url.split('#');
  const query = new URLSearchParams(base.split('?')[1] ?? '');
  const fragment = new URLSearchParams(hash);
  const get = (key: string) => query.get(key) ?? fragment.get(key) ?? undefined;
  const role = get('role');
  return {
    role: role === 'worker' || role === 'client' ? role : undefined,
    access: get('access_token'),
    refresh: get('refresh_token'),
    code: get('code'),
  };
}

/** Usuario al que pertenece el token del enlace. */
function tokenOwner(token: string): string | null {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub ?? null;
  } catch {
    return null;
  }
}

/**
 * Devuelve la cuenta dueña del enlace, o null si venció o ya se usó.
 * Nunca alcanza con que haya una sesión abierta: podría ser de otra cuenta y le cambiaríamos la clave.
 */
async function openLink(url: string, role: Role): Promise<User | null> {
  const auth = authOf(role);
  const { access, refresh, code } = readLink(url);
  if (code) {
    const { data, error } = await auth.exchangeCodeForSession(code);
    return error ? null : data.user;
  }
  const owner = access ? tokenOwner(access) : null;
  if (!access || !refresh || !owner) return null;
  // En la web, Supabase ya pudo haber leído el token de la dirección.
  const { data: current } = await auth.getSession();
  if (current.session?.user.id === owner) return current.session.user;
  const { data, error } = await auth.setSession({ access_token: access, refresh_token: refresh });
  return !error && data.user?.id === owner ? data.user : null;
}

function saveErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === 'same_password') return 'Esa ya es tu contraseña actual. Podés ingresar con ella o elegir otra.';
  if (error.code === 'weak_password') return 'Esa contraseña es muy fácil de adivinar. Elegí otra.';
  return 'No pudimos guardar la contraseña. Pedí un enlace nuevo e intentá otra vez.';
}

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const nativeUrl = ExpoLinking.useLinkingURL();
  const url = Platform.OS === 'web' ? initialWebUrl : nativeUrl;
  const role: Role = (url ? readLink(url).role : undefined) ?? (params.role === 'worker' ? 'worker' : 'client');
  const [status, setStatus] = useState<'checking' | 'invalid' | 'ready' | 'done'>('checking');
  const [account, setAccount] = useState<User | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (url ? openLink(url, role) : Promise.resolve(null))
      .catch(() => null)
      .then((user) => {
        if (!active) return;
        setAccount(user);
        setStatus(user ? 'ready' : 'invalid');
      });
    return () => {
      active = false;
    };
  }, [url, role]);

  const goToLogin = () => router.replace(role === 'worker' ? '/(auth)/worker-login' : '/(auth)/client-login');

  const save = async () => {
    if (password.length < 6) return setError('Usá al menos 6 caracteres.');
    if (password !== repeat) return setError('Las contraseñas no coinciden.');
    setSaving(true);
    setError('');
    try {
      const auth = authOf(role);
      // La sesión pudo cambiar en otra pestaña: solo se guarda si sigue siendo la cuenta del enlace.
      const { data } = await auth.getSession();
      if (!account || data.session?.user.id !== account.id) {
        setStatus('invalid');
        return;
      }
      const { error: saveError } = await auth.updateUser({ password });
      if (saveError) return setError(saveErrorMessage(saveError));
      await auth.signOut({ scope: 'local' }).catch(() => {});
      setStatus('done');
    } catch {
      setError('No pudimos guardar la contraseña. Revisá tu conexión e intentá otra vez.');
    } finally {
      setSaving(false);
    }
  };

  if (status === 'checking') {
    return (
      <AuthShell title="Nueva contraseña" subtitle="Verificando el enlace...">
        <ActivityIndicator size="large" color={C.action} />
      </AuthShell>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthShell
        title="El enlace ya no sirve"
        subtitle="Venció o ya se usó. Volvé al ingreso, escribí tu email y tocá “¿Olvidaste tu contraseña?” para recibir uno nuevo."
      >
        <ActionButton label="Volver al ingreso" onPress={goToLogin} />
      </AuthShell>
    );
  }

  if (status === 'done') {
    return (
      <AuthShell title="Contraseña guardada" subtitle={account?.email ? `Ya podés ingresar con ${account.email}.` : undefined}>
        <ActionButton label="Ir a ingresar" onPress={goToLogin} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Nueva contraseña"
      subtitle={`Cuenta de ${role === 'worker' ? 'trabajador' : 'cliente'}${account?.email ? `: ${account.email}` : ''}`}
    >
      <Field label="Nueva contraseña" icon="lock-outline" password value={password} onChangeText={setPassword} hint="Al menos 6 caracteres." autoCapitalize="none" autoCorrect={false} autoComplete="new-password" />
      <Field label="Repetir contraseña" icon="lock-outline" password value={repeat} onChangeText={setRepeat} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" onSubmitEditing={() => void save()} />
      <Notice text={error} tone="error" />
      <ActionButton label={saving ? 'Guardando...' : 'Guardar contraseña'} loading={saving} onPress={() => void save()} />
    </AuthShell>
  );
}
