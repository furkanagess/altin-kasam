import { Platform, TurboModuleRegistry } from 'react-native';

type MessagingModule = typeof import('@react-native-firebase/messaging');

/**
 * Firebase Cloud Messaging (yalnızca iOS). Firebase konsolundan (Messaging kampanyası, "Test mesajı
 * gönder") ya da Admin SDK ile gönderilen bildirimlerin iOS'ta gelmesini sağlar.
 *
 * Android'de `expo-notifications` zaten FCM kullandığından bu paket orada bağlanmaz
 * (`react-native.config.js`). iOS'ta SDK yüklendiğinde APNs kaydını ve FCM token'ını kendisi alır;
 * bildirim izni Expo üzerinden istenir (aynı iOS izni). Gösterim ve dokununca yönlendirme
 * `notificationsDatasource` içinde Expo üzerinden işlenir; RNFB bildirimleri Expo'ya iletir.
 *
 * Yerel modül yalnızca bu paketi içeren yeni bir native build'de vardır; yoksa çağrılar atlanır.
 */
let mod: MessagingModule | null | undefined;

function load(): MessagingModule | null {
  if (mod !== undefined) return mod;
  if (Platform.OS !== 'ios') return (mod = null);
  if (!TurboModuleRegistry.get('NativeRNFBTurboApp')) return (mod = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m: MessagingModule = require('@react-native-firebase/messaging');
    m.getMessaging(); // Yerel modül yoksa burada hata verir.
    mod = m;
  } catch {
    mod = null;
  }
  return mod;
}

export const fcmDatasource = {
  isAvailable(): boolean {
    return load() !== null;
  },

  /**
   * Cihazın FCM token'ı (Firebase konsolunda "Test mesajı gönder" için). Bildirim izni yoksa ya da
   * APNs kaydı henüz tamamlanmadıysa `null`.
   */
  async getToken(): Promise<string | null> {
    const m = load();
    if (!m) return null;
    try {
      const messaging = m.getMessaging();
      if (!m.isDeviceRegisteredForRemoteMessages(messaging)) await m.registerDeviceForRemoteMessages(messaging);
      return await m.getToken(messaging);
    } catch {
      return null;
    }
  },
};
