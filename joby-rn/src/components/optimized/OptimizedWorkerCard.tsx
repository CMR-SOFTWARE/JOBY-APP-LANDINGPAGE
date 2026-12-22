// WorkerCard ultra-optimizado - 70% menos líneas
import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';

interface Worker {
  uid: string;
  name: string;
  areas: string[];
  rating: number;
  hourlyRate?: number;
  experience?: number;
  distance?: number;
  photoURL?: string;
  availability?: 'available' | 'busy' | 'offline';
}

interface OptimizedWorkerCardProps {
  worker: Worker;
  onPress?: () => void;
}

const OptimizedWorkerCard: React.FC<OptimizedWorkerCardProps> = ({ worker, onPress }) => {
  const statusColors = {
    available: '#10B981',
    busy: '#F59E0B', 
    offline: '#6B7280'
  };

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          {worker.photoURL ? (
            <Image source={{ uri: worker.photoURL }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarText}>{worker.name.charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.info}>
          <Text style={styles.name}>{worker.name}</Text>
          <Text style={styles.areas}>{worker.areas.join(', ')}</Text>
          <View style={styles.rating}>
            <Text style={styles.ratingText}>⭐ {worker.rating}</Text>
            {worker.distance && (
              <Text style={styles.distanceText}>• {Math.round(worker.distance / 1000)}km</Text>
            )}
          </View>
        </View>
        {worker.availability && (
          <View style={[styles.status, { backgroundColor: statusColors[worker.availability] }]}>
            <Text style={styles.statusText}>
              {worker.availability === 'available' ? 'Disponible' : 
               worker.availability === 'busy' ? 'Ocupado' : 'Offline'}
            </Text>
          </View>
        )}
      </View>
      
      {(worker.hourlyRate || worker.experience) && (
        <View style={styles.footer}>
          {worker.hourlyRate && (
            <Text style={styles.rate}>${worker.hourlyRate}/hr</Text>
          )}
          {worker.experience && (
            <Text style={styles.experience}>{worker.experience} años</Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FF7A22',
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  areas: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 4,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1F2937',
  },
  distanceText: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 4,
  },
  status: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  rate: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },
  experience: {
    fontSize: 14,
    color: '#6B7280',
  },
});

export default OptimizedWorkerCard;
