import { makeStyles, paddings } from '@/src/core/theme';
import { AppButton } from '@/src/widgets/atoms/AppButton';
import { AppText } from '@/src/widgets/atoms/AppText';
import { BangleArt, CoinArt, GoldBarArt } from '@/src/widgets/atoms/BullionArt';
import { AlarmScene, EventsScene, LivePriceScene, SavingsScene } from '@/src/widgets/organisms/OnboardingScenes';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
  type WithSpringConfig,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

/**
 * V2 onboarding (V2_GUNCELLEME §7): kart yok. Ortada sayfanın sahnesi (canlı fiyat, birikim grafiği, hedef alarmı +
 * bildirim, altını etkileyen olaylar); altın ve gümüş nesneler bir yörüngede döner, grafik sahnelerinde kenara açılıp
 * yer açar. Parmak sürükledikçe tek `progress` değeri akar; yörüngenin biçimi ve sahneler kare kare dönüşür, yazılar
 * farklı hızda kayar. Altta Geri + Devam; son sayfada Devam birincil eyleme (`startLabel`) dönüşür.
 * Bildirim izni burada istenmez, Pro tanıtımı da yok.
 */

type Page = { key: string; title: string; body: string };

const PAGES: readonly Page[] = [
  {
    key: 'price',
    title: '7/24 Canlı Altın Fiyatları',
    body: 'Gram, çeyrek, cumhuriyet ve gümüş fiyatları anlık güncellenir.',
  },
  {
    key: 'savings',
    title: 'Birikimini adım adım takip et',
    body: 'Aldığın altını ekle; değerini, kâr-zararını ve büyümesini grafikte izle.',
  },
  {
    key: 'alarm',
    title: 'Hedef fiyata gelince haber veririz',
    body: 'Hedefini yaz, gerisini biz izleriz. Fiyat oraya ulaşınca uygulama kapalıyken bile bildirim gelir.',
  },
  {
    key: 'events',
    title: 'Altını etkileyen olayları açıklıyoruz',
    body: 'Faiz, enflasyon ve istihdam verilerinin altına etkisini sade dille anlatırız.',
  },
];
const LAST = PAGES.length - 1;
const STEPS = PAGES.map((_, i) => i);

/** Sayfaya otururken hafif esneyen, salınmayan yay. */
const SETTLE: WithSpringConfig = { damping: 22, stiffness: 170, mass: 1 };

type ItemKind = 'coin' | 'bar' | 'silver' | 'bangle';
const ITEMS: readonly ItemKind[] = ['coin', 'bar', 'silver', 'coin', 'bangle', 'bar', 'coin', 'silver'];
const N = ITEMS.length;
const TAU = Math.PI * 2;

/**
 * Her sayfada yörüngenin biçimi. `r` sahne yarıçapına oran, `tilt` dikey basıklık (1 = tam daire),
 * `speed` rad/sn, `alpha` görünürlük, `spread` nesnelerin açısal dizilişi (sayfa değişince nesneler yer değiştirir).
 * Grafik sahnelerinde nesneler dışarı açılıp söner, sahneye yer açar.
 */
const ORBITS = [
  // Fiyat: geniş, yatık bir halka; nesneler eşit aralıklı, fiyatın çevresinde döner.
  {
    r: 0.98,
    tilt: 0.82,
    speed: 0.32,
    alpha: 1,
    depth: 1,
    spread: (i: number) => (i / N) * TAU,
  },
  {
    r: 1.35,
    tilt: 0.3,
    speed: 0.2,
    alpha: 0,
    depth: 1,
    spread: (i: number) => (i / N) * TAU + 0.4,
  },
  {
    r: 1.4,
    tilt: 1,
    speed: 0.3,
    alpha: 0,
    depth: 0.35,
    spread: (i: number) => (((i * 3) % N) / N) * TAU,
  },
  {
    r: 1.35,
    tilt: 0.3,
    speed: 0.2,
    alpha: 0,
    depth: 1,
    spread: (i: number) => (i / N) * TAU,
  },
] as const;
const RINGS = ORBITS.map((o) => o.r);
const TILTS = ORBITS.map((o) => o.tilt);
const SPEEDS = ORBITS.map((o) => o.speed);
const ALPHAS = ORBITS.map((o) => o.alpha);
const DEPTHS = ORBITS.map((o) => o.depth);

const clamp01 = (v: number) => {
  'worklet';
  return Math.min(1, Math.max(0, v));
};

const haptic = (kind: 'select' | 'impact') => {
  if (Platform.OS === 'web') return;
  void (kind === 'select' ? Haptics.selectionAsync() : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)).catch(
    () => {},
  );
};

type Props = {
  /** Canlı gram fiyatı (alış). */
  gramPrice?: number;
  /** Fiyatın güncellendiği an (ms). */
  priceTime?: number;
  /** Canlı fiyat sayfası açıkken 10 sn'de bir çağrılır (fiyatı yenilemek için). */
  onLiveTick?: () => void;
  /** "Atla". */
  onSkip: () => void;
  /** Son sayfadaki birincil eylem. */
  onStart: () => void;
  startLabel?: string;
  /** Kullanıcı yeni bir adıma geçtiğinde (analitik için). */
  onStepChange?: (step: number) => void;
};

export function OnboardingOrbit({
  gramPrice,
  priceTime,
  onLiveTick,
  onSkip,
  onStart,
  startLabel = 'Başlayalım',
  onStepChange,
}: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const stageMin = Math.min(stage.w, stage.h);
  const [step, setStep] = useState(0);

  const progress = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const velocity = useSharedValue(0);
  /** Yörüngenin dönüş açısı; hız sayfaya göre değişir, açı sıçramadan birikir. */
  const phase = useSharedValue(0);
  const held = useSharedValue(false);
  const targetRef = useRef(0);

  const pageW = Math.max(width, 1);

  useFrameCallback((frame) => {
    if (reduce) return;
    const dt = Math.min(frame.timeSincePreviousFrame ?? 16, 64) / 1000;
    // Parmak sahnedeyken dönüş yavaşlar, bırakınca yeniden hızlanır.
    const speed = Math.max(0.08, interpolate(progress.get(), STEPS, SPEEDS, 'clamp')) * (held.get() ? 0.35 : 1);
    phase.set((phase.get() + speed * dt) % TAU);
  });

  const onStep = useCallback((next: number) => {
    setStep(next);
    haptic('select');
    onStepChange?.(next);
    AccessibilityInfo.announceForAccessibility(`${next + 1}. adım, ${PAGES.length} adımdan. ${PAGES[next].title}`);
  }, [onStepChange]);

  useAnimatedReaction(
    () => Math.min(LAST, Math.max(0, Math.round(progress.get()))),
    (cur, prev) => {
      if (prev !== null && cur !== prev) scheduleOnRN(onStep, cur);
    },
  );

  // Canlı fiyat sayfasındayken fiyat daha sık yenilenir; sayfadan çıkınca durur.
  useEffect(() => {
    if (step !== 0 || !onLiveTick) return;
    const id = setInterval(onLiveTick, 10_000);
    return () => clearInterval(id);
  }, [step, onLiveTick]);

  const syncTarget = useCallback((next: number) => {
    targetRef.current = next;
  }, []);

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-14, 14],
    onBegin: () => {
      'worklet';
      held.set(true);
      cancelAnimation(progress);
      dragStart.set(progress.get());
      velocity.set(0);
    },
    onUpdate: (e) => {
      'worklet';
      let p = dragStart.get() - e.translationX / pageW;
      // Uçlarda lastik direnci.
      if (p < 0) p *= 0.25;
      else if (p > LAST) p = LAST + (p - LAST) * 0.25;
      progress.set(p);
      velocity.set(e.velocityX);
    },
    onFinalize: () => {
      'worklet';
      held.set(false);
      const base = Math.round(dragStart.get());
      const v = -velocity.get() / pageW;
      let next = Math.round(progress.get() + v * 0.22);
      next = Math.min(base + 1, Math.max(base - 1, next));
      next = Math.min(LAST, Math.max(0, next));
      scheduleOnRN(syncTarget, next);
      progress.set(reduce ? withTiming(next, { duration: 220 }) : withSpring(next, { ...SETTLE, velocity: v }));
    },
  });

  const goTo = (next: number) => {
    targetRef.current = next;
    progress.set(reduce ? withTiming(next, { duration: 220 }) : withSpring(next, SETTLE));
  };
  const onNext = () => {
    const cur = targetRef.current;
    if (cur < LAST) goTo(cur + 1);
    else {
      haptic('impact');
      onStart();
    }
  };
  const onBack = () => {
    const cur = targetRef.current;
    if (cur > 0) goTo(cur - 1);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.topBar}>
        <ProgressLine progress={progress} />
        <Pressable
          onPress={onSkip}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Tanıtımı atla"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <AppText variant="bodyStrong" tone="tertiary">
            Atla
          </AppText>
        </Pressable>
      </View>

      <GestureDetector gesture={pan}>
        <View style={styles.flex}>
          <View style={styles.copy}>
            {/* Katmanlar adım değişince yeniden çizilmez (aksi hâlde React eski animasyon değerini geri yazıyor);
                ekran okuyucu yalnızca etkin sayfanın metnini bu görünmez kutudan okur. */}
            {PAGES.map((p, i) => (
              <CopyLayer key={p.key} index={i} page={p} progress={progress} reduce={reduce} />
            ))}
            <View
              style={StyleSheet.absoluteFill}
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${PAGES[step].title}. ${PAGES[step].body}`}
            />
          </View>
          <View
            style={styles.stage}
            onLayout={(e) =>
              setStage({
                w: e.nativeEvent.layout.width,
                h: e.nativeEvent.layout.height,
              })
            }
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            {stageMin > 0 ? (
              <>
                {ITEMS.map((kind, i) => (
                  <OrbitItem
                    key={i}
                    index={i}
                    kind={kind}
                    progress={progress}
                    phase={phase}
                    radius={stageMin / 2}
                    stretch={Math.min(1.45, stage.h / Math.max(stage.w, 1))}
                    lift={stage.h * 0.07}
                    reduce={reduce}
                  />
                ))}
                <CenterPiece
                  progress={progress}
                  size={stageMin}
                  stageW={stage.w}
                  stageH={stage.h}
                  gramPrice={gramPrice}
                  priceTime={priceTime}
                  reduce={reduce}
                />
              </>
            ) : null}
          </View>
        </View>
      </GestureDetector>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, paddings.md) }]}>
        {step > 0 ? (
          <AppButton
            label="Geri"
            variant="secondary"
            onPress={onBack}
            accessibilityHint="Önceki adıma döner"
            style={styles.backButton}
          />
        ) : null}
        <AppButton
          label={step === LAST ? startLabel : 'Devam'}
          onPress={onNext}
          accessibilityHint={step === LAST ? undefined : 'Sonraki adıma geçer'}
          style={styles.nextButton}
        />
      </View>
    </View>
  );
}

/** Üstte ince ilerleme çizgisi: her adım bir parça, parmakla birlikte dolar. */
function ProgressLine({ progress }: { progress: SharedValue<number> }) {
  const styles = useStyles();
  return (
    <View style={styles.segments}>
      {PAGES.map((p, i) => (
        <Segment key={p.key} index={i} progress={progress} />
      ))}
    </View>
  );
}

function Segment({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const styles = useStyles();
  const fill = useAnimatedStyle(() => ({
    width: `${clamp01(progress.get() - index + 1) * 100}%`,
  }));
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, fill]} />
    </View>
  );
}

/** Yörüngedeki tek nesne. Konumu dönüş açısı + sayfaya göre dönüşen yörünge biçiminden hesaplanır. */
const OrbitItem = React.memo(function OrbitItem({
  index,
  kind,
  progress,
  phase,
  radius,
  stretch,
  lift,
  reduce,
}: {
  index: number;
  kind: ItemKind;
  progress: SharedValue<number>;
  phase: SharedValue<number>;
  radius: number;
  /** Sahne enden uzunsa yörünge dikeyde bu oranla uzar; üst ve alt boş kalmaz. */
  stretch: number;
  /** Yörünge merkezini yukarı alır (başlığa yakın dursun). */
  lift: number;
  reduce: boolean;
}) {
  const offsets = ORBITS.map((o) => o.spread(index));
  // Her nesnenin kendi küçük gecikmesi: sayfa geçişinde hep birlikte değil, dalga gibi yer değiştirirler.
  const lag = (index / N) * 0.35;
  const isCoin = kind === 'coin' || kind === 'silver';
  // Nesneler sahneyle büyür (küçük ekranda küçülür).
  const sizeK = Math.min(1.45, Math.max(0.9, radius / 125));
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    const local = Math.min(LAST, Math.max(0, p - lag * Math.sin(Math.PI * (p - Math.floor(p)))));
    const r = interpolate(local, STEPS, RINGS, 'clamp') * radius;
    const tilt = interpolate(local, STEPS, TILTS, 'clamp');
    const a = interpolate(local, STEPS, offsets, 'clamp') + (reduce ? 0 : phase.get());
    const alpha = interpolate(local, STEPS, ALPHAS, 'clamp');
    const sin = Math.sin(a);
    // Yatık halkada önde (altta) kalan büyür ve netleşir, arkada kalan küçülüp solar: derinlik.
    const depthAmt = interpolate(local, STEPS, DEPTHS, 'clamp');
    const depth = 0.75 + ((sin + 1) / 2 - 0.75) * depthAmt;
    return {
      // Nesneler hep orta sahnenin arkasında kalır; önde geçerken fiyat ve grafik yazılarını örtmesin.
      zIndex: 1,
      opacity: (0.45 + depth * 0.55) * alpha,
      transform: [
        { translateX: Math.cos(a) * r },
        { translateY: sin * r * tilt * stretch - lift },
        { scale: (0.62 + depth * 0.5) * sizeK },
        // Sikke kendi ekseninde döner gibi daralıp genişler (hiç kaybolmaz); külçe ve bilezik hafifçe yatar.
        {
          scaleX: isCoin && !reduce ? 0.32 + 0.68 * Math.abs(Math.cos(a * 1.4 + index)) : 1,
        },
        { rotate: `${isCoin ? a * 0.12 : Math.sin(a) * 0.28}rad` },
      ],
    };
  });
  return (
    <Animated.View style={[orbitStyles.item, style]}>
      <ItemArt kind={kind} />
    </Animated.View>
  );
});

const ITEM = 40;
const orbitStyles = StyleSheet.create({
  item: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: ITEM,
    height: ITEM,
    marginLeft: -ITEM / 2,
    marginTop: -ITEM / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: { justifyContent: 'flex-start' },
});

function ItemArt({ kind }: { kind: ItemKind }) {
  if (kind === 'bar') return <GoldBarArt width={46} />;
  if (kind === 'bangle') return <BangleArt width={44} />;
  return <CoinArt size={36} metal={kind === 'silver' ? 'silver' : 'gold'} />;
}

/** Ortadaki sahne: sayfaya göre değişir; komşu sahneyle büyüyüp küçülerek, yana kayarak yer değiştirir. */
const CenterPiece = React.memo(function CenterPiece({
  progress,
  size,
  stageW,
  stageH,
  gramPrice,
  priceTime,
  reduce,
}: {
  progress: SharedValue<number>;
  size: number;
  /** Sahnenin tam ölçüsü: grafik sahneleri kare değil, tüm yüksekliği kullanır. */
  stageW: number;
  stageH: number;
  gramPrice?: number;
  priceTime?: number;
  reduce: boolean;
}) {
  const wide = Math.round(stageW);
  const tall = Math.floor(stageH);
  return (
    <>
      <CenterLayer index={0} progress={progress} w={wide} h={size * 0.6} reduce={reduce} lift={stageH * 0.07}>
        <LivePriceScene price={gramPrice} updatedAt={priceTime} reduce={reduce} />
      </CenterLayer>
      <CenterLayer index={1} progress={progress} w={wide} h={tall} reduce={reduce} top>
        <SavingsScene progress={progress} index={1} w={wide} h={tall} gramPrice={gramPrice} reduce={reduce} />
      </CenterLayer>
      <CenterLayer index={2} progress={progress} w={wide} h={tall} reduce={reduce} top>
        <AlarmScene progress={progress} index={2} w={wide} h={tall} gramPrice={gramPrice} reduce={reduce} />
      </CenterLayer>
      <CenterLayer index={3} progress={progress} w={wide} h={tall} reduce={reduce} top>
        <EventsScene progress={progress} index={3} w={wide} reduce={reduce} />
      </CenterLayer>
    </>
  );
});

function CenterLayer({
  index,
  progress,
  w,
  h,
  reduce,
  top,
  lift = 0,
  children,
}: {
  index: number;
  progress: SharedValue<number>;
  w: number;
  h: number;
  reduce: boolean;
  /** İçerik ortalanmaz, sahnenin tepesinden başlar (başlığın hemen altı). */
  top?: boolean;
  /** Katmanı yukarı kaydırır (pt). */
  lift?: number;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const d = index - progress.get();
    const k = clamp01(1 - Math.abs(d));
    return {
      opacity: k * k,
      transform: reduce
        ? [{ translateY: -lift }]
        : [{ translateY: -lift }, { translateX: d * 60 }, { scale: 0.82 + k * 0.18 }],
    };
  });
  return (
    <Animated.View
      style={[orbitStyles.center, { width: w, height: h }, top && orbitStyles.top, style]}
      pointerEvents="none"
    >
      {children}
    </Animated.View>
  );
}

/**
 * Sayfanın yazısı. Görsel yerinde dönüşürken yazı kayar: başlık yavaş, açıklama hızlı (parallax).
 * Ekran okuyucudan gizlidir; etkin sayfanın metni üstteki görünmez kutudan okunur.
 */
const CopyLayer = React.memo(function CopyLayer({
  index,
  page,
  progress,
  reduce,
}: {
  index: number;
  page: Page;
  progress: SharedValue<number>;
  reduce: boolean;
}) {
  const styles = useStyles();
  // `progress` stil fonksiyonunda doğrudan okunmalı: Reanimated izlenecek değerleri closure'dan bulur,
  // iç içe yardımcıda kalırsa stil yalnızca React yeniden çizince güncellenir.
  const layer = (p: number, shift: number, fade: number) => {
    'worklet';
    const d = index - p;
    return {
      opacity: clamp01(1 - Math.abs(d) * fade),
      transform: [{ translateX: reduce ? 0 : d * shift }],
    };
  };
  const titleStyle = useAnimatedStyle(() => layer(progress.get(), 80, 1.8));
  const bodyStyle = useAnimatedStyle(() => layer(progress.get(), 140, 1.6));
  return (
    <View
      style={styles.copyLayer}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Animated.View style={titleStyle}>
        <AppText variant="h1" style={styles.copyTitle} numberOfLines={2}>
          {page.title}
        </AppText>
      </Animated.View>
      <Animated.View style={bodyStyle}>
        <AppText tone="secondary" style={styles.body} numberOfLines={2}>
          {page.body}
        </AppText>
      </Animated.View>
    </View>
  );
});

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface.canvas, overflow: 'hidden' },
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.md,
    paddingHorizontal: paddings.screen,
    paddingTop: paddings.xs,
    paddingBottom: paddings.xs,
  },
  segments: { flex: 1, flexDirection: 'row', gap: 4 },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.border.subtle,
    overflow: 'hidden',
  },
  segmentFill: { height: 3, backgroundColor: colors.brand.gold },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: paddings.xl,
  },
  // Başlık üstte, sahne altta. Sabit yükseklik: sayfa değişince sahne yukarı aşağı oynamaz.
  copy: {
    height: 118,
    marginHorizontal: paddings.screen,
    marginTop: paddings.md,
    marginBottom: paddings.sm,
  },
  copyLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    gap: paddings.xs,
  },
  copyTitle: {
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
    textAlign: 'center',
    maxWidth: 340,
  },
  body: { maxWidth: 330, textAlign: 'center', lineHeight: 22 },
  footer: {
    flexDirection: 'row',
    gap: paddings.sm,
    paddingHorizontal: paddings.screen,
    paddingTop: paddings.xs,
  },
  backButton: { flex: 1 },
  nextButton: { flex: 2 },
}));
