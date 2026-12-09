import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { useGramAskPrice } from '@/src/viewmodels/goal/useGoalProgress';
import { OnboardingOrbit } from '@/src/widgets/organisms/OnboardingOrbit';
import { Stack, router } from 'expo-router';
import React, { useCallback } from 'react';

/**
 * V2 onboarding önizlemesi (V2_GUNCELLEME §7). Yalnızca geliştirme derlemesinde Ayarlar'dan açılır; hiçbir şey
 * kaydetmez, bildirim izni istemez. Beğenilince `app/onboarding.tsx` bu akışa taşınacak.
 */
export default function OnboardingDemoScreen() {
  const price = useGramAskPrice();
  const { goldRates, refresh } = useMarketViewModel();
  const priceTime = goldRates.find((r) => r.assetId === 'gram-24')?.timestamp;
  const onLiveTick = useCallback(() => void refresh(), [refresh]);
  const close = () => router.back();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <OnboardingOrbit
        gramPrice={price}
        priceTime={priceTime}
        onLiveTick={onLiveTick}
        onSkip={close}
        onStart={close}
        startLabel="Bitti"
      />
    </>
  );
}
