import type { PremiumPlanId } from '../components/SeccionPremium';

export async function activatePremiumWithGooglePlay(
  _plan: PremiumPlanId,
  _workerId: string
): Promise<void> {
  throw new Error('Google Play Billing no está disponible en Web. Usá Android.');
}
