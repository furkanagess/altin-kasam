import { PREMIUM_FEATURE_ICONS, PREMIUM_FEATURES, type PremiumFeatureId } from '@/src/core/constants/premium';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { AppText } from '@/src/widgets/atoms/AppText';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

type Feature = (typeof PREMIUM_FEATURES)[number];

/**
 * Üç şerit: ilk ikisi tüm özellikleri birer kez gösterir, üçüncüsü en çok satın aldıranları tekrar eder.
 * Şeritler ters yönlerde akar, böylece aynı kart yan yana gelmez.
 */
const ROWS: PremiumFeatureId[][] = [
  ['weekly', 'alarms', 'calendar'],
  ['insight', 'widget', 'currencies', 'vaultExport'],
  ['alarms', 'calendar', 'weekly', 'insight'],
];
/** Şeritlerin akış hızı (dp/sn); hafifçe farklı hızlar daha canlı görünür. */
const SPEEDS = [26, 22, 30];
const GAP = 10;

const byId = (id: PremiumFeatureId) => PREMIUM_FEATURES.find((f) => f.id === id) as Feature;

function FeatureCard({ feature }: { feature: Feature }) {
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
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {feature.pitch}
        </AppText>
      </View>
    </View>
  );
}

/**
 * Sonsuz akan tek şerit: kartlar iki kez dizilir, ilk kopyanın genişliği kadar kayınca başa sarar ve
 * dikiş görünmez. `reverse` sağa akar. Hareket azaltma açıksa şerit sabit durur.
 */
function MarqueeRow({ ids, speed, reverse }: { ids: PremiumFeatureId[]; speed: number; reverse?: boolean }) {
  const styles = useStyles();
  const reduce = useReducedMotion();
  const [span, setSpan] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (!span || reduce) return;
    const from = reverse ? -span : 0;
    const to = reverse ? 0 : -span;
    x.set(from);
    x.set(withRepeat(withTiming(to, { duration: (span / speed) * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [span, speed, reverse, reduce, x]);

  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const features = ids.map(byId);

  return (
    <Animated.View style={[styles.track, moving]}>
      {/* Ölçülen kopya: genişliği bir tam turun mesafesidir (sondaki boşluk dahil). */}
      <View style={styles.set} onLayout={(e) => setSpan(e.nativeEvent.layout.width)}>
        {features.map((f) => (
          <FeatureCard key={f.id} feature={f} />
        ))}
      </View>
      <View style={styles.set}>
        {features.map((f) => (
          <FeatureCard key={f.id} feature={f} />
        ))}
      </View>
    </Animated.View>
  );
}

/**
 * Pro özellikleri: üstte bölüm başlığı, altında ters yönlerde akan üç yatay kart şeridi.
 * Ekran okuyucuya tüm özellikler tek bir etiketle, tekrarsız okunur.
 */
export function PaywallFeatureMarquee() {
  const styles = useStyles();
  const label = PREMIUM_FEATURES.map((f) => `${f.headline}: ${f.pitch}`).join('. ');
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <AppText variant="caption" style={styles.eyebrow}>
          PRO İLE AÇILANLAR
        </AppText>
        <AppText variant="bodyStrong" style={styles.heading}>
          Altını daha akıllı takip et
        </AppText>
      </View>
      <View style={styles.stage} accessible accessibilityLabel={`Pro özellikleri. ${label}`}>
        <View style={styles.rows} importantForAccessibility="no-hide-descendants">
          {ROWS.map((ids, i) => (
            <MarqueeRow key={ids.join()} ids={ids} speed={SPEEDS[i]} reverse={i % 2 === 1} />
          ))}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: paddings.sm },
  header: { alignItems: 'center', gap: 2 },
  eyebrow: { color: colors.brand.goldDeep, fontWeight: '800', letterSpacing: 1.4 },
  heading: { fontSize: 19, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  // Eğik şeritlerin köşeleri ekranın kenarından taşar; sahne kırpar, yatayda ekranın tamamını kaplar.
  // Şeritler ekranın iki kenarına kadar uzanır; taşan kartları sahne kırpar.
  stage: { marginHorizontal: -paddings.screen, overflow: 'hidden', paddingVertical: paddings.xs },
  rows: { gap: GAP },
  track: { flexDirection: 'row' },
  set: { flexDirection: 'row', gap: GAP, paddingRight: GAP },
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
    maxWidth: 340,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.goldBadge,
  },
  copy: { flexShrink: 1, gap: 1 },
  headline: { fontSize: 14, lineHeight: 19 },
}));
