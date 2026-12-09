import { getInstallId } from '@/src/core/storage/installId';
import { storageGet, storageSet } from '@/src/core/storage/storage';
import { NOTIFICATION_SOUND_ID, notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';

const ENABLED_KEY = 'altin_kasam_weekly_analysis_alert_v1';
const SYNCED_KEY = 'altin_kasam_weekly_analysis_alert_synced_v1';
/** Değişmeyen abonelik en fazla günde bir yenilenir (sunucu uzun süre açılmayan cihazları siler). */
const REFRESH_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

/** Firebase `pushSubscribe` ucu (günlük bildirimle aynı); boşsa özellik kapalıdır. */
const SUBSCRIBE_URL = process.env.EXPO_PUBLIC_ALARM_SYNC_URL?.replace(/syncAlarms\/?$/, 'pushSubscribe');

type Synced = { signature: string; at: number };

/**
 * Yeni haftalık analiz bildirimi (Pro). Analiz Firestore'a yayımlanınca Cloud Functions
 * `weeklyAnalysisPush` abonelere push gönderir; uygulama yalnızca Pro iken ve anahtar açıkken
 * token'ı `weekly` konusuna kaydeder, Pro bitince ya da anahtar kapanınca aboneliği siler.
 */
export const weeklyAnalysisAlertRepository = {
  isAvailable(): boolean {
    return Boolean(SUBSCRIBE_URL) && notificationsDatasource.isAvailable();
  },

  async isEnabled(): Promise<boolean> {
    return (await storageGet<boolean>(ENABLED_KEY)) ?? true;
  },

  async setEnabled(enabled: boolean): Promise<void> {
    await storageSet(ENABLED_KEY, enabled);
  },

  /** Tercihi, Pro durumunu ve token'ı sunucuya yansıtır; değişmediyse istek atmaz. */
  async sync(isPremium: boolean): Promise<boolean> {
    if (!this.isAvailable() || !SUBSCRIBE_URL) return false;
    try {
      const enabled = isPremium && (await this.isEnabled());
      const pushToken = enabled ? await notificationsDatasource.getPushToken() : null;
      if (enabled && !pushToken) return false; // izin yok: izin verilince bir sonraki açılışta kaydolur
      const signature = enabled ? `on:${NOTIFICATION_SOUND_ID}:${pushToken}` : 'off';
      const last = await storageGet<Synced>(SYNCED_KEY);
      // Hiç kaydolmamış cihaz için "kapalı" isteği atılmaz.
      if (!last && signature === 'off') return true;
      if (last?.signature === signature && (signature === 'off' || Date.now() - last.at < REFRESH_MS)) return true;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(SUBSCRIBE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ installId: await getInstallId(), pushToken, enabled, sound: NOTIFICATION_SOUND_ID, topic: 'weekly' }),
          signal: controller.signal,
        });
        if (!res.ok) return false;
      } finally {
        clearTimeout(timeout);
      }
      await storageSet<Synced>(SYNCED_KEY, { signature, at: Date.now() });
      return true;
    } catch {
      return false;
    }
  },
};
