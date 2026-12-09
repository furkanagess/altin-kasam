import type { VaultWidgetProps } from '@/src/domain/models';

/**
 * Web ve tip denetimi için yer tutucu; asıl widget'lar `VaultWidget.ios.tsx` ve
 * `VaultWidget.android.tsx` dosyalarındadır. Web'de ana ekran widget'ı yoktur.
 */
const VaultWidget: { updateSnapshot(props: VaultWidgetProps): void } | null = null;

export default VaultWidget;
