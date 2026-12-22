import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { PRIVACY_POLICY_URL, TERMS_URL } from '../../constants/legal';

const LINKS = [
  ['Términos y condiciones', TERMS_URL],
  ['Política de privacidad', PRIVACY_POLICY_URL],
] as const;

/** Enlaces a las dos páginas legales, con una frase opcional arriba. */
export function LegalLinks({ intro }: { intro?: string }) {
  return (
    <View style={s.box}>
      {intro ? <Text style={s.intro}>{intro}</Text> : null}
      <View style={s.row}>
        {LINKS.map(([label, url]) => (
          <Text key={url} style={s.link} accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => {})}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { alignSelf: 'stretch', marginTop: 8 },
  intro: { fontSize: 13, lineHeight: 19, color: '#4B5563', textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20 },
  link: { fontSize: 14, fontWeight: '600', color: '#9A3412', textDecorationLine: 'underline', paddingVertical: 12 },
});
