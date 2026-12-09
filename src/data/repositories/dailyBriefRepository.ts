import { getInstallId } from '@/src/core/storage/installId';
import { storageGet, storageSet } from '@/src/core/storage/storage';
import { NOTIFICATION_SOUND_ID, notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';

const ENABLED_KEY = 'altin_kasam_daily_brief_v1';
const SYNCED_KEY = 'altin_kasam_daily_brief_synced_v1';
/** Değişmeyen abonelik en fazla günde bir yenilenir (sunucu uzun süre açılmayan cihazları siler). */
const REFRESH_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

/** Firebase `pushSubscribe` ucu; alarm eşitleme adresiyle aynı projededir. Boşsa özellik kapalıdır. */
const SUBSCRIBE_URL = process.env.EXPO_PUBLIC_ALARM_SYNC_URL?.replace(/syncAlarms\/?$/, 'pushSubscribe');

type Synced = { signature: string; at: number };

/**
 * Günlük altın bildirimi: hafta içi 09.00'da "günü şu fiyatla açtı", 23.00'te "günü şu fiyatla kapadı".
 * Fiyat o anda bilindiği için bildirimi sunucu (Cloud Functions `dailyGoldOpen` / `dailyGoldClose`)
 * push ile gönderir; uygulama yalnızca push token'ını kaydeder. İzin istemez; Ayarlar'dan kapatılabilir.
 */
export const dailyBriefRepository = {
  isAvailable(): boolean {
    return Boolean(SUBSCRIBE_URL) && notificationsDatasource.isAvailable();
  },

  async isEnabled(): Promise<boolean> {
    return (await storageGet<boolean>(ENABLED_KEY)) ?? true;
  },

  async setEnabled(enabled: boolean): Promise<void> {
    await storageSet(ENABLED_KEY, enabled);
  },

  /** Tercihi ve token'ı sunucuya yansıtır; tekrar tekrar çağrılabilir (değişmediyse istek atmaz). */
  async sync(): Promise<boolean> {
    if (!this.isAvailable() || !SUBSCRIBE_URL) return false;
    try {
      const enabled = await this.isEnabled();
      const pushToken = enabled ? await notificationsDatasource.getPushToken() : null;
      if (enabled && !pushToken) return false; // izin yok: izin verilince bir sonraki açılışta kaydolur
      const signature = enabled ? `on:${NOTIFICATION_SOUND_ID}:${pushToken}` : 'off';
      const last = await storageGet<Synced>(SYNCED_KEY);
      if (last?.signature === signature && (signature === 'off' || Date.now() - last.at < REFRESH_MS)) return true;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(SUBSCRIBE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ installId: await getInstallId(), pushToken, enabled, sound: NOTIFICATION_SOUND_ID }),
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
