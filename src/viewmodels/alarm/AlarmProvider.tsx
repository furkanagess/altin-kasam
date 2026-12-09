import { appAlert } from '@/src/core/dialog/appAlert';
import {
  alarmPriceOf,
  MARKET_ALARM_ASSET,
  MARKET_ALARM_UNIT,
  alarmValueNoun,
  getAlarmAsset,
  PORTFOLIO_ALARM_ID,
} from '@/src/core/constants/alarmAssets';
import { FREE_ALARM_LIMIT } from '@/src/core/constants/premium';
import { alarmSyncDatasource, type SyncableAlarm } from '@/src/data/datasources/alarmSyncDatasource';
import { analyticsDatasource } from '@/src/data/datasources/analyticsDatasource';
import { notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';
import { alarmRepository, type NewAlarmInput } from '@/src/data/repositories/alarmRepository';
import type { PriceAlarm } from '@/src/domain/models';
import { formatNumber } from '@/src/utils/format';
import { useValueMoments } from '@/src/viewmodels/engagement/useValueMoments';
import { useAlarmPrices } from '@/src/viewmodels/alarm/useAlarmPrices';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

type AlarmContextValue = {
  alarms: PriceAlarm[];
  /** Tetiklenmemiş alarmlar; ücretsiz plan sınırı bunlara uygulanır. */
  activeCount: number;
  canAdd: boolean;
  /** Bildirim gönderilemiyorsa (modül yok / izin yok) alarm uygulama içi uyarıyla bildirilir. */
  notificationsAvailable: boolean;
  /** Sunucu tarafı alarm yapılandırıldı: bildirim izni varsa uygulama kapalıyken de kontrol edilir. */
  serverAlarms: boolean;
  /** Tetiklenmiş ama henüz alarm ekranında görülmemiş alarm sayısı; `assetId` verilirse yalnızca o varlık için. */
  unseenCount: (assetId?: string) => number;
  /** Tetiklenmiş alarmları görüldü işaretler (rozet kaybolur); `assetId` verilmezse hepsi. */
  markSeen: (assetId?: string) => Promise<void>;
  /** Sınır doluysa ödeme ekranını açar ve `false` döner. */
  addAlarm: (input: NewAlarmInput) => Promise<boolean>;
  removeAlarm: (id: string) => Promise<void>;
  /** Bekleyen alarmın yönünü/hedefini değiştirir; ücretsiz plan sınırına etkisi yoktur. */
  updateAlarm: (id: string, patch: Pick<PriceAlarm, 'direction' | 'target'>) => Promise<void>;
};

const INDEX_ALARM_IDS: readonly string[] = [MARKET_ALARM_ASSET.dxy, MARKET_ALARM_ASSET.brent];

/** Bundan kısa arka plan sürelerinde sunucuya sorulmaz (`syncAlarms` saatte 30 istekle sınırlı). */
const RESUME_SYNC_AFTER_MS = 30_000;
/** Öne gelince eşitleme bu kadar sürerse yerel kontrol beklemeden devam eder. */
const RESUME_SYNC_MAX_WAIT_MS = 10_000;

const AlarmContext = createContext<AlarmContextValue | null>(null);

const NOUN_TITLE = { alış: 'Fiyat', değer: 'Değer', rasyo: 'Rasyo' } as const;

/** Bildirim metni; sunucudan gelen push (`firebase/functions`) ile aynı biçimdedir. */
function alarmMessage(alarm: PriceAlarm, price: number) {
  const asset = getAlarmAsset(alarm.assetId);
  return {
    title: `${asset?.label ?? 'Altın'} Alarmı Tetiklendi`,
    body: `Güncel ${asset ? NOUN_TITLE[alarmValueNoun(asset)] : 'Fiyat'} ${formatNumber(price)}${alarm.note ? ` · ${alarm.note}` : ''}`,
  };
}

/** Sunucunun izleyebildiği alarmlar: kasa toplamı yalnızca cihazda bilindiği için dışarıda kalır. */
function syncPayload(alarms: PriceAlarm[]): SyncableAlarm[] {
  return alarms.flatMap((alarm) => {
    const asset = getAlarmAsset(alarm.assetId);
    if (alarm.triggeredAt || !asset || asset.id === PORTFOLIO_ALARM_ID) return [];
    return [
      {
        ...alarm,
        label: asset.label,
        noun: alarmValueNoun(asset),
        unit:
          asset.kind === 'market'
            ? MARKET_ALARM_UNIT[asset.market]
            : asset.kind === 'ratio'
              ? ('ratio' as const)
              : asset.kind === 'ounce'
                ? ('usd' as const)
                : ('try' as const),
      },
    ];
  });
}

/**
 * Alarmlar cihazda saklanır ve fiyat her güncellendiğinde kontrol edilir; bu kontrol uygulama
 * açıkken çalışır. Bildirim izni ve Firebase eşitleme adresi varsa bekleyen alarmlar ayrıca sunucuya
 * da yazılır ve uygulama kapalıyken oradan push ile bildirilir. Sunucuda tetiklenen alarm açılışta
 * ve arka plandan dönüşte "tetiklendi" işaretlenir, bu yüzden aynı alarm iki kez bildirilmez.
 */
export function AlarmProvider({ children }: { children: React.ReactNode }) {
  const { isPremium, openPaywall } = useSubscription();
  const { reach } = useValueMoments();
  const [alarms, setAlarms] = useState<PriceAlarm[]>([]);
  // DXY/Brent değeri yalnızca bu varlıklarda bekleyen alarm varken çekilir.
  const watchIndexes = alarms.some((a) => !a.triggeredAt && INDEX_ALARM_IDS.includes(a.assetId));
  const prices = useAlarmPrices(watchIndexes);
  const inFlight = useRef(new Set<string>());
  const lastSynced = useRef('');
  const latestAlarms = useRef(alarms);
  // Açılışta sunucu eşitlemesi bitmeden yerel kontrol çalışmaz: sunucuda tetiklenen alarm tekrar bildirilmesin.
  const [ready, setReady] = useState(false);
  const [resuming, setResuming] = useState(false);

  /**
   * Bekleyen alarmları sunucuyla eşitler; sunucuda tetiklenenleri yerelde de işaretleyip yeni listeyi döner.
   * `force`: liste değişmese de sunucuya sorar (arka plandayken tetiklenen olabilir).
   */
  const syncServer = useCallback(async (list: PriceAlarm[], force = false): Promise<PriceAlarm[] | null> => {
    if (!alarmSyncDatasource.isEnabled()) return null;
    const payload = syncPayload(list);
    const signature = JSON.stringify(payload.map((a) => [a.id, a.direction, a.target]));
    if (signature === lastSynced.current && !(force && payload.length)) return null;
    const token = await notificationsDatasource.getPushToken();
    if (!token) return null;
    const result = await alarmSyncDatasource.sync(token, payload);
    if (!result) return null;
    lastSynced.current = signature;
    let next: PriceAlarm[] | null = null;
    for (const { id, at } of result.triggered) next = await alarmRepository.markTriggered([id], new Date(at));
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const saved = await alarmRepository.list();
        if (cancelled) return;
        setAlarms(saved);
        const updated = await syncServer(saved);
        if (!cancelled && updated) setAlarms(updated);
      } catch {
        // Kayıt okunamazsa alarm listesi boş başlar; eşitleme başarısızsa yalnızca cihazda çalışır.
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [syncServer]);

  useEffect(() => {
    latestAlarms.current = alarms;
  }, [alarms]);

  // Arka plandan dönünce yerel kontrol, sunucunun tetiklediği alarmlar işaretlenene kadar bekler:
  // push ile bildirilen alarm ikinci kez bildirilmesin.
  useEffect(() => {
    if (!ready || !alarmSyncDatasource.isEnabled()) return;
    let backgroundedAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundedAt = Date.now();
      if (state !== 'active' || backgroundedAt === null) return;
      const away = Date.now() - backgroundedAt;
      backgroundedAt = null;
      if (away >= RESUME_SYNC_AFTER_MS) setResuming(true);
    });
    return () => subscription.remove();
  }, [ready]);

  useEffect(() => {
    if (!resuming) return;
    let cancelled = false;
    const timer = setTimeout(() => setResuming(false), RESUME_SYNC_MAX_WAIT_MS);
    void syncServer(latestAlarms.current, true)
      .then((updated) => {
        if (updated) setAlarms(updated);
      })
      .catch(() => {
        // Eşitleme başarısızsa alarmlar cihazda kontrol edilmeye devam eder.
      })
      .finally(() => {
        if (!cancelled) setResuming(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [resuming, syncServer]);

  // Ekleme, silme, düzenleme ve yerel tetiklemeden sonra sunucu listesini güncel tutar.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void syncServer(alarms).then((updated) => {
      if (!cancelled && updated) setAlarms(updated);
    });
    return () => {
      cancelled = true;
    };
  }, [alarms, ready, syncServer]);

  useEffect(() => {
    if (!ready || resuming) return;
    const due = alarmRepository
      .due(alarms, (id) => alarmPriceOf(id, prices))
      .filter(({ alarm }) => !inFlight.current.has(alarm.id));
    if (!due.length) return;
    for (const { alarm } of due) inFlight.current.add(alarm.id);

    void (async () => {
      try {
        // Önce kalıcı olarak işaretlenir: uygulama bildirim sırasında kapansa da tekrar gönderilmez.
        setAlarms(await alarmRepository.markTriggered(due.map(({ alarm }) => alarm.id)));
        analyticsDatasource.track({ name: 'alarm_triggered', source: 'local' });
        void reach('alarm_triggered');
        for (const { alarm, price } of due) {
          const { title, body } = alarmMessage(alarm, price);
          const sent = await notificationsDatasource.present(title, body, '/');
          if (sent) continue;
          appAlert(title, body);
        }
      } catch {
        // Kayıt başarısızsa alarm bekleyen kalır; bir sonraki fiyat güncellemesinde yeniden denenir.
      } finally {
        for (const { alarm } of due) inFlight.current.delete(alarm.id);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alarms, prices, ready, resuming]);

  const activeCount = alarms.filter((a) => !a.triggeredAt).length;
  const unseenCount = useCallback(
    (assetId?: string) => alarms.filter((a) => a.triggeredAt && !a.seenAt && (!assetId || a.assetId === assetId)).length,
    [alarms],
  );
  const markSeen = useCallback(async (assetId?: string) => {
    setAlarms(await alarmRepository.markSeen(assetId));
  }, []);
  const canAdd = isPremium || activeCount < FREE_ALARM_LIMIT;

  const addAlarm = useCallback(
    async (input: NewAlarmInput) => {
      if (!canAdd) {
        openPaywall('alarm');
        return false;
      }
      // İzin reddedilse de alarm kaydedilir; tetiklenince uygulama içi uyarı gösterilir.
      await notificationsDatasource.ensurePermission();
      setAlarms(await alarmRepository.add(input));
      return true;
    },
    [canAdd, openPaywall],
  );

  const removeAlarm = useCallback(async (id: string) => {
    setAlarms(await alarmRepository.remove(id));
  }, []);

  const updateAlarm = useCallback(async (id: string, patch: Pick<PriceAlarm, 'direction' | 'target'>) => {
    setAlarms(await alarmRepository.update(id, patch));
  }, []);

  const value = useMemo<AlarmContextValue>(
    () => ({
      alarms,
      activeCount,
      canAdd,
      notificationsAvailable: notificationsDatasource.isAvailable(),
      serverAlarms: alarmSyncDatasource.isEnabled(),
      unseenCount,
      markSeen,
      addAlarm,
      removeAlarm,
      updateAlarm,
    }),
    [alarms, activeCount, canAdd, unseenCount, markSeen, addAlarm, removeAlarm, updateAlarm],
  );

  return <AlarmContext.Provider value={value}>{children}</AlarmContext.Provider>;
}

export function useAlarms(): AlarmContextValue {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error('useAlarms, AlarmProvider içinde kullanılmalı');
  return ctx;
}
