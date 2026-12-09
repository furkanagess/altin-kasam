import type { Timeframe } from '@/src/core/constants/app';
import { fetchHasfiyatHistory } from '@/src/data/datasources/hasfiyatHistoryDatasource';
import type { HasfiyatHistoryResponse } from '@/src/data/datasources/hasfiyatTypes';
import { fetchJson } from '@/src/data/datasources/http';
import type { CandlePoint } from '@/src/domain/models';

/** Piyasa ekranındaki dolar grafikleri: dolar endeksi (DXY) ve dolar/TL. */
export type DollarChartId = 'dxy' | 'usdtry';

const DXY_ENDPOINT = '/api/dxy';
/** Grafik için yeterli çözünürlük. */
const MAX_POINTS = 200;

function downsample(points: CandlePoint[], max: number): CandlePoint[] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

/**
 * DXY birimsiz endekstir (Yahoo, `/api/dxy`); dolar/TL Hasfiyat'ın USD/TL serisidir (TL, kısa
 * geçmiş uluslararası kurla tamamlanır).
 */
export async function fetchDollarHistory(id: DollarChartId, timeframe: Timeframe): Promise<CandlePoint[]> {
  if (id === 'usdtry') return fetchHasfiyatHistory('USD/TL', 1, timeframe);
  const { points } = await fetchJson<HasfiyatHistoryResponse>(`${DXY_ENDPOINT}?timeframe=${timeframe}`);
  return downsample(points, MAX_POINTS);
}

const lastValue = (points: readonly CandlePoint[]) => points[points.length - 1]?.v;

/** DXY ve Brent'in en son değeri (alarm için); alınamayan `undefined` döner. */
export async function fetchIndexLatest(): Promise<{ dxy?: number; brent?: number }> {
  const [dxy, brent] = await Promise.allSettled([
    fetchJson<HasfiyatHistoryResponse>(`${DXY_ENDPOINT}?timeframe=1D`),
    fetchJson<HasfiyatHistoryResponse>('/api/brent?timeframe=1D'),
  ]);
  return {
    dxy: dxy.status === 'fulfilled' ? lastValue(dxy.value.points) : undefined,
    brent: brent.status === 'fulfilled' ? lastValue(brent.value.points) : undefined,
  };
}
