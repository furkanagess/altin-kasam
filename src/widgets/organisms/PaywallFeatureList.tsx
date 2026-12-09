import {
  PAYWALL_FEATURED_IDS,
  PREMIUM_FEATURE_ICONS,
  PREMIUM_FEATURES,
} from '@/src/core/constants/premium';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { AppText } from '@/src/widgets/atoms/AppText';
import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type Feature = (typeof PREMIUM_FEATURES)[number];

/** Öne çıkanlar `PAYWALL_FEATURED_IDS` sırasıyla; listede olmayan kimlik atlanır. */
const FEATURED: Feature[] = PAYWALL_FEATURED_IDS.flatMap((id) => PREMIUM_FEATURES.filter((f) => f.id === id));
/** Paywall'da görünmeyen özellik sayısı: listeden hesaplanır, özellik eklenince kendiliğinden artar. */
const MORE_COUNT = PREMIUM_FEATURES.length - FEATURED.length;

function FeatureRow({ feature }: { feature: Feature }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.card}>
      <View style={styles.icon}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Path
            d={PREMIUM_FEATURE_ICONS[feature.id]}
            stroke={colors.brand.goldDeep}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <View style={styles.copy}>
        <AppText variant="bodyStrong" numberOfLines={1} style={styles.headline}>
          {feature.headline}
        </AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={2}>
          {feature.pitch}
        </AppText>
      </View>
    </View>
  );
}

/**
 * Paywall'daki Pro özellikleri: en önemli birkaç özellik alt alta, altında kalanları tüm özellikler
 * ekranında açan "+ X özellik daha" bağlantısı.
 */
export function PaywallFeatureList({ onShowAll }: { onShowAll: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      {FEATURED.map((f) => (
        <FeatureRow key={f.id} feature={f} />
      ))}
      {MORE_COUNT > 0 ? (
        <Pressable
          onPress={onShowAll}
          hitSlop={8}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${MORE_COUNT} Pro özelliği daha. Tüm özellikleri gör`}
        >
          <AppText variant="bodyStrong" tone="gold" style={styles.moreText}>
            {`+ ${MORE_COUNT} özellik daha`}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: paddings.xs },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.goldBadge,
  },
  copy: { flex: 1, gap: 1 },
  headline: { fontSize: 14, lineHeight: 19 },
  more: { alignSelf: 'center', paddingVertical: paddings.xxs, paddingHorizontal: paddings.sm },
  moreText: { fontSize: 14 },
  pressed: { opacity: 0.6 },
}));
