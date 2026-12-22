import React from 'react';
import { Image } from 'expo-image';
import { type ImageStyle, type StyleProp } from 'react-native';

export type PhotoProps = { source: string; style?: StyleProp<ImageStyle>; onError?: () => void };

/** Foto cargada por usuarios (trabajadores, rubros, anuncios). En web se usa `Photo.web.tsx`. */
export function Photo({ source, style, onError }: PhotoProps) {
  return <Image source={source} style={style} contentFit="cover" cachePolicy="memory-disk" transition={150} onError={onError} />;
}

export default Photo;
