import React from 'react';
import { useRouter } from 'expo-router';
import { ActionButton } from './ui/ActionButton';
import { Sheet } from './ui/Sheet';
import { forgetReturn, returnToWorker } from '../auth/returnTo';

type Props = { visible: boolean; onClose: () => void; text: string; workerId?: string };

/** Lo que ve un invitado cuando quiere contactar. Después de ingresar vuelve al perfil que estaba mirando. */
export function RegisterPrompt({ visible, onClose, text, workerId }: Props) {
  const router = useRouter();
  const go = (path: '/(auth)/signup' | '/(auth)/client-login') => {
    if (workerId) returnToWorker(workerId);
    else forgetReturn();
    onClose();
    router.push(path);
  };

  return (
    <Sheet visible={visible} onClose={onClose} icon="account-lock-outline" title="Registrate para contactar" text={text}>
      <ActionButton label="Crear cuenta gratis" onPress={() => go('/(auth)/signup')} />
      <ActionButton label="Ya tengo cuenta" variant="secondary" onPress={() => go('/(auth)/client-login')} />
      <ActionButton label="Seguir mirando" variant="plain" onPress={onClose} />
    </Sheet>
  );
}
