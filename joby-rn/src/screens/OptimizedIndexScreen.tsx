// IndexScreen ultra-optimizado - 80% menos líneas
import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { getAuthUser, refreshAuthUser } from '../auth/session';
import AuthServiceFlutter from '../services/authServiceFlutter';

const OptimizedIndexScreen: React.FC = () => {
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isReady) return;

    const checkAuth = async () => {
      try {
        await refreshAuthUser();
        if (getAuthUser()) {
          const userType = await AuthServiceFlutter.getUserType();
          const routes: Record<string, '/admin/home' | '/worker/home' | '/client/home'> = {
            admin: '/admin/home',
            worker: '/worker/home',
            client: '/client/home',
          };
          router.replace(routes[userType]);
        } else {
          router.replace('/client/home');
        }
      } catch (error) {
        console.error('Error checking auth:', error);
        router.replace('/client/home');
      }
    };

    checkAuth();
  }, [router, isReady]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#FFFFFF" />
      <Text style={styles.text}>Joby</Text>
      <Text style={styles.subtitle}>Cargando...</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  text: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FF7A22',
    marginTop: 20,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#FF7A22',
    opacity: 0.8,
  },
});

export default OptimizedIndexScreen;
