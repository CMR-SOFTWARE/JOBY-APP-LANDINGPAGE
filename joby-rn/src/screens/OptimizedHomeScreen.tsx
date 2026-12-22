// HomeScreen ultra-optimizado - 1/3 de las líneas
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import JobyScreen from '../components/optimized/JobyScreen';

const OptimizedHomeScreen: React.FC = () => {
  const router = useRouter();

  const handleUserPress = () => router.push('/(auth)/login');
  const handleWorkerPress = () => {
    // Alert simplificado inline
    const options = ['Registrarse como Trabajador', 'Iniciar Sesión como Trabajador'];
    // Implementar selección de opción
    router.push('/(auth)/login');
  };

  return (
    <JobyScreen>
      <View style={styles.content}>
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>JOBY</Text>
        </View>
        
        <Text style={styles.welcomeText}>¡Bienvenido!</Text>
        
        <TouchableOpacity style={styles.button} onPress={handleUserPress}>
          <Text style={styles.buttonText}>Cliente</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.button} onPress={handleWorkerPress}>
          <Text style={styles.buttonText}>Trabajador</Text>
        </TouchableOpacity>
      </View>
    </JobyScreen>
  );
};

const styles = StyleSheet.create({
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  logoContainer: {
    width: 180,
    height: 90,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,122,34, 0.1)',
    borderRadius: 12,
    marginBottom: 40,
  },
  logo: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FF7A22',
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FF7A22',
    textAlign: 'center',
    marginBottom: 40,
  },
  button: {
    width: 200,
    height: 80,
    backgroundColor: '#FF7A22',
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});

export default OptimizedHomeScreen;
