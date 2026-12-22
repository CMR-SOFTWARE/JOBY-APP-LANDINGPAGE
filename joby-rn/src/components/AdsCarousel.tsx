import React, { memo, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Photo } from './ui/Photo';
import { displayImageUrl } from '../utils/displayImageUrl';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from 'react-native-reanimated';
import type { AdvertisementModel } from '../models/AdvertisementModel';
import { COLORS } from '../utils/constants';
import { PressableScale } from './ui/PressableScale';

const GAP = 16;
const AUTOPLAY_MS = 5000;

/**
 * Carrusel de anuncios. Vive aparte para que el avance automático
 * no vuelva a dibujar toda la pantalla principal cada 5 segundos.
 */
function AdsCarouselBase({ ads, onPressAd }: { ads: AdvertisementModel[]; onPressAd: (ad: AdvertisementModel) => void }) {
  const { width } = useWindowDimensions();
  const adWidth = Math.min(width - 32, 480);
  const sidePadding = Math.max((width - adWidth) / 2, 16);
  const height = adWidth / 2; // los anuncios se diseñan en proporción 2:1
  const step = adWidth + GAP;

  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const [active, setActive] = useState(0);
  const [touching, setTouching] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const count = ads.length;

  // El temporizador se reinicia con cada cambio, también tras un gesto del usuario.
  useEffect(() => {
    if (count <= 1 || reduceMotion || touching) return;
    const id = setTimeout(() => {
      scrollRef.current?.scrollTo({ x: ((active + 1) % count) * step, animated: true });
    }, AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [active, count, reduceMotion, step, touching]);

  if (count === 0) return null;

  return (
    <View style={styles.section}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        onScroll={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / step);
          setActive(Math.max(0, Math.min(index, count - 1)));
        }}
        contentContainerStyle={{ paddingHorizontal: sidePadding, gap: GAP, paddingBottom: 8 }}
      >
        {ads.map((ad) => {
          const key = `${ad.id}-${ad.imageUrl}`;
          const photo = displayImageUrl(ad.imageUrl, 1200);
          return (
            <PressableScale
              key={ad.id}
              onPress={() => onPressAd(ad)}
              accessibilityLabel={`Anuncio: ${ad.name}`}
              style={[styles.banner, { width: adWidth, height }]}
            >
              {photo && !failed[key] ? (
                <Photo
                  source={photo}
                  style={styles.image}
                  onError={() => setFailed((prev) => ({ ...prev, [key]: true }))}
                />
              ) : (
                <LinearGradient colors={['#FFE6D2', '#FFC196']} style={styles.placeholder}>
                  <Text style={styles.placeholderText}>{ad.name || '¿Necesitás ayuda en casa?'}</Text>
                </LinearGradient>
              )}
            </PressableScale>
          );
        })}
      </ScrollView>
      {count > 1 ? (
        <View style={styles.dots}>
          {ads.map((ad, index) => (
            <View key={ad.id} style={[styles.dot, index === active && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const AdsCarousel = memo(AdsCarouselBase);
export default AdsCarousel;

const styles = StyleSheet.create({
  section: { marginBottom: 14 },
  banner: { borderRadius: 16, overflow: 'hidden', backgroundColor: COLORS.primary },
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  placeholderText: { fontSize: 17, fontWeight: '700', color: '#A24800', textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', marginTop: 8, gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#C4CAD4' },
  dotActive: { backgroundColor: COLORS.primary, width: 19 },
});
