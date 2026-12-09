import type { Timeframe } from '@/src/core/constants/app';
import { fetchDollarHistory, type DollarChartId } from '@/src/data/datasources/dollarHistoryDatasource';
import type { CandlePoint } from '@/src/domain/models';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { useEffect, useState } from 'react';

export type DollarChart = {
  points: CandlePoint[];
  /** Güncel değer: dolar/TL'de canlı kur, DXY'de serinin son noktası. */
  live: number | undefined;
  /** Güncel değerin zamanı: dolar/TL'de kurun son değiştiği an, DXY'de serinin son noktası. */
  updatedAt: number | undefined;
  loading: boolean;
  timeframe: Timeframe;
  setTimeframe: (timeframe: Timeframe) => void;
  timeframes: readonly Timeframe[];
  lockedTimeframes: readonly Timeframe[];
};

/**
 * Dolar endeksi ya da dolar/TL grafiği. Kendi periyodu vardır (rasyo sayfası gibi); seri yalnızca
 * sayfa çizilince ve periyot değişince çekilir.
 */
export function useDollarChart(id: DollarChartId, initialTimeframe: Timeframe = '1D'): DollarChart {
  const { snapshot, timeframes, lockedTimeframes } = useMarketViewModel();
  const [requested, setTimeframe] = useState<Timeframe>(initialTimeframe);
  // Pro bitince seçim korunur ama görünüm ücretsiz periyoda düşer.
  const timeframe = lockedTimeframes.includes(requested) ? '1D' : requested;
  const [history, setHistory] = useState<{ timeframe: Timeframe; points: CandlePoint[] } | null>(null);

  useEffect(() => {
    let alive = true;
    fetchDollarHistory(id, timeframe)
      .then((points) => {
        if (alive) setHistory({ timeframe, points });
      })
      .catch(() => {
        // Önceki seri ekranda kalır; bir sonraki seçimde tekrar denenir.
      });
    return () => {
      alive = false;
    };
  }, [id, timeframe]);

  const points = history?.points ?? [];
  const lastPoint = points[points.length - 1];
  const liveRate = id === 'usdtry' ? snapshot?.fxRates.USD : undefined;
  const live = liveRate ?? lastPoint?.v;
  const updatedAt = liveRate !== undefined ? snapshot?.fxChangedAt?.USD : lastPoint?.t;

  return {
    points,
    live,
    updatedAt,
    loading: history?.timeframe !== timeframe,
    timeframe,
    setTimeframe,
    timeframes,
    lockedTimeframes,
  };
}
