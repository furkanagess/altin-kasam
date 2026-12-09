import { analyticsDatasource } from '@/src/data/datasources/analyticsDatasource';
import { engagementDatasource } from '@/src/data/datasources/engagementDatasource';
import { useGoal } from '@/src/viewmodels/goal/GoalProvider';
import { useGramAskPrice } from '@/src/viewmodels/goal/useGoalProgress';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { useTour } from '@/src/viewmodels/tour/TourProvider';
import { OnboardingOrbit } from '@/src/widgets/organisms/OnboardingOrbit';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useRef } from 'react';

/**
 * İlk açılışta bir kez gösterilir. V2 tanıtım (`OnboardingOrbit`, V2_GUNCELLEME §7): kartsız, dönen altın yörüngesi
 * ve sahneler (canlı fiyat → birikim → hedef alarmı → olaylar). Sonda tamamlanma kaydı, uygulama turu
 * sırası ve hoş geldin paywall'u. Hedef (gram) burada sorulmaz, Kasam'dan konur. Bildirim izni de istenmez.
 *
 * Ayarlar > "Tanıtımı yeniden izle" ile `?replay=1` açılır: o durumda tamamlanma kaydedilmez,
 * kapatınca geri dönülür (deneme ve test için).
 */
export default function OnboardingScreen() {
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const isReplay = replay === '1';
  const { completeOnboarding } = useGoal();
  const { isPremium, openPaywall } = useSubscription();
  const { queue: queueTour } = useTour();
  const price = useGramAskPrice();
  const { goldRates, refresh } = useMarketViewModel();
  const priceTime = goldRates.find((r) => r.assetId === 'gram-24')?.timestamp;
  const leavingRef = useRef(false);

  const onLiveTick = useCallback(() => void refresh(), [refresh]);
  const onStepChange = useCallback((step: number) => {
    analyticsDatasource.track({ name: 'onboarding_step', step });
  }, []);

  const close = () => router.back();

  const finish = async () => {
    try {
      await completeOnboarding();
      // Uygulama turu, ilk paywall kapandıktan sonra ana ekranda kendiliğinden başlar.
      queueTour();
      analyticsDatasource.track({ name: 'onboarding_completed', goalSet: false });
      router.replace('/(tabs)');
      // Yeni kullanıcıya Pro tanıtımı: ana ekran açıldıktan sonra bir kez.
      if (!isPremium) {
        void engagementDatasource.update((st) => ({ softPaywalls: st.softPaywalls + 1, lastPaywallAt: Date.now() }));
        setTimeout(() => openPaywall('welcome'), 600);
      }
    } finally {
      leavingRef.current = false;
    }
  };

  /** Son adımdaki birincil eylem ya da "Atla": tanıtımı bitirip ana ekrana geçer. */
  const leaveIntro = () => {
    if (leavingRef.current) return;
    if (isReplay) return close();
    leavingRef.current = true;
    void finish();
  };

  return (
    <>
      {/* Ayarlar'dan yeniden izlerken kenardan kaydırarak çıkılabilir; ilk açılışta çıkış yoktur. */}
      <Stack.Screen options={{ headerShown: false, gestureEnabled: isReplay }} />
      <OnboardingOrbit
        gramPrice={price}
        priceTime={priceTime}
        onLiveTick={onLiveTick}
        onStepChange={onStepChange}
        onSkip={leaveIntro}
        onStart={leaveIntro}
        startLabel={isReplay ? 'Bitti' : 'Başlayalım'}
      />
    </>
  );
}
