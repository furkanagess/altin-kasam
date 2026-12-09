import { notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';
import { DEFAULT_ZAKAT_SETTINGS, zakatRepository } from '@/src/data/repositories/zakatRepository';
import type { ZakatSettings, ZakatSummary } from '@/src/domain/models';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { usePortfolioViewModel } from '@/src/viewmodels/portfolio/PortfolioProvider';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

type ZakatContextValue = {
  loaded: boolean;
  settings: ZakatSettings;
  /** Fiyatlar gelmeden (gram fiyatı 0) nisap bilinmez; ekran bunu "hesaplanıyor" olarak gösterir. */
  summary: ZakatSummary;
  update: (patch: Partial<ZakatSettings>) => void;
  addPayment: (amountTry: number) => void;
  removePayment: (id: string) => void;
  /** Hatırlatmayı açar/kapatır; açarken izin yoksa false döner ve ayar kapalı kalır. */
  setReminder: (on: boolean) => Promise<boolean>;
};

const ZakatContext = createContext<ZakatContextValue | null>(null);

export function ZakatProvider({ children }: { children: React.ReactNode }) {
  const { holdings } = usePortfolioViewModel();
  const { quotes, goldRates, fxRates } = useMarketViewModel();
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<ZakatSettings>(DEFAULT_ZAKAT_SETTINGS);
  // Ardışık güncellemeler (yazarken her tuş) en son değerin üstüne kurulur.
  const latest = useRef(settings);

  useEffect(() => {
    let alive = true;
    zakatRepository
      .getSettings()
      .then((saved) => {
        if (!alive) return;
        latest.current = saved;
        setSettings(saved);
      })
      .catch(() => {
        // Okunamazsa varsayılanlarla devam edilir.
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const commit = useCallback((next: ZakatSettings) => {
    latest.current = next;
    setSettings(next);
    void zakatRepository.saveSettings(next).catch(() => undefined);
  }, []);

  const update = useCallback((patch: Partial<ZakatSettings>) => commit({ ...latest.current, ...patch }), [commit]);

  const addPayment = useCallback(
    (amountTry: number) => {
      const payment = zakatRepository.newPayment(amountTry);
      commit({ ...latest.current, payments: [payment, ...latest.current.payments] });
    },
    [commit],
  );

  const removePayment = useCallback(
    (id: string) => commit({ ...latest.current, payments: latest.current.payments.filter((p) => p.id !== id) }),
    [commit],
  );

  const setReminder = useCallback(
    async (on: boolean) => {
      if (!on) {
        update({ reminder: false });
        return true;
      }
      if (!(await notificationsDatasource.ensurePermission())) return false;
      update({ reminder: true });
      return true;
    },
    [update],
  );

  // Hatırlatma her açılışta yeniden kurulur: zekât günü geçince bir sonraki yıla kayar.
  useEffect(() => {
    if (!loaded) return;
    if (settings.reminder && settings.nisabSince) void zakatRepository.scheduleReminders(settings.nisabSince);
    else void zakatRepository.cancelReminders();
  }, [loaded, settings.reminder, settings.nisabSince]);

  const summary = useMemo(
    () => zakatRepository.compute(holdings, quotes, goldRates, fxRates, settings),
    [holdings, quotes, goldRates, fxRates, settings],
  );

  const value = useMemo(
    () => ({ loaded, settings, summary, update, addPayment, removePayment, setReminder }),
    [loaded, settings, summary, update, addPayment, removePayment, setReminder],
  );

  return <ZakatContext.Provider value={value}>{children}</ZakatContext.Provider>;
}

export function useZakat(): ZakatContextValue {
  const ctx = useContext(ZakatContext);
  if (!ctx) throw new Error('useZakat must be used within ZakatProvider');
  return ctx;
}
