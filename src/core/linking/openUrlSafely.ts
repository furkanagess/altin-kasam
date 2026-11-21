import { appAlert } from '@/src/core/dialog/appAlert';
import { Linking } from 'react-native';

/**
 * Adresi sistemde açar ve asla reddetmez. `Linking.openURL` mağaza, mail ya da tarayıcı uygulaması
 * yoksa reddeder; `void Linking.openURL(...)` bu reddi yakalamadığı için kullanıcı hiçbir tepki
 * görmüyordu. Açılamazsa (`silent` değilse) kısa bir uyarı gösterilir; sonuç `true`/`false` döner.
 */
export async function openUrlSafely(url: string | undefined | null, options?: { silent?: boolean }): Promise<boolean> {
  if (!url) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    if (!options?.silent) appAlert('Bağlantı açılamadı', 'Bu bağlantıyı açabilecek bir uygulama bulunamadı.');
    return false;
  }
}
