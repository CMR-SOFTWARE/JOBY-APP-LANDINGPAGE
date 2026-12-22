/**
 * AdsService - Stub (AdMob native module removed)
 *
 * La app usa anuncios de Firestore (advertisementService.ts) para el carrusel.
 * Si en el futuro se quiere integrar AdMob nativo, reinstalar
 * react-native-google-mobile-ads y reemplazar este stub.
 */

export class AdsService {
  private static instance: AdsService;

  static getInstance(): AdsService {
    if (!AdsService.instance) {
      AdsService.instance = new AdsService();
    }
    return AdsService.instance;
  }

  async loadInterstitialAd(): Promise<boolean> {
    console.log('[AdsService] Stub - no native ad module installed');
    return false;
  }

  async showInterstitialAd(): Promise<boolean> {
    return false;
  }

  async loadRewardedAd(): Promise<boolean> {
    return false;
  }

  async showRewardedAd(): Promise<{ success: boolean; reward?: number }> {
    return { success: false };
  }

  async initialize(): Promise<void> {
    console.log('[AdsService] Stub initialized (no native ads)');
  }

  isInterstitialReady(): boolean {
    return false;
  }

  isRewardedReady(): boolean {
    return false;
  }

  shouldShowAdBasedOnFrequency(userActionCount: number, frequency: number = 5): boolean {
    return false;
  }

  async showAdBasedOnAction(
    actionType: 'search' | 'contact' | 'profile_view',
    actionCount: number
  ): Promise<boolean> {
    return false;
  }

  async showRewardedAdForFeature(feature: string): Promise<{ success: boolean; reward?: number }> {
    return { success: false };
  }

  cleanup(): void {}

  private adStats = {
    interstitialShown: 0,
    interstitialClicked: 0,
    rewardedShown: 0,
    rewardedCompleted: 0,
    totalRevenue: 0,
  };

  recordAdEvent(eventType: string): void {}

  getAdStats() {
    return { ...this.adStats };
  }

  resetStats(): void {
    this.adStats = {
      interstitialShown: 0,
      interstitialClicked: 0,
      rewardedShown: 0,
      rewardedCompleted: 0,
      totalRevenue: 0,
    };
  }
}

export default AdsService.getInstance();
