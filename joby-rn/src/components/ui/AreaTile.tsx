import React, { useState } from 'react';
import { StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { Photo } from './Photo';
import { Icon } from './Icon';
import { areaIconName } from '../../utils/areaIcon';
import { displayImageUrl } from '../../utils/displayImageUrl';

type Props = { name: string; imageUrl?: string | null; size?: number; round?: boolean; style?: StyleProp<ImageStyle> };

/** Imagen del rubro o, si no tiene o no carga, su icono. */
export function AreaTile({ name, imageUrl, size = 52, round = false, style }: Props) {
  const [failed, setFailed] = useState(false);
  const source = displayImageUrl(imageUrl);
  const box = { width: size, height: size, borderRadius: round ? size / 2 : 14 };

  if (source && !failed) {
    return (
      <Photo
        source={source}
        style={[box, style]}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View style={[styles.tile, box, style as object]}>
      <Icon name={areaIconName(name)} size={Math.round(size * 0.54)} color="#C2410C" />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { backgroundColor: '#FFF0E4', alignItems: 'center', justifyContent: 'center' },
});

export default AreaTile;
