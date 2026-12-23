import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { C, SHADOW } from '../../constants/design';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

type Props = { value: string; onChangeText: (value: string) => void; placeholder: string };

/** Buscador de los listados, con botón para borrar. */
export function SearchField({ value, onChangeText, placeholder }: Props) {
  return (
    <View style={s.box}>
      <Icon name="magnify" size={22} color={C.action} />
      <TextInput
        style={s.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.faint}
        accessibilityLabel={placeholder.replace('...', '')}
      />
      {value ? (
        <PressableScale style={s.clear} onPress={() => onChangeText('')} accessibilityLabel="Borrar la búsqueda">
          <Icon name="close" size={20} color={C.muted} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    margin: 16, marginBottom: 12, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingLeft: 16, paddingRight: 4, borderRadius: 18, backgroundColor: C.surface, ...SHADOW.card,
  },
  input: { flex: 1, minWidth: 0, minHeight: 52, fontSize: 16, color: C.ink, outlineWidth: 0 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

export default SearchField;
