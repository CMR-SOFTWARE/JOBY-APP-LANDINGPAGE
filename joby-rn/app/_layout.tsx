import { useEffect } from 'react';
import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import '../src/utils/webAlert';

import { initAuthListener } from '../src/auth/session';
import { initWorkerAuthListener } from '../src/auth/workerSession';

// Las pantallas están diseñadas en claro: un fondo oscuro parpadea en las transiciones.
const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: '#F8F9FA', primary: '#FF7A22' },
};

export default function RootLayout() {
  useEffect(() => {
    initAuthListener();
    initWorkerAuthListener();
  }, []);

  return (
    <ThemeProvider value={theme}>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="client/home" options={{ animation: 'fade' }} />
        <Stack.Screen name="worker/home" options={{ animation: 'fade' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
