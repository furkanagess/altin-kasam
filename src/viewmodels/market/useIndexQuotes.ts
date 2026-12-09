import { fetchIndexLatest } from '@/src/data/datasources/dollarHistoryDatasource';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

/** Hasfiyat'ta olmayan, alarm için izlenen değerler (USD): dolar endeksi ve Brent petrol. */
export type IndexQuotes = { dxy?: number; brent?: number };

/** Yahoo serisi dakikalarca gecikmeli gelir; daha sık sormak yeni bilgi getirmez. */
const REFRESH_MS = 5 * 60 * 1000;

let quotes: IndexQuotes = {};
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function refresh(): Promise<void> {
  if (inflight) return inflight;
  inflight = fetchIndexLatest()
    .then((next) => {
      // Biri alınamazsa eski değeri korunur.
      quotes = { dxy: next.dxy ?? quotes.dxy, brent: next.brent ?? quotes.brent };
      fetchedAt = Date.now();
      listeners.forEach((l) => l());
    })
    .catch(() => {
      // Sonraki tikte tekrar denenir.
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => quotes;

/**
 * DXY ve Brent'in güncel değeri; yalnızca `active` iken (ör. bu varlıklarda bekleyen alarm ya da
 * alarm ekranı açık) ve uygulama ön plandayken 5 dakikada bir yenilenir. Değerler tüm kullanıcılar
 * arasında paylaşılır, aynı anda tek istek atılır.
 */
export function useIndexQuotes(active: boolean): IndexQuotes {
  const value = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (!active) return;
    if (Date.now() - fetchedAt > REFRESH_MS) void refresh();
    const timer = setInterval(() => {
      if (AppState.currentState !== 'background') void refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [active]);
  return value;
}
