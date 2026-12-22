import { Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  endConnection,
  fetchProducts,
  finishTransaction,
  getActiveSubscriptions,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
} from 'react-native-iap';
import { supabase } from '../config/supabase';
import type { PremiumPlanId } from '../components/SeccionPremium';

const SKU_BY_PLAN: Record<PremiumPlanId, string> = {
  mensual: process.env.EXPO_PUBLIC_PREMIUM_SKU_MENSUAL || 'joby_premium_mensual',
  semestral: process.env.EXPO_PUBLIC_PREMIUM_SKU_SEMESTRAL || 'joby_premium_semestral',
  anual: process.env.EXPO_PUBLIC_PREMIUM_SKU_ANUAL || 'joby_premium_anual',
};

const PREMIUM_SKUS = [...new Set(Object.values(SKU_BY_PLAN))];

function planIdFromProductId(productId: string): PremiumPlanId | null {
  const entry = (Object.entries(SKU_BY_PLAN) as [PremiumPlanId, string][]).find(([, sku]) => sku === productId);
  return entry ? entry[0] : null;
}

type ActivatePayload = {
  plan: PremiumPlanId;
  workerId: string;
  platform: 'google_play';
  productId: string;
  purchaseToken: string;
  packageName: string;
  transactionId?: string | null;
};

export async function activatePremiumWithGooglePlay(plan: PremiumPlanId, workerId: string): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('Google Play Billing solo está disponible en Android.');
  }

  const packageName = Constants.expoConfig?.android?.package || 'com.joby.loby';
  const sku = SKU_BY_PLAN[plan];
  if (!sku) {
    throw new Error(`No hay SKU configurado para el plan ${plan}.`);
  }

  await initConnection();
  const products = await fetchProducts({ skus: [sku], type: 'subs' });
  const exists = (products ?? []).some((p) => p.id === sku);
  if (!exists) {
    await endConnection().catch(() => {});
    throw new Error(
      'La suscripción no está disponible aún en Google Play. Probá más tarde o contactá a soporte.'
    );
  }

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('La compra tardó demasiado. Intentá nuevamente.'));
    }, 120000);

    const updateSub = purchaseUpdatedListener(async (purchase: Purchase) => {
      try {
        if (purchase.productId !== sku) return;
        const purchaseToken = purchase.purchaseToken ?? '';
        if (!purchaseToken) {
          throw new Error('No se recibió purchaseToken de Google Play.');
        }

        const payload: ActivatePayload = {
          plan,
          workerId,
          platform: 'google_play',
          productId: purchase.productId,
          purchaseToken,
          packageName,
          transactionId: purchase.transactionId ?? null,
        };

        const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
          'activar-pro',
          { body: payload }
        );
        if (error) throw new Error(error.message || 'No se pudo validar la compra.');
        if (data?.error) throw new Error(data.error);

        await finishTransaction({ purchase, isConsumable: false });
        cleanup();
        resolve();
      } catch (e) {
        cleanup();
        reject(e);
      }
    });

    const errorSub = purchaseErrorListener((err) => {
      cleanup();
      reject(new Error(err.message || 'La compra fue cancelada o falló.'));
    });

    const cleanup = () => {
      clearTimeout(timeout);
      updateSub.remove();
      errorSub.remove();
      void endConnection().catch(() => {});
    };

    void requestPurchase({
      type: 'subs',
      request: {
        google: {
          skus: [sku],
        },
      },
    }).catch((e) => {
      cleanup();
      reject(e);
    });
  });
}

/**
 * Tras una renovación, Google cobra solo; la DB no se entera hasta revalidar.
 * Llama a activar-pro con la suscripción activa en el dispositivo para actualizar pro_vence_el.
 * @returns true si se invocó activar-pro y respondió ok (conviene refrescar perfil).
 */
export async function syncPremiumExpiryWithGooglePlay(workerId: string): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  try {
    await initConnection();
    const active = await getActiveSubscriptions(PREMIUM_SKUS);
    const match = active.find(
      (s) =>
        s.isActive &&
        PREMIUM_SKUS.includes(s.productId) &&
        Boolean(s.purchaseToken ?? s.purchaseTokenAndroid)
    );
    if (!match) {
      await endConnection().catch(() => {});
      return false;
    }

    const plan = planIdFromProductId(match.productId);
    const purchaseToken = match.purchaseToken ?? match.purchaseTokenAndroid ?? '';
    if (!plan || !purchaseToken) {
      await endConnection().catch(() => {});
      return false;
    }

    const packageName = Constants.expoConfig?.android?.package || 'com.joby.loby';
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>('activar-pro', {
      body: {
        plan,
        workerId,
        platform: 'google_play',
        productId: match.productId,
        purchaseToken,
        packageName,
        transactionId: match.transactionId ?? null,
      },
    });

    await endConnection().catch(() => {});

    if (error) {
      console.warn('[Joby] syncPremiumExpiryWithGooglePlay invoke error:', error.message);
      return false;
    }
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      console.warn('[Joby] syncPremiumExpiryWithGooglePlay:', data.error);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('[Joby] syncPremiumExpiryWithGooglePlay', e);
    await endConnection().catch(() => {});
    return false;
  }
}
