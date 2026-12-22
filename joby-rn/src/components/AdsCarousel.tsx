import React, { memo, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Photo } from './ui/Photo';
import { displayImageUrl } from '../utils/displayImageUrl';
import { LinearGradient } from 'expo-linear-gradient';
import type { AdvertisementModel } from '../models/AdvertisementModel';
import { COLORS } from '../utils/constants';
import { PressableScale } from './ui/PressableScale';
import { Icon } from './ui/Icon';
import { useSlider } from '../hooks/useSlider';

const GAP = 16;
const AUTOPLAY_MS = 5000;
const ARROW = 44;

/**
 * Carrusel de anuncios. Vive aparte para que el avance automático
 * no vuelva a dibujar toda la pantalla principal cada 5 segundos.
 */
function AdsCarouselBase({ ads, onPressAd }: { ads: AdvertisementModel[]; onPressAd: (ad: AdvertisementModel) => void }) {
  const { width: windowWidth } = useWindowDimensions();
  // En web el contenido puede ser más angosto que la ventana (márgenes, barra de desplazamiento).
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? windowWidth;
  const adWidth = Math.min(windowWidth - 32, width, 480);
  const sidePadding = (width - adWidth) / 2;
  const height = adWidth / 2; // los anuncios se diseñan en proporción 2:1
  const step = adWidth + GAP;

  const scrollRef = useRef<ScrollView>(null);
  const [active, setActive] = useState(0);
  const [touching, setTouching] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const count = ads.length;
  const slideTo = useSlider(scrollRef, { step, count, onHold: setTouching });
  const showArrows = Platform.OS === 'web' && count > 1 && width >= 640;

  // El temporizador se reinicia con cada cambio, también tras un gesto del usuario.
  useEffect(() => {
    if (count <= 1 || touching) return;
    const id = setTimeout(() => slideTo((active + 1) % count), AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [active, count, slideTo, touching]);

  if (count === 0) return null;

  return (
    <View style={styles.section} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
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
      {showArrows
        ? ([-1, 1] as const).map((dir) => (
            <PressableScale
              key={dir}
              onPress={() => slideTo((active + dir + count) % count)}
              accessibilityLabel={dir < 0 ? 'Anuncio anterior' : 'Anuncio siguiente'}
              style={[
                styles.arrow,
                { top: (height - ARROW) / 2 },
                dir < 0 ? { left: sidePadding - ARROW / 2 } : { right: sidePadding - ARROW / 2 },
              ]}
            >
              <Icon name={dir < 0 ? 'chevron-left' : 'chevron-right'} size={28} color="#C2410C" />
            </PressableScale>
          ))
        : null}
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
  arrow: {
    position: 'absolute',
    width: ARROW,
    height: ARROW,
    borderRadius: ARROW / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', marginTop: 8, gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#C4CAD4' },
  dotActive: { backgroundColor: COLORS.primary, width: 19 },
});
