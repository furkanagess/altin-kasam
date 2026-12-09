import Constants from 'expo-constants';
import { analyticsDatasource } from '@/src/data/datasources/analyticsDatasource';
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

let handle: NotificationsModule | null | undefined;

/**
 * Uygulamanın bildirim sesi; sunucuya da gönderilir. Sunucu, bu sesi bildirmeyen eski sürümlere eski
 * sesle ve kanalla push atar (`firebase/functions` `pushStyle`).
 */
export const NOTIFICATION_SOUND_ID = 'yukselis';
/** `expo-notifications` eklentisiyle pakete eklenen ses dosyası (app.json `sounds`). */
const SOUND_FILE = `${NOTIFICATION_SOUND_ID}.wav`;
/**
 * Android'de kanal sesi oluşturulduktan sonra değiştirilemez: ses değişirse yeni kanal kimliği gerekir.
 * Kimlikler sunucudaki `pushStyle` (ve `REMINDER_CHANNEL_ID` için app.json `defaultChannel`) ile aynı olmalı.
 */
const ALARM_CHANNEL_ID = 'price-alarms-yukselis';
const REMINDER_CHANNEL_ID = 'reminders-yukselis';

/**
 * `expo-notifications` içe aktarıldığı anda native modülü ister; paket eklenmeden önce alınmış
 * development build'de ve web'de bu modül yoktur. İlk kullanımda yüklenir; yüklenemezse
 * bildirim yerine uygulama içi uyarı kullanılır.
 */
function load(): NotificationsModule | null {
  if (handle !== undefined) return handle;
  if (Platform.OS === 'web') return (handle = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('expo-notifications') as NotificationsModule;
    module.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    handle = module;
  } catch {
    handle = null;
  }
  return handle;
}

/**
 * Android kanalları. Var olmayan kanala gelen bildirim gösterilmez; izni önceki sürümde vermiş kullanıcıda
 * izin akışı yeniden çalışmadığı için token alınırken ve yerel bildirimden önce de çağrılır.
 */
async function ensureChannels(notifications: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return;
  const importance = notifications.AndroidImportance.HIGH;
  await notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, { name: 'Fiyat alarmları', importance, sound: SOUND_FILE });
  await notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Hatırlatmalar ve haberler',
    importance,
    sound: SOUND_FILE,
  });
}

/**
 * Web: tarayıcının `Notification` API'si. Push yoktur; bildirim yalnızca sekme açıkken (alarm
 * kontrolü sayfada çalışırken) gösterilebilir. Planlı bildirim (`scheduleAt`, `scheduleWeekly`) yoktur.
 */
const webNotification = (): typeof Notification | null =>
  Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window ? window.Notification : null;
/**
 * Bildirimin açacağı uygulama içi yol (`/post/abc`). Expo push'unda ve yerel bildirimde `content.data.path`.
 * iOS'ta Firebase'den (FCM) gelen bildirimde Expo `content.data`'yı boş bırakır (yalnızca Expo'nun `body`
 * alanını okur); özel veri (Firebase konsolunda "Özel veri" `path`) APNs yükünün üst düzeyindedir ve
 * `trigger.payload` içinde gelir.
 */
function pathOf(request: import('expo-notifications').NotificationRequest): string | null {
  const fromData = (request.content.data as { path?: unknown } | null | undefined)?.path;
  const trigger = request.trigger as {
    type?: string;
    payload?: { path?: unknown } | null;
    remoteMessage?: { data?: { path?: unknown } | null } | null;
  } | null;
  const push = trigger?.type === 'push' ? trigger : null;
  // Android'de Firebase konsolu bildirimindeki özel veri `remoteMessage.data` içindedir.
  const path = fromData ?? push?.payload?.path ?? push?.remoteMessage?.data?.path;
  return typeof path === 'string' && path.startsWith('/') ? path : null;
}

/** Web bildirimine tıklanınca `onOpen` dinleyicilerine iletilir. */
const webOpenListeners = new Set<(path: string) => void>();

export const notificationsDatasource = {
  isAvailable(): boolean {
    return load() !== null;
  },

  /** İzin yoksa ister; reddedilirse ya da modül yoksa `false`. */
  async ensurePermission(): Promise<boolean> {
    const web = webNotification();
    if (web) {
      if (web.permission === 'granted') return true;
      if (web.permission === 'denied') return false;
      try {
        const granted = (await web.requestPermission()) === 'granted';
        analyticsDatasource.track({ name: 'notification_permission', granted });
        return granted;
      } catch {
        return false;
      }
    }
    const notifications = load();
    if (!notifications) return false;
    try {
      await ensureChannels(notifications);
      const current = await notifications.getPermissionsAsync();
      if (current.granted) return true;
      const requested = await notifications.requestPermissionsAsync();
      // Tutunma ölçüsü: izin isteğinin sonucu (yalnızca gerçekten sorulduğunda).
      analyticsDatasource.track({ name: 'notification_permission', granted: requested.granted });
      return requested.granted;
    } catch {
      return false;
    }
  },

  /**
   * Uzaktan (sunucudan) bildirim için Expo push token'ı. İzin yoksa, EAS `projectId` tanımlı değilse,
   * Android'de `google-services.json` yoksa ya da cihaz desteklemiyorsa `null`; alarmlar o zaman
   * yalnızca uygulama açıkken kontrol edilir.
   */
  async getPushToken(): Promise<string | null> {
    const notifications = load();
    if (!notifications) return null;
    try {
      if (!(await notifications.getPermissionsAsync()).granted) return null;
      const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      if (!projectId) return null;
      await ensureChannels(notifications);
      return (await notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch {
      return null;
    }
  },

  /**
   * Bildirime dokununca uygulama içi yol (`/post/abc`) ile çağrılır; uygulama bildirimle
   * soğuk açıldıysa son bildirim de işlenir. Dönen fonksiyon dinlemeyi bırakır.
   */
  onOpen(listener: (path: string) => void): () => void {
    if (webNotification()) {
      webOpenListeners.add(listener);
      return () => {
        webOpenListeners.delete(listener);
      };
    }
    const notifications = load();
    if (!notifications) return () => {};
    const handle = (request: import('expo-notifications').NotificationRequest) => {
      const path = pathOf(request);
      if (path) listener(path);
    };
    notifications
      .getLastNotificationResponseAsync()
      .then((response) => {
        if (response) handle(response.notification.request);
      })
      .catch(() => {
        // Son bildirim okunamazsa yalnızca bundan sonrakiler işlenir.
      });
    const subscription = notifications.addNotificationResponseReceivedListener((response) =>
      handle(response.notification.request),
    );
    return () => subscription.remove();
  },

  /** Hemen gösterilen yerel bildirim; `path` dokununca açılacak ekran. İzin yoksa `false`. */
  async present(title: string, body: string, path: string): Promise<boolean> {
    const web = webNotification();
    if (web) {
      if (web.permission !== 'granted') return false;
      try {
        const shown = new web(title, { body, icon: '/favicon.ico', tag: path });
        shown.onclick = () => {
          window.focus();
          for (const listener of webOpenListeners) listener(path);
          shown.close();
        };
        return true;
      } catch {
        return false;
      }
    }
    const notifications = load();
    if (!notifications) return false;
    try {
      // İzin yokken iOS isteği sessizce yutar; çağıran uygulama içi uyarıya düşebilsin.
      if (!(await notifications.getPermissionsAsync()).granted) return false;
      await ensureChannels(notifications);
      await notifications.scheduleNotificationAsync({
        content: { title, body, data: { path }, sound: SOUND_FILE },
        trigger: Platform.OS === 'android' ? { channelId: ALARM_CHANNEL_ID } : null,
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Belirli bir anda gösterilecek yerel bildirim; uygulama kapalıyken de gelir. Aynı `identifier`
   * ile yeniden kurulursa eskisinin yerini alır. İzin yoksa ya da an geçmişse `false`.
   */
  async scheduleAt(identifier: string, date: Date, title: string, body: string, path: string): Promise<boolean> {
    const notifications = load();
    if (!notifications || date.getTime() <= Date.now()) return false;
    try {
      if (!(await notifications.getPermissionsAsync()).granted) return false;
      await ensureChannels(notifications);
      await notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body, data: { path }, sound: SOUND_FILE },
        trigger: {
          type: notifications.SchedulableTriggerInputTypes.DATE,
          date,
          ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
        },
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Her hafta aynı gün ve saatte tekrarlanan yerel bildirim (`weekday`: 1 = pazar … 7 = cumartesi).
   * Aynı `identifier` ile yeniden kurulursa eskisinin yerini alır. İzin yoksa `false`; izin istemez.
   */
  async scheduleWeekly(
    identifier: string,
    when: { weekday: number; hour: number; minute: number },
    title: string,
    body: string,
    path: string,
  ): Promise<boolean> {
    const notifications = load();
    if (!notifications) return false;
    try {
      if (!(await notifications.getPermissionsAsync()).granted) return false;
      await ensureChannels(notifications);
      await notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body, data: { path }, sound: SOUND_FILE },
        trigger: {
          type: notifications.SchedulableTriggerInputTypes.WEEKLY,
          ...when,
          ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
        },
      });
      return true;
    } catch {
      return false;
    }
  },

  /** Kurulu (henüz gösterilmemiş) yerel bildirimlerin kimlikleri; okunamazsa `null`. */
  async scheduledIds(): Promise<Set<string> | null> {
    const notifications = load();
    if (!notifications) return null;
    try {
      const all = await notifications.getAllScheduledNotificationsAsync();
      return new Set(all.map((n) => n.identifier));
    } catch {
      return null;
    }
  },

  async cancel(identifier: string): Promise<void> {
    try {
      await load()?.cancelScheduledNotificationAsync(identifier);
    } catch {
      // Bildirim zaten gösterilmiş ya da hiç kurulmamış olabilir.
    }
  },
};
