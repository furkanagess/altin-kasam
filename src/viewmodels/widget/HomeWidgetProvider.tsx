import { DEFAULT_HOME_WIDGET_OPTION_ID, HOME_WIDGET_UPDATE_INTERVAL_MS } from '@/src/core/constants/homeWidget';
import { homeWidgetRepository } from '@/src/data/repositories/homeWidgetRepository';
import type { HomeWidgetProps, VaultWidgetProps } from '@/src/domain/models';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { usePortfolioViewModel } from '@/src/viewmodels/portfolio/PortfolioProvider';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

type HomeWidgetViewModel = {
  /** Development build'de `true`; Expo Go ve web'de widget yoktur. */
  available: boolean;
  /** Kullanıcının seçtiği birim; ücretsiz planda da her birim seçilip önizlenebilir. */
  selectedId: string;
  /** Seçim Pro gerektiriyor: ana ekrandaki widget Pro alınana kadar gram altın gösterir. */
  selectionLocked: boolean;
  select: (id: string) => void;
  /** Seçilen birimin widget görünümü; Pro gerektiren seçimde ana ekrana henüz gitmez. */
  preview: HomeWidgetProps | null;
  /** Ücretsiz plan: birim seçimi ve orta boy widget Pro'dur. */
  locked: boolean;
  /** Kasa widget'ının görünümü (önizleme ile ana ekrana giden aynıdır; orta boy ücretsizde Pro tanıtımıdır). */
  vaultPreview: VaultWidgetProps | null;
  /** Kasa widget'ında TL tutarları gizli ("••••"). */
  vaultHidden: boolean;
  setVaultHidden: (hidden: boolean) => void;
};

const HomeWidgetContext = createContext<HomeWidgetViewModel | null>(null);

export function HomeWidgetProvider({ children }: { children: React.ReactNode }) {
  const { isPremium } = useSubscription();
  const { displayQuotes, displayGoldRates, currency } = useMarketViewModel();
  const { snapshot: portfolio } = usePortfolioViewModel();
  const [selectedId, setSelectedId] = useState(DEFAULT_HOME_WIDGET_OPTION_ID);
  const [vaultHidden, setVaultHiddenState] = useState(false);
  const [available] = useState(() => homeWidgetRepository.isAvailable());

  useEffect(() => {
    let cancelled = false;
    homeWidgetRepository.getSelectedOptionId().then((id) => {
      if (!cancelled) setSelectedId(id);
    });
    homeWidgetRepository.getVaultHidden().then((hidden) => {
      if (!cancelled) setVaultHiddenState(hidden);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Kasa widget'ı: değerleme her fiyat tikinde yenilenir, gönderim fiyat widget'ıyla aynı ritimdedir.
  const vault = useMemo(
    () => homeWidgetRepository.buildVaultProps(portfolio, vaultHidden, isPremium),
    [portfolio, vaultHidden, isPremium],
  );

  // Ücretsiz planda da canlı fiyat gider (gram altın): widget günlük alışkanlık ve tutunma getirir.
  const sent = useMemo(
    () =>
      homeWidgetRepository.buildProps(
        selectedId,
        { quotes: displayQuotes, goldRates: displayGoldRates, currency },
        isPremium,
      ),
    [selectedId, displayQuotes, displayGoldRates, currency, isPremium],
  );

  // Önizleme seçimi gösterir; ücretsiz planda Pro birimi seçilse de nasıl görüneceği görülür.
  const preview = useMemo(
    () =>
      homeWidgetRepository.buildProps(
        selectedId,
        { quotes: displayQuotes, goldRates: displayGoldRates, currency },
        true,
      ),
    [selectedId, displayQuotes, displayGoldRates, currency],
  );

  const latest = useRef(sent);
  const latestVault = useRef(vault);
  useEffect(() => {
    latest.current = sent;
    latestVault.current = vault;
  }, [sent, vault]);

  // Seçim, Pro ya da para birimi değişince hemen; saniyelik fiyat tikleri en fazla dakikada bir gider.
  const push = useCallback(() => {
    if (!available) return;
    if (latest.current) homeWidgetRepository.push(latest.current);
    if (latestVault.current) homeWidgetRepository.pushVault(latestVault.current);
  }, [available]);
  const ready = sent !== null;
  // Kasaya varlık eklenip çıkınca ya da gizlilik değişince kasa widget'ı da hemen güncellenir.
  const vaultKey = vault ? `${vault.state}:${portfolio?.holdings.length ?? 0}:${portfolio?.totalCost ?? 0}` : null;
  useEffect(() => {
    if (ready || vaultKey) push();
  }, [push, ready, selectedId, isPremium, currency, vaultKey, vaultHidden]);
  useEffect(() => {
    if (!available) return;
    const timer = setInterval(push, HOME_WIDGET_UPDATE_INTERVAL_MS);
    // Arka plana geçerken son fiyat bırakılır; uygulama kapalıyken widget bu değeri gösterir.
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') push();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [available, push]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    void homeWidgetRepository.setSelectedOptionId(id);
  }, []);

  const setVaultHidden = useCallback((hidden: boolean) => {
    setVaultHiddenState(hidden);
    void homeWidgetRepository.setVaultHidden(hidden);
  }, []);

  const value = useMemo(
    () => ({
      available,
      selectedId,
      selectionLocked: homeWidgetRepository.effectiveOptionId(selectedId, isPremium) !== selectedId,
      select,
      preview,
      locked: !isPremium,
      vaultPreview: vault,
      vaultHidden,
      setVaultHidden,
    }),
    [available, selectedId, select, preview, isPremium, vault, vaultHidden, setVaultHidden],
  );
  return <HomeWidgetContext.Provider value={value}>{children}</HomeWidgetContext.Provider>;
}

export function useHomeWidget(): HomeWidgetViewModel {
  const ctx = useContext(HomeWidgetContext);
  if (!ctx) throw new Error('useHomeWidget, HomeWidgetProvider içinde kullanılmalı');
  return ctx;
}
