import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Image,
  Dimensions,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';

const { width, height } = Dimensions.get('window');

const HomeScreenFlutter: React.FC = () => {
  const router = useRouter();

  const handleClientPress = () => {
    router.push('/client/home');
  };

  const handleWorkerPress = () => {
    console.log('Botón trabajador presionado');
    // Versión simple para probar
    try {
      Alert.alert('Trabajador', 'Botón funciona correctamente');
    } catch (error) {
      console.error('Error en Alert:', error);
      // Alternativa si Alert no funciona
      router.push('/worker/signup-complete');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent={true} />
      
      <View style={styles.content}>
        <View style={styles.logoContainer}>
          <Image 
            source={require('../../assets/images/logo-transparent.png')} 
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.iconText}>🔨</Text>
        </View>
        
        <Text style={styles.welcomeText}>¡Bienvenido!</Text>
        
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={styles.userButton}
            onPress={handleClientPress}
          >
            <Text style={styles.buttonText}>Cliente</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.workerButton}
            onPress={handleWorkerPress}
          >
            <Text style={styles.buttonText}>Trabajador</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoImage: {
    width: width * 0.4, 
    height: height * 0.15, 
  },
  iconText: {
    fontSize: 24,
    marginTop: -10,
  },
  welcomeText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 60,
    textAlign: 'center',
  },
  buttonContainer: {
    width: '100%',
    alignItems: 'center',
    gap: 20,
  },
  userButton: {
    backgroundColor: '#FF7A22',
    width: width * 0.75,
    height: 60,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  workerButton: {
    backgroundColor: '#FF7A22',
    width: width * 0.75,
    height: 60,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});

export default HomeScreenFlutter;
