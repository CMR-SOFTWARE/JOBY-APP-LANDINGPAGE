import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BackButton } from '../components/ui/BackButton';

const { width } = Dimensions.get('window');

const WorkerDashboardScreen: React.FC = () => {
  const router = useRouter();

  const handleMenuPress = () => {
    console.log('Menú presionado');
  };

  const handleEditProfile = () => {
    router.push('/worker/edit-profile');
  };

  const handleMyCategories = () => {
    router.push('/worker/categories');
  };

  const handleAvailability = () => {
    router.push('/worker/availability');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent={true} />
      
      <View style={styles.header}>
        <BackButton tone="light" fallback="/worker/home" />
        <Text style={styles.headerTitle}>Plataforma Trabajadores</Text>
        <TouchableOpacity onPress={handleMenuPress} style={styles.menuButton}>
          <Text style={styles.menuButtonText}>☰</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Tarjeta de perfil */}
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>👤</Text>
            </View>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.workerName}>Trabajador, Prueba JOBY</Text>
            <View style={styles.statusContainer}>
              <Text style={styles.statusDot}>🟢</Text>
              <Text style={styles.statusText}>Disponible</Text>
            </View>
            <View style={styles.ratingContainer}>
              <Text style={styles.starIcon}>⭐</Text>
              <Text style={styles.ratingText}>0.0</Text>
            </View>
          </View>
        </View>

        {/* Tarjeta de puntos y racha */}
        <View style={styles.pointsCard}>
          <View style={styles.pointsSection}>
            <Text style={styles.pointsLabel}>Tus Puntos</Text>
            <Text style={styles.pointsValue}>40</Text>
          </View>
          <View style={styles.streakSection}>
            <Text style={styles.streakLabel}>Racha</Text>
            <View style={styles.streakValueContainer}>
              <Text style={styles.fireIcon}>🔥</Text>
              <Text style={styles.streakValue}>3 días</Text>
            </View>
          </View>
        </View>

        {/* Botones de navegación rápida */}
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionButton} onPress={handleEditProfile}>
            <View style={styles.actionIcon}>
              <Text style={styles.actionIconText}>✏️</Text>
            </View>
            <Text style={styles.actionText}>Editar Perfil</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.actionButton} onPress={handleMyCategories}>
            <View style={styles.actionIcon}>
              <Text style={styles.actionIconText}>📂</Text>
            </View>
            <Text style={styles.actionText}>Mis Rubros</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.actionButton} onPress={handleAvailability}>
            <View style={styles.actionIcon}>
              <Text style={styles.actionIconText}>🔄</Text>
            </View>
            <Text style={styles.actionText}>Disponibilidad</Text>
          </TouchableOpacity>
        </View>

        {/* Sección de información */}
        <View style={styles.infoSection}>
          <Text style={styles.infoTitle}>Información</Text>
          <View style={styles.infoItem}>
            <Text style={styles.infoIcon}>📋</Text>
            <Text style={styles.infoText}>Categoría: Particular</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoIcon}>📞</Text>
            <Text style={styles.infoText}>Teléfono: 20123456789</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoIcon}>🆔</Text>
            <Text style={styles.infoText}>Documento: 1122334455</Text>
          </View>
        </View>
      </ScrollView>

      {/* Banner inferior */}
      <View style={styles.bottomBanner}>
        <Text style={styles.bannerText}>Ahora estás disponible</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 20,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FF7A22',
  },
  menuButton: {
    padding: 10,
  },
  menuButtonText: {
    fontSize: 24,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  avatarContainer: {
    marginRight: 15,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 24,
    color: '#FF7A22',
  },
  profileInfo: {
    flex: 1,
  },
  workerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 5,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  statusDot: {
    fontSize: 16,
    color: '#10B981',
    marginRight: 5,
  },
  statusText: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '500',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  starIcon: {
    fontSize: 16,
    marginRight: 5,
  },
  ratingText: {
    fontSize: 14,
    color: '#1F2937',
  },
  pointsCard: {
    backgroundColor: '#8B5CF6',
    borderRadius: 24,
    padding: 20,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  pointsSection: {
    alignItems: 'center',
  },
  pointsLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    marginBottom: 5,
  },
  pointsValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  streakSection: {
    alignItems: 'center',
  },
  streakLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    marginBottom: 5,
  },
  streakValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fireIcon: {
    fontSize: 16,
    marginRight: 5,
  },
  streakValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  actionButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    alignItems: 'center',
    width: width * 0.28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionIconText: {
    fontSize: 20,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#1F2937',
    textAlign: 'center',
  },
  infoSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    marginBottom: 80,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 15,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  infoIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  infoText: {
    fontSize: 14,
    color: '#4B5563',
  },
  bottomBanner: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#10B981',
    paddingVertical: 14,
    alignItems: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  bannerText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});

export default WorkerDashboardScreen;
