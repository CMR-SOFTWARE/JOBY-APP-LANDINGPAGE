import { useEffect } from 'react';
import { Platform } from 'react-native';
import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import '../src/utils/webAlert';

import { initAuthListener } from '../src/auth/session';
import { initWorkerAuthListener } from '../src/auth/workerSession';
import { C, FONT } from '../src/constants/design';

// Las pantallas están diseñadas en claro: un fondo oscuro parpadea en las transiciones.
const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: C.background, primary: C.action },
};

const TITLES: Record<string, string> = {
  '/client-login': 'Iniciar sesión',
  '/login': 'Iniciar sesión',
  '/signup': 'Crear una cuenta',
  '/worker-login': 'Ingreso de trabajadores',
  '/worker-signup': 'Registro de trabajadores',
  '/client/home': 'Buscar trabajadores',
  '/list-area': 'Rubros',
  '/client/workers-by-area': 'Trabajadores',
  '/client/worker-profile': 'Perfil',
  '/seguridad': 'Ayuda, seguridad y cuenta',
  '/worker/home': 'Mi panel',
  '/worker/categories': 'Mis rubros',
  '/worker/edit-profile': 'Editar perfil',
  '/admin/home': 'Administración',
  '/reset-password': 'Nueva contraseña',
};

function PageTitle() {
  const title = TITLES[usePathname()];
  return (
    <Head>
      <title>{title ? `${title} | Joby` : 'Joby'}</title>
    </Head>
  );
}

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({
    [FONT.bold]: require('../assets/fonts/Montserrat-Bold.ttf'),
    [FONT.extraBold]: require('../assets/fonts/Montserrat-ExtraBold.ttf'),
  });

  useEffect(() => {
    initAuthListener();
    initWorkerAuthListener();
  }, []);

  // En el celular la letra ya viene en la app y carga al instante; en web se muestra la página sin esperar.
  if (Platform.OS !== 'web' && !fontsReady && !fontError) return null;

  return (
    <ThemeProvider value={theme}>
      {Platform.OS === 'web' ? <PageTitle /> : null}
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="client/home" options={{ animation: 'fade' }} />
        <Stack.Screen name="worker/home" options={{ animation: 'fade' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
