import type { HomeWidgetProps, VaultWidgetProps } from '@/src/domain/models';

type WidgetHandle<P> = { updateSnapshot(props: P): void };

let priceHandle: WidgetHandle<HomeWidgetProps> | null | undefined;
let vaultHandle: WidgetHandle<VaultWidgetProps> | null | undefined;

/**
 * `expo-widgets` içe aktarıldığı anda native modülü ister; Expo Go'da bu modül yoktur.
 * Modüller ilk kullanımda yüklenir; yüklenemezse widget sessizce devre dışı kalır.
 */
function loadPrice(): WidgetHandle<HomeWidgetProps> | null {
  if (priceHandle !== undefined) return priceHandle;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    priceHandle = (require('@/src/homeWidgets/PriceWidget').default as WidgetHandle<HomeWidgetProps> | null) ?? null;
  } catch {
    priceHandle = null;
  }
  return priceHandle;
}

function loadVault(): WidgetHandle<VaultWidgetProps> | null {
  if (vaultHandle !== undefined) return vaultHandle;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    vaultHandle = (require('@/src/homeWidgets/VaultWidget').default as WidgetHandle<VaultWidgetProps> | null) ?? null;
  } catch {
    vaultHandle = null;
  }
  return vaultHandle;
}

export const homeWidgetDatasource = {
  /** Development build'de iOS/Android; Expo Go ve web'de `false`. */
  isAvailable(): boolean {
    return loadPrice() !== null;
  },
  update(props: HomeWidgetProps): void {
    try {
      loadPrice()?.updateSnapshot(props);
    } catch {
      // Widget eklenmemişse ya da sistem güncellemeyi reddederse uygulama etkilenmez.
    }
  },
  updateVault(props: VaultWidgetProps): void {
    try {
      loadVault()?.updateSnapshot(props);
    } catch {
      // Kasa widget'ı eklenmemişse ya da sistem reddederse uygulama etkilenmez.
    }
  },
};
