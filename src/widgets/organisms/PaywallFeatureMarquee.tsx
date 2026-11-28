import { PREMIUM_FEATURE_ICONS, PREMIUM_FEATURES, type PremiumFeatureId } from '@/src/core/constants/premium';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { AppText } from '@/src/widgets/atoms/AppText';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDecay,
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
 * dikiş görünmez. `reverse` sağa akar. Parmakla sağa sola kaydırılabilir; bırakınca hızıyla süzülür,
 * sonra kendi akışına devam eder. Hareket azaltma açıksa şerit kendiliğinden akmaz, yalnızca elle kayar.
 */
function MarqueeRow({ ids, speed, reverse }: { ids: PremiumFeatureId[]; speed: number; reverse?: boolean }) {
  const styles = useStyles();
  const reduce = useReducedMotion();
  const [span, setSpan] = useState(0);
  const spanSv = useSharedValue(0);
  /** Sarılmamış konum; ekrana `span` ile modlanarak yansır. */
  const x = useSharedValue(0);
  /** Parmak şeritteyken ya da bırakıştan sonraki süzülme sürerken otomatik akış durur. */
  const held = useSharedValue(false);
  const dragStart = useSharedValue(0);
  /** Son sürükleme hızı (dp/sn); bırakınca süzülmeyi başlatır. */
  const velocity = useSharedValue(0);
  const lastMoveAt = useSharedValue(0);

  useEffect(() => {
    spanSv.set(span);
  }, [span, spanSv]);

  const step = (reverse ? 1 : -1) * speed;
  useFrameCallback((frame) => {
    if (reduce || held.get() || !spanSv.get()) return;
    const dt = Math.min(frame.timeSincePreviousFrame ?? 16, 64) / 1000;
    x.set(x.get() + step * dt);
  });

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onBegin: () => {
      'worklet';
      cancelAnimation(x);
      held.set(true);
      dragStart.set(x.get());
      velocity.set(0);
    },
    onUpdate: (e) => {
      'worklet';
      x.set(dragStart.get() + e.translationX);
      velocity.set(e.velocityX);
      lastMoveAt.set(Date.now());
    },
    onFinalize: () => {
      'worklet';
      // Parmak durup bir süre bekledikten sonra kalkarsa son hız bayattır; süzülme olmaz.
      // Dokunup çekmeden bırakınca da hız 0'dır; akış hemen kaldığı yerden sürer.
      const fresh = Date.now() - lastMoveAt.get() < 80;
      x.set(
        withDecay({ velocity: fresh ? velocity.get() : 0, deceleration: 0.997 }, () => {
          held.set(false);
        }),
      );
    },
  });

  const moving = useAnimatedStyle(() => {
    const s = spanSv.get();
    if (!s) return { transform: [{ translateX: 0 }] };
    // x artınca şerit sağa gider (parmakla aynı yön); sonuç hep [-s, 0) aralığında kalır.
    const wrapped = ((x.get() % s) + s) % s; // [0, s)
    return { transform: [{ translateX: wrapped - s }] };
  });
  const features = ids.map(byId);

  return (
    <GestureDetector gesture={pan}>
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
    </GestureDetector>
  );
}

/**
 * Pro özellikleri: ters yönlerde akan, elle de kaydırılabilen üç yatay kart şeridi. Kartlar bir yere yönlendirmez.
 * Ekran okuyucuya tüm özellikler tek bir etiketle, tekrarsız okunur.
 */
export function PaywallFeatureMarquee() {
  const styles = useStyles();
  const label = PREMIUM_FEATURES.map((f) => `${f.headline}: ${f.pitch}`).join('. ');
  return (
    <View style={styles.root}>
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
