import { makeStyles, useTheme } from '@/src/core/theme';
import { formatPriceUpdateTime } from '@/src/utils/format';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { useNetworkStatus } from '@/src/viewmodels/network/useNetworkStatus';
import { AppText } from '@/src/widgets/atoms/AppText';
import { ClockIcon } from '@/src/widgets/atoms/ClockIcon';
import React, { memo } from 'react';
import { View } from 'react-native';

type Props = {
  /** Verilmezse son piyasa verisinin geliş zamanı kullanılır. */
  timestamp?: number;
  /**
   * `timestamp` piyasa akışından gelen bir birimin saatiyse true: çevrimdışıyken ya da son yenileme
   * başarısızken bu saat de uyarı rengine döner. Başka kaynaktan gelen saatlerde (ör. alarm) false.
   */
  market?: boolean;
};

/**
 * Fiyat bilgisinin son geliş saati: saat ikonu + "16:45:22" (bugün değilse "6 Ara 23:59").
 * Veri yoksa hiçbir şey çizmez. Fiyat güncel değilse (çevrimdışı ya da son yenileme başarısız)
 * uyarı rengine döner.
 */
export function PriceTimestamp({ timestamp, market }: Props) {
  const { snapshot } = useMarketViewModel();
  const { isOffline } = useNetworkStatus();
  const at = timestamp ?? snapshot?.updatedAt;
  if (!at) return null;
  const stale = (timestamp === undefined || !!market) && (isOffline || !!snapshot?.stale);
  return <PriceTimeLabel timestamp={at} stale={stale} />;
}

type LabelProps = {
  timestamp: number;
  /** Uyarı rengi: fiyat güncel değil. */
  stale?: boolean;
  /** Küçük ikon ve yazı; liste satırında fiyatın altında. */
  compact?: boolean;
};

/**
 * Bağlama abone olmayan saat etiketi: memo'lu liste satırlarında fiyat tikleri yalnızca kendi
 * satırını yeniden çizdirsin diye `PriceTimestamp`'tan ayrı.
 */
export const PriceTimeLabel = memo(function PriceTimeLabel({ timestamp, stale, compact }: LabelProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const text = formatPriceUpdateTime(timestamp);
  const color = stale ? colors.semantic.warning : colors.text.tertiary;
  return (
    <View
      style={[styles.row, compact && styles.rowCompact]}
      accessible
      accessibilityLabel={stale ? `Fiyat güncel değil, son güncelleme ${text}` : `Son güncelleme ${text}`}
    >
      <ClockIcon color={color} size={compact ? 11 : 14} />
      <AppText variant="caption" tone="tertiary" style={[styles.text, compact && styles.textCompact, stale && { color }]}>
        {text}
      </AppText>
    </View>
  );
});

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowCompact: { gap: 3, justifyContent: 'flex-end' },
  text: { fontVariant: ['tabular-nums'] },
  textCompact: { fontSize: 11, lineHeight: 14 },
}));
