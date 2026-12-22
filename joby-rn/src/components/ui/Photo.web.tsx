import React, { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { PhotoProps } from './Photo';

/**
 * Google (Drive y Fotos) rechaza la imagen si el navegador informa desde qué sitio se pide.
 * `no-referrer` se aplica solo acá: las claves de Maps pueden necesitar ese dato.
 */
export function Photo({ source, style, onError }: PhotoProps) {
  const [loaded, setLoaded] = useState(false);
  return (
    <View style={[style as StyleProp<ViewStyle>, { overflow: 'hidden' }]}>
      <img
        // Si ya estaba en caché, `load` puede haber ocurrido antes de montar.
        ref={(el) => {
          if (el?.complete && el.naturalWidth > 0) setLoaded(true);
        }}
        src={source}
        alt=""
        referrerPolicy="no-referrer"
        decoding="async"
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={onError}
        style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: loaded ? 1 : 0, transition: 'opacity 150ms ease-out' }}
      />
    </View>
  );
}

export default Photo;
