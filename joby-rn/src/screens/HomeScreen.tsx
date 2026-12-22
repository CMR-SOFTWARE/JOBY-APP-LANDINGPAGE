import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator
} from 'react-native';
import { useRouter } from 'expo-router';
import { getAuthUser } from '../auth/session';
import authService from '../services/authService';

interface User {
  uid: string;
  email: string;
  role: 'user' | 'worker' | 'admin';
  displayName?: string;
}

const HomeScreen = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const cu = getAuthUser();
      if (cu) {
        const userData = await authService.getUserData(cu.id);
        setUser(userData);
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo cargar la información del usuario');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Estás seguro de que quieres cerrar sesión?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cerrar sesión',
          style: 'destructive',
          onPress: async () => {
            try {
              await authService.signOut();
              router.replace('/(auth)/login');
            } catch (error) {
              Alert.alert('Error', 'No se pudo cerrar sesión');
            }
          }
        }
      ]
    );
  };

  const navigateToNearbyWorkers = () => {
    router.push('/(user)/nearby-workers' as any);
  };

  const navigateToProfile = () => {
    router.push('/user/profile' as any);
  };

  const navigateToAreas = () => {
    router.push('/user/areas' as any);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FFFFFF" />
        <Text style={styles.loadingText}>Cargando...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.welcomeText}>
          Bienvenido{user?.displayName ? `, ${user.displayName}` : ''}
        </Text>
        <Text style={styles.emailText}>{user?.email}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.cardContainer}>
          <TouchableOpacity 
            style={[styles.card, styles.primaryCard]}
            onPress={navigateToNearbyWorkers}
          >
            <Text style={styles.cardIcon}>🔍</Text>
            <Text style={styles.cardTitle}>Buscar Trabajadores</Text>
            <Text style={styles.cardDescription}>
              Encuentra trabajadores cercanos para tus necesidades
            </Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.card, styles.secondaryCard]}
            onPress={navigateToAreas}
          >
            <Text style={styles.cardIcon}>📋</Text>
            <Text style={styles.cardTitle}>Ver Áreas</Text>
            <Text style={styles.cardDescription}>
              Explora las diferentes áreas de servicio disponibles
            </Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.card, styles.tertiaryCard]}
            onPress={navigateToProfile}
          >
            <Text style={styles.cardIcon}>👤</Text>
            <Text style={styles.cardTitle}>Mi Perfil</Text>
            <Text style={styles.cardDescription}>
              Gestiona tu información personal y preferencias
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.quickActions}>
          <Text style={styles.sectionTitle}>Acciones Rápidas</Text>
          
          <TouchableOpacity style={styles.quickAction} onPress={navigateToNearbyWorkers}>
            <Text style={styles.quickActionIcon}>⚡</Text>
            <View style={styles.quickActionContent}>
              <Text style={styles.quickActionTitle}>Búsqueda Rápida</Text>
              <Text style={styles.quickActionDescription}>Busca trabajadores ahora</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quickAction} onPress={navigateToProfile}>
            <Text style={styles.quickActionIcon}>⚙️</Text>
            <View style={styles.quickActionContent}>
              <Text style={styles.quickActionTitle}>Configuración</Text>
              <Text style={styles.quickActionDescription}>Ajusta tus preferencias</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutButtonText}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666666',
  },
  header: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    paddingTop: 60,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FF7A22',
    marginBottom: 4,
  },
  emailText: {
    fontSize: 14,
    color: '#FF7A22',
    opacity: 0.8,
  },
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  cardContainer: {
    gap: 16,
    marginBottom: 32,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
  },
  primaryCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#FF7A22',
  },
  secondaryCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
  },
  tertiaryCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  cardIcon: {
    fontSize: 32,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 8,
  },
  cardDescription: {
    fontSize: 14,
    color: '#666666',
    lineHeight: 20,
  },
  quickActions: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 16,
  },
  quickAction: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2.22,
  },
  quickActionIcon: {
    fontSize: 24,
    marginRight: 16,
  },
  quickActionContent: {
    flex: 1,
  },
  quickActionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 4,
  },
  quickActionDescription: {
    fontSize: 14,
    color: '#666666',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  logoutButton: {
    backgroundColor: '#FF7A22',
    borderRadius: 24,
    padding: 16,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default HomeScreen;
