import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PressableScale } from '../components/ui/PressableScale';
import { SkeletonRows } from '../components/ui/Skeleton';
import { Entrance } from '../components/ui/Entrance';
import { Icon } from '../components/ui/Icon';
import { AreaTile } from '../components/ui/AreaTile';
import { AreaModel } from '../models/AreaModel';
import { AreaService } from '../services/areaService';
import { locationStore } from '../stores/locationStore';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { SearchField } from '../components/ui/SearchField';
import { C, GRADIENT, RADIUS, SHADOW } from '../constants/design';

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const ListAreaScreen: React.FC = () => {
  const router = useRouter();
  const [areas, setAreas] = useState<AreaModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { buscar } = useLocalSearchParams<{ buscar?: string }>();

  // El buscador de la landing llega con el rubro ya escrito.
  useEffect(() => {
    if (typeof buscar === 'string') setSearch(buscar);
  }, [buscar]);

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

  const visibleAreas = useMemo(() => {
    const query = plain(search);
    return query ? areas.filter((a) => plain(a.name).includes(query)) : areas;
  }, [areas, search]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.header[0]} />
      <ScreenHeader title="Rubros" fallback="/client/home" />

      <Entrance style={styles.list}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Buscar un rubro..." />
        <FlatList
          data={visibleAreas}
          renderItem={({ item }) => (
            <PressableScale style={styles.card} onPress={() => handleAreaPress(item)}>
              <AreaTile name={item.name} imageUrl={item.imageUrl} size={52} />
              <View style={styles.info}>
                <Text style={styles.name}>{item.name}</Text>
                {item.description ? <Text style={styles.description} numberOfLines={2}>{item.description}</Text> : null}
              </View>
              <Icon name="chevron-right" size={24} color={C.faint} />
            </PressableScale>
          )}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={10}
          windowSize={7}
          ListEmptyComponent={isLoading ? <SkeletonRows count={8} /> : (
            <Text style={styles.empty}>{search ? 'No hay rubros que coincidan con tu búsqueda.' : 'No hay rubros disponibles.'}</Text>
          )}
        />
      </Entrance>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  list: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  listContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 },
  card: {
    minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginBottom: 10,
    borderRadius: RADIUS.card, backgroundColor: C.surface, ...SHADOW.card,
  },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  description: { fontSize: 14, lineHeight: 20, color: C.muted },
  empty: { paddingTop: 48, fontSize: 16, color: C.muted, textAlign: 'center' },
});

export default ListAreaScreen;
