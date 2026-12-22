import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * react-native-web define Alert.alert como una función vacía: los errores no se veían
 * y las acciones de los botones nunca se ejecutaban.
 */
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const cancel = buttons?.find((b) => b.style === 'cancel');
    const action = buttons?.find((b) => b.style !== 'cancel');
    if (buttons && buttons.length > 1) {
      (window.confirm(text) ? action : cancel)?.onPress?.();
      return;
    }
    window.alert(text);
    (action ?? cancel)?.onPress?.();
  };
}
