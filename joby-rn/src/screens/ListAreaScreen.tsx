import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { PressableScale } from '../components/ui/PressableScale';
import { SkeletonRows } from '../components/ui/Skeleton';
import { Entrance } from '../components/ui/Entrance';
import { Icon } from '../components/ui/Icon';
import { AreaTile } from '../components/ui/AreaTile';
import { AreaModel } from '../models/AreaModel';
import { AreaService } from '../services/areaService';
import { locationStore } from '../stores/locationStore';
import { COLORS } from '../utils/constants';
import { BackButton } from '../components/ui/BackButton';

const ListAreaScreen: React.FC = () => {
  const router = useRouter();
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = AreaService.getAreas((loadedAreas) => {
      setAreas(loadedAreas);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleAreaPress = (area: AreaModel) => {
    const selectedLocation = locationStore.get();
    router.push({
      pathname: '/client/workers-by-area' as any,
      params: {
        areaId: area.id,
        areaName: area.name,
        city: selectedLocation?.city || '',
        province: selectedLocation?.province || '',
      },
    });
  };


  const renderAreaItem = ({ item }: { item: AreaModel }) => (
    <PressableScale style={styles.areaCard} onPress={() => handleAreaPress(item)}>
      <AreaTile name={item.name} imageUrl={item.imageUrl} size={56} round style={styles.areaImage} />
      <View style={styles.areaInfo}>
        <Text style={styles.areaName}>{item.name}</Text>
        {item.description ? (
          <Text style={styles.areaDescription} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-right" size={24} color="#9CA3AF" style={styles.arrowIcon} />
    </PressableScale>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />

      <View style={styles.header}>
        <BackButton fallback="/client/home" />
        <Text style={styles.headerTitle}>Rubros</Text>
        <View style={styles.placeholder} />
      </View>

      <Entrance style={styles.list}>
        <FlatList
          data={areas}
          renderItem={renderAreaItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          windowSize={7}
          ListEmptyComponent={isLoading ? <SkeletonRows count={8} /> : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No hay rubros disponibles</Text>
            </View>
          )}
        />
      </Entrance>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 20,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  placeholder: { width: 44 },
  list: {
    flex: 1,
  },
  listContent: {
    padding: 16,
  },
  areaCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  areaImage: {
    marginRight: 16,
  },
  areaInfo: {
    flex: 1,
  },
  areaName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  areaDescription: {
    marginTop: 4,
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
  },
  arrowIcon: {
    marginLeft: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
  },
});

export default ListAreaScreen;
