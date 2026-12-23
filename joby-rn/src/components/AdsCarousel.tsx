import React, { memo, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View, type ScrollView } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { Photo } from './ui/Photo';
import { displayImageUrl } from '../utils/displayImageUrl';
import { LinearGradient } from 'expo-linear-gradient';
import type { AdvertisementModel } from '../models/AdvertisementModel';
import { C, FONT, RADIUS, SHADOW } from '../constants/design';
import { PressableScale } from './ui/PressableScale';
import { Icon } from './ui/Icon';
import { useSlider } from '../hooks/useSlider';

const GAP = 16;
const AUTOPLAY_MS = 5000;
const ARROW = 44;
const DOT = 8;
const DOT_STEP = 18;
const DOT_ACTIVE = 20;

/** Tarjeta que se achica apenas al alejarse del centro. Sigue al dedo en el hilo de UI. */
function Slide({ index, step, offset, flat, children }: { index: number; step: number; offset: SharedValue<number>; flat: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    if (flat) return { transform: [{ scale: 1 }] };
    const distance = Math.abs(offset.get() / step - index);
    return { transform: [{ scale: interpolate(distance, [0, 1], [1, 0.94], Extrapolation.CLAMP) }] };
  }, [flat, index, step]);
  return <Animated.View style={style}>{children}</Animated.View>;
}

function Arrow({ dir, onPress }: { dir: -1 | 1; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityLabel={dir < 0 ? 'Anuncio anterior' : 'Anuncio siguiente'} style={styles.arrow}>
      <Icon name={dir < 0 ? 'chevron-left' : 'chevron-right'} size={26} color={C.action} />
    </PressableScale>
  );
}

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
  const wide = width >= 640;
  // En pantallas anchas arranca a la izquierda y repite los primeros al final, para no dejar un hueco.
  const sidePadding = wide ? 16 : (width - adWidth) / 2;
  const height = adWidth / 2; // los anuncios se diseñan en proporción 2:1
  const step = adWidth + GAP;

  const scrollRef = useRef<ScrollView>(null);
  const [active, setActive] = useState(0);
  const [touching, setTouching] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const count = ads.length;
  const slideTo = useSlider(scrollRef, { step, count, onHold: setTouching });
  const slides = wide && count > 1 ? [...ads, ...Array.from({ length: Math.ceil((width - adWidth) / step) }, (_, i) => ads[i % count])] : ads;
  const showArrows = Platform.OS === 'web' && count > 1 && wide;
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => offset.set(e.contentOffset.x));

  // Solo avisa a React cuando cambia el anuncio, no en cada cuadro.
  useAnimatedReaction(
    () => Math.max(0, Math.min(Math.round(offset.get() / step), count - 1)),
    (index, previous) => {
      if (index !== previous) runOnJS(setActive)(index);
    },
    [count, step]
  );
  const pill = useAnimatedStyle(
    () => ({ transform: [{ translateX: Math.max(0, Math.min(offset.get() / step, count - 1)) * DOT_STEP }] }),
    [count, step]
  );

  // El temporizador se reinicia con cada cambio, también tras un gesto del usuario.
  useEffect(() => {
    if (count <= 1 || touching) return;
    const id = setTimeout(() => slideTo((active + 1) % count), AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [active, count, slideTo, touching]);

  if (count === 0) return null;

  return (
    <View style={styles.section} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <Animated.ScrollView
        ref={scrollRef as never}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        onScroll={onScroll}
        contentContainerStyle={{ paddingHorizontal: sidePadding, gap: GAP, paddingBottom: 20, paddingTop: 2 }}
      >
        {slides.map((ad, i) => {
          const key = `${ad.id}-${ad.imageUrl}`;
          const photo = displayImageUrl(ad.imageUrl, 1200);
          return (
            <Slide key={`${ad.id}-${i}`} index={i} step={step} offset={offset} flat={wide || reduceMotion}>
              <PressableScale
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
            </Slide>
          );
        })}
      </Animated.ScrollView>
      {count > 1 ? (
        <View style={styles.controls}>
          {showArrows ? <Arrow dir={-1} onPress={() => slideTo((active - 1 + count) % count)} /> : null}
          <View style={styles.dots}>
            {ads.map((ad) => (
              <View key={ad.id} style={styles.dot} />
            ))}
            <Animated.View style={[styles.dotActive, pill]} />
          </View>
          {showArrows ? <Arrow dir={1} onPress={() => slideTo((active + 1) % count)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export const AdsCarousel = memo(AdsCarouselBase);
export default AdsCarousel;

const styles = StyleSheet.create({
  section: { marginBottom: 20 },
  banner: { borderRadius: 24, overflow: 'hidden', backgroundColor: C.tintStrong, ...SHADOW.card },
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  placeholderText: { fontSize: 18, fontFamily: FONT.bold, color: '#8F300B', textAlign: 'center' },
  arrow: { width: ARROW, height: ARROW, borderRadius: RADIUS.control, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, ...SHADOW.card },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  dots: { flexDirection: 'row', gap: DOT_STEP - DOT, paddingHorizontal: (DOT_ACTIVE - DOT) / 2 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: '#D8D0CB' },
  dotActive: { position: 'absolute', left: 0, width: DOT_ACTIVE, height: DOT, borderRadius: DOT / 2, backgroundColor: C.action },
});
