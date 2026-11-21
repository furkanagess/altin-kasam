import {
  portfolioRepository,
  type AddHoldingInput,
} from '@/src/data/repositories/portfolioRepository';
import type { Holding, PortfolioSnapshot } from '@/src/domain/models';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

type PortfolioContextValue = {
  state: LoadState;
  error: string | null;
  holdings: Holding[];
  snapshot: PortfolioSnapshot | null;
  refresh: () => Promise<void>;
  addHolding: (input: AddHoldingInput) => Promise<void>;
  removeHolding: (id: string) => Promise<void>;
};

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const { quotes, goldRates, currency, fxRates, snapshot: market } = useMarketViewModel();
  const ticker = market?.ticker;
  const fxChangePercent = useMemo(() => {
    const change = (id: string) => ticker?.find((t) => t.id === id)?.changePercent ?? undefined;
    return { USD: change('usd'), EUR: change('eur') };
  }, [ticker]);

  // İlk yükleme açılışta başlar; ayrı bir "idle" çizimi olmasın diye doğrudan "loading" ile başlanır.
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);

  // Durum yalnızca yanıt gelince (callback içinde) güncellenir; efektten senkron setState yapılmaz.
  const onLoaded = useCallback((list: Holding[]) => {
    setHoldings(list);
    setError(null);
    setState('ready');
  }, []);
  const onFailed = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : 'Kasan yüklenemedi');
    setState('error');
  }, []);

  const refresh = useCallback(async () => {
    setState((prev) => (prev === 'ready' ? 'ready' : 'loading'));
    await portfolioRepository.listHoldings().then(onLoaded, onFailed);
  }, [onLoaded, onFailed]);

  useEffect(() => {
    void portfolioRepository.listHoldings().then(onLoaded, onFailed);
  }, [onLoaded, onFailed]);

  // Canlı fiyat gelince mevcut holdingler yeniden değerlenir (listeyi tekrar çekmeden).
  const snapshot = useMemo<PortfolioSnapshot | null>(
    () =>
      state === 'idle' || state === 'loading'
        ? null
        : portfolioRepository.valuePortfolio(holdings, quotes, goldRates, currency, fxRates, fxChangePercent),
    [state, holdings, quotes, goldRates, currency, fxRates, fxChangePercent],
  );

  const addHolding = useCallback(
    async (input: AddHoldingInput) => {
      await portfolioRepository.addHolding(input);
      await refresh();
    },
    [refresh],
  );

  const removeHolding = useCallback(
    async (id: string) => {
      await portfolioRepository.removeHolding(id);
      await refresh();
    },
    [refresh],
  );

  const value = useMemo(
    () => ({
      state,
      error,
      holdings,
      snapshot,
      refresh,
      addHolding,
      removeHolding,
    }),
    [state, error, holdings, snapshot, refresh, addHolding, removeHolding],
  );

  return (
    <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>
  );
}

export function usePortfolioViewModel(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error('usePortfolioViewModel must be used within PortfolioProvider');
  }
  return ctx;
}
