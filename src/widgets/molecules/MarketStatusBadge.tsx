import { makeStyles, radii, useTheme } from '@/src/core/theme';
import { isMarketClosed } from '@/src/utils/marketHours';
import { AppText } from '@/src/widgets/atoms/AppText';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

/** Durum dakikada bir yeniden hesaplanır; açılış/kapanış anı en geç bir dakika gecikir. */
const CHECK_INTERVAL_MS = 60_000;

/** Piyasanın şu an açık mı kapalı mı olduğu (`isMarketClosed` kuralı); dakikada bir güncellenir. */
export function useMarketOpen(): boolean {
  const [open, setOpen] = useState(() => !isMarketClosed());
  useEffect(() => {
    const id = setInterval(() => setOpen(!isMarketClosed()), CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);
  return open;
}

/**
 * Piyasa başlığının yanındaki rozet: yeşil noktalı "Açık" ya da gri noktalı "Kapalı".
 * Kapalı piyasa: cumartesi ve pazar 22:00'a kadar (İstanbul); bu sürede fiyatlar değişmez.
 */
export function MarketStatusBadge() {
  const styles = useStyles();
  const { colors } = useTheme();
  const open = useMarketOpen();
  const color = open ? colors.semantic.up : colors.text.tertiary;
  return (
    <View
      style={[styles.badge, { backgroundColor: open ? colors.semantic.upSoft : colors.surface.muted }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={open ? 'Piyasa açık' : 'Piyasa kapalı, fiyatlar hafta sonu değişmez'}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" style={[styles.text, { color }]}>
        {open ? 'Açık' : 'Kapalı'}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  text: { fontWeight: '700' },
}));
