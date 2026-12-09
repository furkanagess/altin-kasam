import { makeStyles, paddings, useTheme } from '@/src/core/theme';
import { AppText } from '@/src/widgets/atoms/AppText';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  type SharedValue,
  type WithSpringConfig,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

/**
 * Onboarding'in hareketli yapı taşları. Hepsi tek bir `progress` (0 → sayfa sayısı − 1, ondalıklı) değerinden
 * beslenir: parmak sürükledikçe bu değer akar, böylece kartlar, yazılar, ışıma ve gösterge kare kare
 * birlikte hareket eder; "sayfa değişti, sonra animasyon oynadı" hissi yoktur.
 */

/** Kartların yerine oturduğu yay: hafif esner ama salınmaz. */
export const DECK_SPRING: WithSpringConfig = { damping: 20, stiffness: 190, mass: 0.9 };

const clamp01 = (v: number) => {
  'worklet';
  return Math.min(1, Math.max(0, v));
};

/** Arkada bekleyen kartın her kademede ne kadar görüneceği (dp). */
export const DECK_PEEK = 11;
const DECK_SHRINK = 0.05;
const CARD_RADIUS = 32;

/**
 * Destedeki tek kart. Öndeki kart parmağı izler: sola çekildikçe dönerek, hafifçe eğilip düşerek uçar.
 * Arkadakiler küçülmüş ve kararmış halde üst kenardan görünür; öndeki gittikçe büyüyüp aydınlanarak öne gelir.
 * Kartlar ters sırada çizilir (ilk kart en üstte), o yüzden zIndex gerekmez.
 */
export function DeckCard({
  index,
  progress,
  cardWidth,
  cardHeight,
  reduce,
  children,
}: {
  index: number;
  progress: SharedValue<number>;
  cardWidth: number;
  cardHeight: number;
  reduce: boolean;
  children: React.ReactNode;
}) {
  const lift = (cardHeight * DECK_SHRINK) / 2 + DECK_PEEK;
  const cardStyle = useAnimatedStyle(() => {
    const d = index - progress.get();
    if (reduce) return { opacity: clamp01(1 - Math.abs(d) * 1.5), transform: [] };
    if (d < 0) {
      // Giden kart: sola uçar, döner, sayfa çevirir gibi derinlemesine yatar.
      const t = Math.min(-d, 1.3);
      return {
        opacity: 1 - clamp01((t - 0.45) / 0.55),
        transform: [
          { perspective: 900 },
          { translateX: -t * (cardWidth + 70) },
          { translateY: t * t * 36 },
          { rotateZ: `${-t * 11}deg` },
          { rotateY: `${t * 24}deg` },
          { scale: 1 - t * 0.06 },
        ],
      };
    }
    const t = Math.min(d, 3);
    return {
      opacity: t <= 2 ? 1 : 3 - t,
      transform: [
        { perspective: 900 },
        { translateY: -t * lift },
        { scale: 1 - t * DECK_SHRINK },
      ],
    };
  });
  // Arkadaki kartları karartan perde; kart öne geldikçe kalkar.
  const dimStyle = useAnimatedStyle(() => {
    const d = index - progress.get();
    return { opacity: d <= 0 ? 0 : Math.min(d, 1) * 0.62 };
  });
  return (
    <Animated.View style={[deckStyles.card, { width: cardWidth, height: cardHeight }, cardStyle]}>
      {children}
      <Animated.View pointerEvents="none" style={[deckStyles.dim, dimStyle]} />
    </Animated.View>
  );
}

const deckStyles = StyleSheet.create({
  card: { position: 'absolute', top: 0, left: 0, borderRadius: CARD_RADIUS },
  dim: { ...StyleSheet.absoluteFill, borderRadius: CARD_RADIUS, backgroundColor: '#000' },
});

/**
 * Her sayfanın kendi renginde, destenin arkasında yanan yumuşak ışıma. Sayfalar arasında geçerken bir renk
 * sönüp diğeri yanar, ışıma da kartlardan daha yavaş kayar (derinlik hissi).
 */
export function PageGlow({
  index,
  progress,
  color,
  size,
  strength,
}: {
  index: number;
  progress: SharedValue<number>;
  color: string;
  size: number;
  strength: number;
}) {
  const style = useAnimatedStyle(() => {
    const d = index - progress.get();
    return {
      opacity: clamp01(1 - Math.abs(d)) * strength,
      transform: [{ translateX: d * size * 0.35 }, { scale: 1 - Math.min(Math.abs(d), 1) * 0.25 }],
    };
  });
  const id = `onbGlow${index}`;
  return (
    <Animated.View pointerEvents="none" style={[glowStyles.glow, { width: size, height: size, marginLeft: -size / 2 }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity="0.9" />
            <Stop offset="0.45" stopColor={color} stopOpacity="0.35" />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const glowStyles = StyleSheet.create({
  glow: { position: 'absolute', left: '50%', top: 0 },
});

/**
 * Sayfanın yazısı. Tüm sayfaların yazıları üst üste durur; her katman farklı hızda kayar (etiket yavaş,
 * başlık orta, açıklama hızlı), böylece geçişte yazı katman katman ayrılıp yerine oturur.
 */
export function PageCopy({
  index,
  count,
  progress,
  kicker,
  title,
  body,
  reduce,
}: {
  index: number;
  count: number;
  progress: SharedValue<number>;
  kicker: string;
  title: string;
  body: string;
  reduce: boolean;
}) {
  const styles = useStyles();
  const layer = (shift: number, fade: number) => {
    'worklet';
    const d = index - progress.get();
    return { opacity: clamp01(1 - Math.abs(d) * fade), transform: [{ translateX: reduce ? 0 : d * shift }] };
  };
  const kickerStyle = useAnimatedStyle(() => layer(36, 2.2));
  const titleStyle = useAnimatedStyle(() => layer(80, 1.9));
  const bodyStyle = useAnimatedStyle(() => layer(140, 1.7));
  return (
    <View style={styles.copyLayer} pointerEvents="none">
      <Animated.View style={[styles.kicker, kickerStyle]}>
        <AppText variant="caption" style={styles.kickerNum}>
          {`${String(index + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`}
        </AppText>
        <View style={styles.kickerDot} />
        <AppText variant="caption" style={styles.kickerText}>
          {kicker}
        </AppText>
      </Animated.View>
      <Animated.View style={[styles.titleBox, titleStyle]}>
        <AppText variant="h1" style={styles.center}>
          {title}
        </AppText>
      </Animated.View>
      <Animated.View style={bodyStyle}>
        <AppText tone="secondary" style={styles.center}>
          {body}
        </AppText>
      </Animated.View>
    </View>
  );
}

/** Akışkan sayfa göstergesi: aktif nokta parmakla birlikte uzayıp altın rengine döner, bir sonrakine akar. */
export function PageIndicator({ count, progress }: { count: number; progress: SharedValue<number> }) {
  const styles = useStyles();
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, i) => (
        <IndicatorDot key={i} index={i} progress={progress} />
      ))}
    </View>
  );
}

function IndicatorDot({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const idle = colors.border.strong;
  const active = colors.brand.gold;
  const style = useAnimatedStyle(() => {
    const k = clamp01(1 - Math.abs(index - progress.get()));
    return { width: 8 + k * 22, backgroundColor: interpolateColor(k, [0, 1], [idle, active]) };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const RING = 66;
const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Yuvarlak ilerle butonu; çevresindeki halka akış ilerledikçe dolar. Son sayfaya yaklaşırken halka söner,
 * buton parmağın konumuna göre genişleyip etikete ("Başlayalım") dönüşür.
 */
export function NextButton({
  progress,
  count,
  finalLabel,
  onPress,
  disabled,
}: {
  progress: SharedValue<number>;
  count: number;
  finalLabel: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const finalWidth = Math.max(150, finalLabel.length * 11 + 76);
  const last = count - 1;
  const containerStyle = useAnimatedStyle(() => {
    const t = clamp01(progress.get() - (last - 1));
    return { width: RING + t * (finalWidth - RING) };
  });
  const ringStyle = useAnimatedStyle(() => ({ opacity: 1 - clamp01((progress.get() - (last - 1)) * 1.6) }));
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_C * (1 - clamp01((progress.get() + 1) / count)),
  }));
  const labelStyle = useAnimatedStyle(() => {
    const t = clamp01(progress.get() - (last - 1));
    return { opacity: clamp01((t - 0.35) / 0.65), width: t * (finalWidth - RING - 6) };
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Devam et"
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Animated.View style={[styles.nextWrap, containerStyle]}>
        <Animated.View style={[styles.ring, ringStyle]}>
          <Svg width={RING} height={RING} style={styles.ringSvg}>
            <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={colors.border.strong} strokeWidth={2.5} fill="none" />
            <AnimatedCircle
              cx={RING / 2}
              cy={RING / 2}
              r={RING_R}
              stroke={colors.brand.gold}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeDasharray={RING_C}
              fill="none"
              animatedProps={ringProps}
            />
          </Svg>
        </Animated.View>
        <View style={[styles.nextBtn, { backgroundColor: colors.brand.gold }]}>
          <Animated.View style={[styles.nextLabelBox, labelStyle]}>
            <AppText variant="bodyStrong" numberOfLines={1} style={{ color: colors.text.onGold }}>
              {finalLabel}
            </AppText>
          </Animated.View>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
            <Path d="M5 12h13M13 6l6 6-6 6" stroke={colors.text.onGold} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  copyLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', gap: paddings.sm },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kickerNum: { color: colors.text.tertiary, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: 0.6 },
  kickerDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.brand.gold },
  kickerText: { color: colors.brand.gold, fontWeight: '800', letterSpacing: 1.2 },
  titleBox: { minHeight: 64, justifyContent: 'center' },
  center: { textAlign: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
  nextWrap: { height: RING, justifyContent: 'center', alignItems: 'flex-end' },
  ring: { position: 'absolute', right: 0, top: 0, width: RING, height: RING },
  ringSvg: { transform: [{ rotate: '-90deg' }] },
  nextBtn: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: 6,
    bottom: 6,
    borderRadius: (RING - 12) / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  nextLabelBox: { overflow: 'hidden', alignItems: 'center' },
}));
