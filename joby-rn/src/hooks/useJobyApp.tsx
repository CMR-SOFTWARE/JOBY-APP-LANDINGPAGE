// Hook optimizado que centraliza toda la lógica de la app
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { getAuthUser } from '../auth/session';
import AuthServiceFlutter from '../services/authServiceFlutter';

type UserRole = 'admin' | 'worker' | 'client';
type AppState = 'loading' | 'auth' | 'unauth';

export const useJobyApp = () => {
  const router = useRouter();
  const [state, setState] = useState<AppState>('loading');
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [isReady, setIsReady] = useState(false);

  // Navegación optimizada por rol
  const navigateByRole = useCallback((role: UserRole) => {
    const routes = {
      admin: () => router.replace('/admin/home'),
      worker: () => router.replace('/worker/home'),
      client: () => router.replace('/client/home')
    };
    routes[role]();
  }, [router]);

  // Verificación de auth optimizada
  const checkAuth = useCallback(async () => {
    if (!getAuthUser()) {
      setState('unauth');
      return;
    }

    try {
      const role = await AuthServiceFlutter.getUserType();
      setUserRole(role);
      setState('auth');
      navigateByRole(role);
    } catch {
      setState('unauth');
    }
  }, [navigateByRole]);

  // Inicialización optimizada
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isReady) return;
    checkAuth();
  }, [isReady, checkAuth]);

  // Logout optimizado
  const logout = useCallback(async () => {
    await AuthServiceFlutter.signOut();
    setState('unauth');
    router.replace('/client/home');
  }, [router]);

  return {
    state,
    userRole,
    isReady,
    logout,
    checkAuth,
    navigateByRole
  };
};
