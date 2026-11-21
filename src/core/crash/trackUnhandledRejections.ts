import { crashDatasource } from '@/src/data/datasources/crashDatasource';
import { Platform } from 'react-native';

type HermesTracker = {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, error: unknown) => void;
    onHandled?: (id: number) => void;
  }) => void;
  hasPromise?: () => boolean;
};

/** Aynı hata akın etmesin: oturum başına en fazla bu kadar farklı ret raporlanır. */
const MAX_REPORTS = 25;

/**
 * Yakalanmamış Promise retlerini Crashlytics'e (çökmeyen hata olarak) bildirir.
 *
 * Hermes'te React Native rejection tracker'ı yalnızca `__DEV__`'de kurar; Crashlytics'in kendi
 * tracker'ı ise yalnızca `promise` polyfill'ini yamar, Hermes'in yerleşik Promise'ine dokunmaz.
 * Sonuç: release'de sessiz kalan hatalar (yükleniyor takılır, buton tepki vermez) hiç görünmüyordu.
 * Geliştirmede RN'in kendi uyarısı (LogBox) bozulmasın diye yalnızca release'de kurulur.
 */
export function trackUnhandledRejections(): void {
  if (__DEV__ || Platform.OS === 'web') return;
  const hermes = (globalThis as { HermesInternal?: HermesTracker }).HermesInternal;
  if (!hermes?.hasPromise?.() || !hermes.enablePromiseRejectionTracker) return;
  const seen = new Set<string>();
  try {
    hermes.enablePromiseRejectionTracker({
      allRejections: true,
      onUnhandled: (_id, error) => {
        const key = error instanceof Error ? `${error.name}:${error.message}` : String(error);
        if (seen.has(key) || seen.size >= MAX_REPORTS) return;
        seen.add(key);
        crashDatasource.recordError(error, 'unhandled_rejection');
      },
    });
  } catch {
    // Takip kurulamazsa uygulama etkilenmez.
  }
}
