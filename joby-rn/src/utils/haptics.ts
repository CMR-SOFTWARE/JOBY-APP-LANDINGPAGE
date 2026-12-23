import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const run = (action: () => Promise<void>) => {
  if (Platform.OS !== 'web') void action().catch(() => {});
};

/** Vibraciones cortas que acompañan un cambio visible. Nunca son el único aviso. */
export const haptics = {
  selection: () => run(() => Haptics.selectionAsync()),
  light: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
