import { FlagIcon, type FlagCountry } from '@/src/widgets/atoms/FlagIcon';
import { makeStyles, paddings, useTheme } from '@/src/core/theme';
import { formatMoneyWhole, formatTRY } from '@/src/utils/format';
import { AppText } from '@/src/widgets/atoms/AppText';
import { CoinArt } from '@/src/widgets/atoms/BullionArt';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Polyline, Stop } from 'react-native-svg';

/**
 * Onboarding sahneleri (V2_GUNCELLEME §7): canlı fiyat, birikim grafiği, hedef alarmı + bildirim, altını etkileyen
 * olaylar. Kart yok; çizgiler, tipografi ve hareket. Her sahnenin kendi saati vardır: yalnızca sayfası görünürken
 * işler, sayfadan uzaklaşınca başa sarar (geri gelince animasyon baştan oynar). "Hareketi azalt" açıksa sahne
 * son karesinde durur. Bildirim izni burada istenmez; bildirim yalnızca canlandırılır.
 */

const clamp01 = (v: number) => {
  'worklet';
  return Math.min(1, Math.max(0, v));
};
const ease = (v: number) => {
  'worklet';
  const k = clamp01(v);
  return 1 - Math.pow(1 - k, 3);
};

/** Sayfası görünürken ilerleyen, uzaklaşınca sıfırlanan saniye sayacı; `loop` saniyede bir başa döner. */
function useSceneClock(progress: SharedValue<number>, index: number, loop: number, reduce: boolean, still: number) {
  const t = useSharedValue(reduce ? still : 0);
  useFrameCallback((frame) => {
    if (reduce) {
      if (t.get() !== still) t.set(still);
      return;
    }
    if (Math.abs(progress.get() - index) > 0.95) {
      if (t.get() !== 0) t.set(0);
      return;
    }
    const dt = Math.min(frame.timeSincePreviousFrame ?? 16, 64) / 1000;
    t.set((t.get() + dt) % loop);
  });
  return t;
}

/* ───────────────────────────── 1. Canlı fiyat ───────────────────────────── */

const timeFmt = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Değer değişince eski değerden yenisine 700 ms'de akar (sayaç gibi). */
function useTween(value: number) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 700);
      const v = from + (value - from) * (1 - Math.pow(1 - k, 3));
      shownRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

/**
 * Canlı gram fiyatı: her güncellemede rakam akar, değişim yönüne göre kısa süre yeşil/kırmızı yanar ve farkı
 * gösterir; altında bu oturumdaki tiklerin küçük çizgisi ve son güncelleme saati, yanıp sönen "canlı" noktası.
 */
export function LivePriceScene({ price, updatedAt, reduce }: { price?: number; updatedAt?: number; reduce: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const value = price ?? 0;
  const shown = useTween(value);
  // Fiyat değişince (render sırasında, React'in önerdiği "prop değişince state'i ayarla" kalıbı) tik eklenir ve
  // yön parlaması başlar; parlama 1,6 sn sonra söner.
  const [track, setTrack] = useState<{
    prev?: number;
    ticks: number[];
    flash: { dir: 'up' | 'down'; diff: number } | null;
  }>({ prev: price, ticks: price ? [price] : [], flash: null });
  if (price && price !== track.prev) {
    const prev = track.prev;
    setTrack({
      prev: price,
      ticks: [...track.ticks, price].slice(-24),
      flash: prev ? { dir: price > prev ? 'up' : 'down', diff: price - prev } : null,
    });
  }
  const { ticks, flash } = track;
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setTrack((st) => ({ ...st, flash: null })), 1600);
    return () => clearTimeout(id);
  }, [flash]);

  const pulse = useSharedValue(0);
  useFrameCallback((f) => {
    if (reduce) return;
    pulse.set((pulse.get() + Math.min(f.timeSincePreviousFrame ?? 16, 64) / 1000) % 1.6);
  });
  const dotStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * Math.abs(Math.cos((pulse.get() / 1.6) * Math.PI)),
  }));

  const spark = useMemo(() => {
    // Birkaç noktalık çizgi tuhaf bir V gibi duruyor; yeterli tik birikince göster.
    if (ticks.length < 4) return null;
    const lo = Math.min(...ticks);
    const hi = Math.max(...ticks);
    if (hi - lo < 0.001) return null;
    return ticks.map((v, i) => `${(i / (ticks.length - 1)) * 160},${28 - ((v - lo) / (hi - lo)) * 24}`).join(' ');
  }, [ticks]);

  const tone = flash ? (flash.dir === 'up' ? colors.semantic.up : colors.semantic.down) : colors.text.primary;
  return (
    <View style={styles.priceScene}>
      <AppText variant="caption" tone="tertiary" style={styles.eyebrow}>
        GRAM ALTIN · ALIŞ
      </AppText>
      <AppText variant="h1" style={[styles.bigPrice, { color: tone }]} numberOfLines={1} adjustsFontSizeToFit>
        {price ? formatTRY(shown) : '—'}
      </AppText>
      <View style={styles.deltaRow}>
        {flash ? (
          <AppText variant="bodyStrong" style={{ color: tone }}>
            {`${flash.dir === 'up' ? '▲' : '▼'} ${formatTRY(Math.abs(flash.diff))}`}
          </AppText>
        ) : (
          <View style={styles.liveRow}>
            <Animated.View style={[styles.liveDot, dotStyle]} />
            <AppText variant="caption" tone="up" style={styles.liveText}>
              CANLI
            </AppText>
          </View>
        )}
      </View>
      {spark ? (
        <Svg width={160} height={30} style={styles.spark}>
          <Polyline
            points={spark}
            fill="none"
            stroke={colors.brand.gold}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      ) : (
        <View style={styles.sparkSpacer} />
      )}
      <AppText variant="caption" tone="tertiary">
        {updatedAt ? `Son güncelleme ${timeFmt.format(updatedAt)}` : 'Fiyatlar yükleniyor'}
      </AppText>
    </View>
  );
}

/* ───────────────────────────── Ortak: çizgi grafiği ───────────────────────────── */

type Series = { xs: number[]; ys: number[]; line: string; area: string };

function buildSeries(
  values: number[],
  w: number,
  h: number,
  padTop: number,
  padBottom: number,
  lo?: number,
  hi?: number,
): Series {
  const min = lo ?? Math.min(...values);
  const max = hi ?? Math.max(...values);
  const xs = values.map((_, i) => (i / (values.length - 1)) * w);
  const ys = values.map((v) => padTop + (1 - (v - min) / (max - min || 1)) * (h - padTop - padBottom));
  const line = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(' ');
  const area = `${line} L${w} ${h} L0 ${h} Z`;
  return { xs, ys, line, area };
}

/**
 * Soldan sağa açılan grafik: çizgi ve altındaki degrade alan, genişliği `reveal` ile büyüyen bir pencereden
 * görünür; ucunda parlayan bir nokta yürür.
 */
function RevealChart({
  series,
  w,
  h,
  reveal,
  color,
  id,
}: {
  series: Series;
  w: number;
  h: number;
  reveal: SharedValue<number>;
  color: string;
  id: string;
}) {
  const { xs, ys } = series;
  const windowStyle = useAnimatedStyle(() => ({
    width: Math.max(1, reveal.get() * w),
  }));
  const dotStyle = useAnimatedStyle(() => {
    const x = reveal.get() * w;
    return {
      opacity: reveal.get() > 0.01 ? 1 : 0,
      transform: [{ translateX: x - 6 }, { translateY: interpolate(x, xs, ys, 'clamp') - 6 }],
    };
  });
  return (
    <View style={{ width: w, height: h }}>
      <Animated.View style={[{ height: h, overflow: 'hidden' }, windowStyle]}>
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.28} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={series.area} fill={`url(#${id})`} />
          <Path
            d={series.line}
            fill="none"
            stroke={color}
            strokeWidth={2.6}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[sceneStyles.dot, { backgroundColor: color, shadowColor: color }, dotStyle]} />
    </View>
  );
}

const sceneStyles = StyleSheet.create({
  dot: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowOpacity: 0.6,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
});

/* ───────────────────────────── 2. Birikim grafiği ───────────────────────────── */

/** Örnek birikim: her üç ayda bir 5 g alım, fiyat dalgalı yükseliş; 24 ay. */
const { SAVINGS, SAVINGS_GAIN } = (() => {
  const out: number[] = [];
  let grams = 0;
  let price = 1;
  let invested = 0;
  for (let i = 0; i <= 24; i++) {
    price *= 1 + 0.011 + 0.022 * Math.sin(i * 1.27) * Math.cos(i * 0.41);
    if (i % 3 === 0 && grams < 20) {
      grams += 5;
      invested += 5 * price;
    }
    out.push(grams * price);
  }
  return {
    SAVINGS: out,
    SAVINGS_GAIN: (out[out.length - 1] / invested - 1) * 100,
  };
})();
const DEPOSITS = [0, 3, 6, 9];
const MONTHS = ['Oca 2025', 'Tem 2025', 'Oca 2026', 'Tem 2026'];
const SAVINGS_LOOP = 6.6;

/** Örnekteki günlük değişim (%). */
const SAVINGS_DAILY_PCT = 0.6;
const pct = (v: number) => `%${v.toFixed(1).replace('.', ',')}`;

/**
 * Birikim takibi: örnek bir kasanın 2 yıllık değeri soldan sağa çizilir, alım yapılan aylarda sikke belirir.
 * Üstte kasa değeri ile hep görünen iki örnek: bugünkü değişim ve toplam kâr. Döngü sonunda grafik baştan oynar.
 */
export function SavingsScene({
  progress,
  index,
  w,
  h: availH,
  gramPrice,
  reduce,
}: {
  progress: SharedValue<number>;
  index: number;
  w: number;
  /** Sahnenin kullanılabilir yüksekliği; grafik başlık, gösterge ve eksen dışında kalanı doldurur. */
  h: number;
  gramPrice?: number;
  reduce: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const h = Math.round(Math.max(w * 0.5, Math.min(w * 1.2, availH - 160)));
  const series = useMemo(() => buildSeries(SAVINGS, w, h, 30, 8), [w, h]);
  const t = useSceneClock(progress, index, SAVINGS_LOOP, reduce, 4.2);
  const reveal = useSharedValue(0);
  // Çizim 0.3 → 3.5 sn; sonda 1 sn içinde söner ve baştan başlar.
  useFrameCallback(() => {
    reveal.set(ease((t.get() - 0.3) / 3.2));
  });
  const total = (gramPrice ?? 6161.54) * 20;
  const profit = total - total / (1 + SAVINGS_GAIN / 100);
  const daily = (total * SAVINGS_DAILY_PCT) / (100 + SAVINGS_DAILY_PCT);
  const out = (s: number) => {
    'worklet';
    return 1 - clamp01((s - (SAVINGS_LOOP - 0.5)) / 0.5);
  };
  const fadeStyle = useAnimatedStyle(() => ({ opacity: out(t.get()) }));
  return (
    <View style={{ width: w }}>
      <View style={styles.savingsHead}>
        <AppText variant="caption" tone="tertiary" style={styles.eyebrow}>
          ÖRNEK KASA · 20 GRAM ALTIN
        </AppText>
        <AppText variant="h2" style={styles.tabular}>
          {formatMoneyWhole(total, 'TRY')}
        </AppText>
        <View style={styles.statRow}>
          <View style={styles.stat}>
            <AppText variant="caption" tone="tertiary">
              Bugünkü değişim
            </AppText>
            <AppText variant="bodyStrong" tone="up" style={styles.tabular}>
              {`▲ ${formatMoneyWhole(daily, 'TRY')}`}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {`${pct(SAVINGS_DAILY_PCT)} · dünden bu yana`}
            </AppText>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <AppText variant="caption" tone="tertiary">
              Toplam kâr
            </AppText>
            <AppText variant="bodyStrong" tone="up" style={styles.tabular}>
              {`▲ ${formatMoneyWhole(profit, 'TRY')}`}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {`${pct(SAVINGS_GAIN)} · aldığından bu yana`}
            </AppText>
          </View>
        </View>
      </View>
      <Animated.View style={fadeStyle}>
        <RevealChart series={series} w={w} h={h} reveal={reveal} color={colors.brand.gold} id="savings" />
        {DEPOSITS.map((m) => (
          <DepositCoin key={m} x={series.xs[m]} y={series.ys[m]} at={m / 24} reveal={reveal} />
        ))}
      </Animated.View>
      <View style={styles.axis}>
        {MONTHS.map((m) => (
          <AppText key={m} variant="caption" tone="tertiary">
            {m}
          </AppText>
        ))}
      </View>
    </View>
  );
}

/** Alım yapılan ay: çizgi oraya gelince sikke yukarıdan yaylanarak iner, "+5 g" yazısı belirir. */
function DepositCoin({ x, y, at, reveal }: { x: number; y: number; at: number; reveal: SharedValue<number> }) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => {
    const k = clamp01((reveal.get() - at) / 0.08);
    const pop = k < 1 ? k * (1 + Math.sin(k * Math.PI) * 0.35) : 1;
    return {
      opacity: k,
      transform: [{ translateY: (1 - k) * -14 }, { scale: pop }],
    };
  });
  return (
    <Animated.View style={[styles.deposit, { left: Math.max(0, x - 22), top: y - 46 }, style]} pointerEvents="none">
      <CoinArt size={20} />
      <AppText variant="caption" tone="gold" style={styles.depositText}>
        +5 g
      </AppText>
    </Animated.View>
  );
}

/* ───────────────────────────── 3. Hedef alarmı + bildirim ───────────────────────────── */

/** Bildirimin sahnenin tepesinde kapladığı yer (grafik bunun altından başlar). */
const ALARM_BANNER_SPACE = 92;
/** Alttaki üç adımlık durum çubuğunun yüksekliği. */
const ALARM_STEPS_SPACE = 52;
const ALARM_LOOP = 8.4;
/** Fiyat yolunun en düşük değeri (0 = şu anki fiyat, 1 = hedef). */
const ALARM_LO = -0.1;
/** Fiyat yolu: şu anki fiyattan hafif dalgalanarak yükselir, son noktada tam hedefe değer. */
const ALARM_PATH = (() => {
  const out: number[] = [];
  for (let i = 0; i <= 28; i++) {
    const k = i / 28;
    const trend = Math.pow(k, 1.3);
    const noise = (Math.sin(i * 1.9) * 0.04 + Math.sin(i * 0.83) * 0.03) * (1 - k);
    out.push(trend + noise);
  }
  out[0] = 0;
  out[out.length - 1] = 1;
  return out;
})();
/** Zaman çizelgesi (sn): hedef kurulur → fiyat izlenir → hedefe değer → bildirim iner. */
const ALARM_T = { set: 0.6, watch: 1.1, hit: 4.1, notify: 4.4 } as const;
const AnimatedInput = Animated.createAnimatedComponent(TextInput);

/** "₺6.412" biçimi; UI iş parçacığında çalışır. */
const tlWhole = (v: number) => {
  'worklet';
  const digits = String(Math.round(v));
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += '.';
    out += digits[i];
  }
  return `₺${out}`;
};

/**
 * Alarm: anlatım üç adımda ve altta adım çubuğuyla izlenir.
 * 1) Hedef kurulur: kesikli hedef çizgisi çekilir, "Hedef ₺…" etiketi belirir.
 * 2) Fiyat izlenir: fiyat şu anki değerden hedefe doğru çizilir; ucundaki balon anlık fiyatı ve hedefe kalan yüzdeyi,
 *    dikey ince çizgi kalan mesafeyi gösterir.
 * 3) Hedefe değince halka yayılır, etiket yeşile döner ve yukarıdan telefon bildirimi iner.
 */
export function AlarmScene({
  progress,
  index,
  w,
  h: availH,
  gramPrice,
  reduce,
}: {
  progress: SharedValue<number>;
  index: number;
  w: number;
  /** Sahnenin kullanılabilir yüksekliği: bildirim en üstte, adım çubuğu en altta, grafik aradaki alanda. */
  h: number;
  gramPrice?: number;
  reduce: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const h = Math.round(Math.max(w * 0.55, Math.min(w * 1.3, availH - ALARM_BANNER_SPACE - ALARM_STEPS_SPACE - 8)));
  const chartW = w - 8;
  // Hedef çizgisi grafiğin üst kısmında: etiket (34 pt) sığacak kadar aşağıda.
  const targetY = Math.max(44, Math.round(h * 0.13));
  const scale = (h - 16 - targetY) / (1 - ALARM_LO);
  const series = useMemo(() => {
    const xs = ALARM_PATH.map((_, i) => (i / (ALARM_PATH.length - 1)) * chartW);
    const ys = ALARM_PATH.map((v) => targetY + (1 - v) * scale);
    const line = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(' ');
    return { xs, ys, line, area: `${line} L${chartW} ${h} L0 ${h} Z` };
  }, [chartW, h, targetY, scale]);
  const base = gramPrice ?? 6161.54;
  const target = Math.ceil((base * 1.025) / 50) * 50;
  const { xs, ys } = series;

  const t = useSceneClock(progress, index, ALARM_LOOP, reduce, ALARM_T.notify + 0.8);
  const reveal = useSharedValue(0);
  useFrameCallback(() => {
    reveal.set(ease((t.get() - ALARM_T.watch) / (ALARM_T.hit - ALARM_T.watch)));
  });
  const out = (s: number) => {
    'worklet';
    return 1 - clamp01((s - (ALARM_LOOP - 0.5)) / 0.5);
  };
  // 1) Kurulum: hedef çizgisi çekilir, etiket belirir.
  const lineStyle = useAnimatedStyle(() => ({
    width: ease((t.get() - 0.1) / 0.6) * chartW,
    opacity: out(t.get()),
  }));
  const tagStyle = useAnimatedStyle(() => {
    const k = ease((t.get() - ALARM_T.set) / 0.4);
    return { opacity: k * out(t.get()), transform: [{ scale: 0.85 + k * 0.15 }] };
  });
  const hitTag = useAnimatedStyle(() => ({
    backgroundColor: t.get() >= ALARM_T.hit ? colors.semantic.up : colors.brand.gold,
  }));
  const bellStyle = useAnimatedStyle(() => {
    const c = t.get() - ALARM_T.hit;
    const ring = c > 0 && c < 1 ? Math.sin(c * Math.PI * 7) * (1 - c) : 0;
    return { transform: [{ rotate: `${ring * 0.4}rad` }] };
  });
  // 2) İzleme: balon fiyat ucunu izler; ince dikey çizgi hedefe kalan mesafeyi gösterir.
  const BUBBLE_W = 220;
  const bubbleStyle = useAnimatedStyle(() => {
    const x = reveal.get() * chartW;
    const y = interpolate(x, xs, ys, 'clamp');
    const k = clamp01((t.get() - ALARM_T.watch) / 0.3) * out(t.get());
    return {
      opacity: k,
      transform: [
        { translateX: Math.min(chartW - BUBBLE_W, Math.max(0, x - BUBBLE_W / 2)) },
        { translateY: Math.min(h - 40, y + 16) },
      ],
    };
  });
  const bubbleTone = useAnimatedStyle(() => ({
    backgroundColor: t.get() >= ALARM_T.hit ? colors.semantic.up : colors.brand.ink,
  }));
  const bubbleProps = useAnimatedProps(() => {
    const x = reveal.get() * chartW;
    const y = interpolate(x, xs, ys, 'clamp');
    const v = 1 - (y - targetY) / scale;
    const price = base + v * (target - base);
    const left = Math.max(0, ((target - price) / price) * 100);
    const text =
      t.get() >= ALARM_T.hit
        ? `✓ Hedefe ulaştı · ${tlWhole(target)}`
        : `Şu an ${tlWhole(price)} · %${left.toFixed(1).replace('.', ',')} kaldı`;
    return { text, defaultValue: text } as Record<string, string>;
  });
  const gapStyle = useAnimatedStyle(() => {
    const x = reveal.get() * chartW;
    const y = interpolate(x, xs, ys, 'clamp');
    const k = clamp01((t.get() - ALARM_T.watch) / 0.3) * (t.get() < ALARM_T.hit ? 1 : 0);
    return { opacity: k * 0.7, height: Math.max(0, y - targetY - 6), transform: [{ translateX: 4 + x - 1 }] };
  });
  // 3) Hedefe değme ve bildirim.
  const ringStyle = useAnimatedStyle(() => {
    const c = clamp01((t.get() - ALARM_T.hit) / 0.9);
    return { opacity: c > 0 && c < 1 ? (1 - c) * 0.8 : 0, transform: [{ scale: 0.4 + c * 1.6 }] };
  });
  const chartFade = useAnimatedStyle(() => ({ opacity: out(t.get()) }));
  const bannerStyle = useAnimatedStyle(() => {
    const s = t.get();
    const inK = clamp01((s - ALARM_T.notify) / 0.45);
    const spring = inK < 1 ? 1 - Math.pow(1 - inK, 3) * Math.cos(inK * Math.PI * 1.2) : 1;
    const outK = clamp01((s - (ALARM_LOOP - 0.7)) / 0.5);
    const k = Math.max(0, spring - outK);
    return { opacity: clamp01(k * 1.4), transform: [{ translateY: (k - 1) * 50 }] };
  });

  return (
    <View style={{ width: w, height: availH }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: ALARM_BANNER_SPACE, height: h + 8 }}>
        <Animated.View style={[{ position: 'absolute', left: 4, top: 0 }, chartFade]}>
          <RevealChart series={series} w={chartW} h={h} reveal={reveal} color={colors.brand.gold} id="alarm" />
        </Animated.View>
        {/* Hedef çizgisi ve etiketi */}
        <Animated.View
          style={[styles.targetLine, { top: targetY, left: 4, borderColor: colors.semantic.up }, lineStyle]}
        />
        <Animated.View style={[styles.targetTag, { top: targetY - 34 }, tagStyle]}>
          <Animated.View style={[styles.targetPill, hitTag]}>
            <Animated.View style={bellStyle}>
              <BellMini color={colors.text.onGold} />
            </Animated.View>
            <AppText variant="caption" style={[styles.targetText, { color: colors.text.onGold }]}>
              {`Hedef ${formatTRY(target)}`}
            </AppText>
          </Animated.View>
        </Animated.View>
        {/* Hedefe kalan mesafe */}
        <Animated.View style={[styles.gapLine, { top: targetY + 3, backgroundColor: colors.semantic.up }, gapStyle]} />
        <Animated.View
          style={[
            styles.hitRing,
            { left: 4 + chartW - 22, top: targetY - 22, borderColor: colors.semantic.up },
            ringStyle,
          ]}
        />
        {/* Anlık fiyat balonu */}
        <Animated.View style={[styles.priceBubble, { width: BUBBLE_W }, bubbleTone, bubbleStyle]}>
          <AnimatedInput
            editable={false}
            underlineColorAndroid="transparent"
            style={[styles.priceBubbleText, { color: colors.text.inverse }]}
            animatedProps={bubbleProps}
          />
        </Animated.View>
      </View>
      {/* Telefon bildirimi */}
      <Animated.View
        style={[styles.banner, bannerStyle]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.bannerIcon}>
          <CoinArt size={20} />
        </View>
        <View style={styles.bannerText}>
          <View style={styles.bannerTop}>
            <AppText variant="caption" tone="secondary" style={styles.bannerApp}>
              ALTIN KASAM
            </AppText>
            <AppText variant="caption" tone="tertiary">
              şimdi
            </AppText>
          </View>
          <AppText variant="bodyStrong" numberOfLines={1}>
            Gram altın hedefine ulaştı
          </AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {`${formatTRY(target)} · alarmın çaldı`}
          </AppText>
        </View>
      </Animated.View>
      {/* Adım çubuğu */}
      <View style={styles.steps}>
        <AlarmStep t={t} label="Hedef kuruldu" on={ALARM_T.set} done={ALARM_T.set} loop={ALARM_LOOP} />
        <View style={styles.stepLine} />
        <AlarmStep t={t} label="Fiyat izleniyor" on={ALARM_T.watch} done={ALARM_T.hit} loop={ALARM_LOOP} />
        <View style={styles.stepLine} />
        <AlarmStep t={t} label="Bildirim geldi" on={ALARM_T.notify} done={ALARM_T.notify} loop={ALARM_LOOP} />
      </View>
    </View>
  );
}

/** Adım çubuğundaki tek adım: bekliyor (gri halka) → sürüyor (yanıp sönen altın halka) → bitti (yeşil tik). */
function AlarmStep({
  t,
  label,
  on,
  done,
  loop,
}: {
  t: SharedValue<number>;
  label: string;
  on: number;
  done: number;
  loop: number;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const fade = (s: number) => {
    'worklet';
    return 1 - clamp01((s - (loop - 0.5)) / 0.5);
  };
  const activeStyle = useAnimatedStyle(() => {
    const s = t.get();
    const active = s >= on && s < done ? 1 : 0;
    return { opacity: active * (0.55 + 0.45 * Math.abs(Math.cos((s - on) * Math.PI * 1.4))) };
  });
  const doneStyle = useAnimatedStyle(() => {
    const s = t.get();
    const k = clamp01((s - done) / 0.25) * fade(s);
    return { opacity: k, transform: [{ scale: 0.6 + k * 0.4 }] };
  });
  const labelStyle = useAnimatedStyle(() => {
    const s = t.get();
    return { opacity: 0.45 + 0.55 * clamp01((s - on) / 0.25) * fade(s) };
  });
  return (
    <View style={styles.step}>
      <View style={[styles.stepDot, { borderColor: colors.border.strong }]}>
        <Animated.View style={[styles.stepFill, { borderColor: colors.brand.gold, borderWidth: 2 }, activeStyle]} />
        <Animated.View style={[styles.stepFill, { backgroundColor: colors.semantic.up }, doneStyle]}>
          <Svg width={10} height={10} viewBox="0 0 24 24">
            <Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3.4} fill="none" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={labelStyle}>
        <AppText variant="caption" tone="secondary" style={styles.stepLabel} numberOfLines={1}>
          {label}
        </AppText>
      </Animated.View>
    </View>
  );
}

function BellMini({ color }: { color: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24">
      <Path
        d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.4a1 1 0 0 0 .87 1.5h13.46a1 1 0 0 0 .87-1.5L18 12.6V9a6 6 0 0 0-6-6Z"
        fill={color}
      />
      <Path d="M9.5 19.5a2.5 2.5 0 0 0 5 0Z" fill={color} />
    </Svg>
  );
}

/* ───────────────────────────── 4. Altını etkileyen olaylar ───────────────────────────── */

const EVENTS = [
  {
    title: 'Fed faiz kararı',
    note: 'Faiz indirimi beklentisi altını genelde destekler.',
    dir: 1,
    country: 'US',
    code: 'FED',
  },
  {
    title: 'ABD enflasyon verisi',
    note: 'Beklentiyi aşan veri, faiz beklentisi üzerinden altını oynatır.',
    dir: -1,
    country: 'US',
    code: 'TÜFE',
  },
  {
    title: 'ABD istihdam verisi',
    note: 'Güçlü istihdam doları destekler, altını baskılayabilir.',
    dir: -1,
    country: 'US',
    code: 'NFP',
  },
  {
    title: 'TCMB faiz kararı',
    note: 'Kur üzerinden gram altın fiyatına yansır.',
    dir: 1,
    country: 'TR',
    code: 'TCMB',
  },
] as const;
/** Bir olayın yanma aralığı (sn). Hepsi yandıktan sonra `EVENTS_HOLD` kadar açık kalır, sonra döngü baştan başlar. */
const EVENT_SLOT = 1.3;
const EVENTS_HOLD = 3;
const EVENTS_LOOP = 0.4 + EVENT_SLOT * EVENTS.length + EVENTS_HOLD;

/**
 * Olaylar: önemli veriler alt alta, aralarında ince çizgi. Sırayla yanarlar: başlık netleşir, açıklama açılır ve
 * yanında altının olası tepkisini gösteren küçük çizgi çizilir. Yanan satır sönmez; hepsi açıkken kısa bir süre
 * bekler, döngü sonunda birlikte söner ve baştan başlar.
 */
export function EventsScene({
  progress,
  index,
  w,
  reduce,
}: {
  progress: SharedValue<number>;
  index: number;
  w: number;
  reduce: boolean;
}) {
  const styles = useStyles();
  const t = useSceneClock(progress, index, EVENTS_LOOP, reduce, EVENTS_LOOP - 1);
  return (
    <View style={{ width: w }}>
      <View style={styles.eventsHead}>
        <AppText variant="caption" tone="tertiary" style={styles.eyebrow}>
          BU HAFTA · YÜKSEK ETKİ
        </AppText>
      </View>
      {EVENTS.map((e, i) => (
        <EventRow
          key={e.title}
          i={i}
          title={e.title}
          note={e.note}
          dir={e.dir}
          country={e.country}
          code={e.code}
          t={t}
          w={w}
          last={i === EVENTS.length - 1}
        />
      ))}
    </View>
  );
}

function EventRow({
  i,
  title,
  note,
  dir,
  country,
  code,
  t,
  w,
  last,
}: {
  i: number;
  title: string;
  note: string;
  dir: number;
  country: FlagCountry;
  code: string;
  t: SharedValue<number>;
  w: number;
  last: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color = dir > 0 ? colors.semantic.up : colors.semantic.down;
  // Satırın öne çıkma derecesi: kendi diliminde 1, komşularda yumuşakça düşer.
  const focus = (s: number) => {
    'worklet';
    const on = clamp01(((s - 0.4) / EVENT_SLOT - i) * 3);
    const off = 1 - clamp01((s - (EVENTS_LOOP - 0.5)) / 0.5);
    return on * off;
  };
  // İlk girişte satırlar sırayla aşağıdan kayar.
  const rowStyle = useAnimatedStyle(() => {
    const enter = ease((t.get() - i * 0.12) / 0.4);
    const f = focus(t.get());
    return {
      opacity: enter * (0.42 + f * 0.58),
      transform: [{ translateY: (1 - enter) * 12 }],
    };
  });
  const noteStyle = useAnimatedStyle(() => {
    const f = focus(t.get());
    return { opacity: f, maxHeight: 18 + f * 26 };
  });
  const sparkStyle = useAnimatedStyle(() => {
    const c = clamp01(((t.get() - 0.4) / EVENT_SLOT - i) * 1.6);
    return { width: Math.max(1, c * 56), opacity: focus(t.get()) };
  });
  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + focus(t.get()) * 0.12 }],
  }));
  const spark = dir > 0 ? 'M0 26 L12 22 L20 24 L32 14 L42 16 L56 4' : 'M0 6 L12 10 L20 8 L32 18 L42 16 L56 26';
  return (
    <Animated.View style={[styles.eventRow, !last && styles.eventDivider, rowStyle]}>
      {/* Kurum sembolü: ülke bayrağı ve kısa kurum/veri adı (FED, TÜFE, TCMB). */}
      <Animated.View style={[styles.eventBadge, badgeStyle]}>
        <FlagIcon country={country} width={28} />
        <AppText variant="caption" tone="secondary" style={styles.eventCode} numberOfLines={1}>
          {code}
        </AppText>
      </Animated.View>
      <View style={styles.eventText}>
        <AppText variant="bodyStrong">{title}</AppText>
        <Animated.View style={[{ overflow: 'hidden' }, noteStyle]}>
          <AppText variant="caption" tone="secondary" style={{ maxWidth: w - 140 }}>
            {note}
          </AppText>
        </Animated.View>
      </View>
      <Animated.View style={[{ height: 30, overflow: 'hidden' }, sparkStyle]}>
        <Svg width={56} height={30}>
          <Path d={spark} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  eyebrow: { letterSpacing: 1.2, fontWeight: '700' },
  tabular: { fontVariant: ['tabular-nums'] },
  priceScene: { alignItems: 'center', gap: 4 },
  bigPrice: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  deltaRow: { height: 22, justifyContent: 'center' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.semantic.up,
  },
  liveText: { fontWeight: '800', letterSpacing: 1.2 },
  spark: { marginTop: paddings.xs },
  sparkSpacer: { height: 30, marginTop: paddings.xs },
  savingsHead: { gap: 2, marginBottom: paddings.sm },
  statRow: { flexDirection: 'row', alignItems: 'stretch', gap: paddings.sm, marginTop: paddings.xs },
  stat: { flex: 1, gap: 1 },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border.subtle },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: paddings.xs,
  },
  deposit: { position: 'absolute', width: 44, alignItems: 'center' },
  depositText: { fontWeight: '800' },
  targetLine: {
    position: 'absolute',
    height: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
  },
  targetTag: { position: 'absolute', right: 4 },
  targetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  targetText: { fontWeight: '800' },
  gapLine: { position: 'absolute', left: 0, width: 2, borderRadius: 1 },
  priceBubble: {
    position: 'absolute',
    left: 4,
    top: 0,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  priceBubbleText: {
    padding: 0,
    margin: 0,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  steps: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 44,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  step: { width: 96, alignItems: 'center', gap: 6 },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepFill: {
    position: 'absolute',
    left: -1.5,
    top: -1.5,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontWeight: '600' },
  stepLine: { flex: 1, height: StyleSheet.hairlineWidth * 2, marginTop: 10, backgroundColor: colors.border.subtle },
  hitRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
  },
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingHorizontal: paddings.sm,
    paddingVertical: paddings.xs + 2,
    borderRadius: 18,
    backgroundColor: colors.surface.elevated,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  bannerIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.brand.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: { flex: 1 },
  bannerTop: { flexDirection: 'row', justifyContent: 'space-between' },
  bannerApp: { fontWeight: '700', letterSpacing: 0.6 },
  eventsHead: { marginBottom: paddings.xs },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingVertical: paddings.md,
  },
  eventDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.subtle,
  },
  eventBadge: { width: 44, alignItems: 'center', gap: 3 },
  eventCode: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  eventText: { flex: 1, gap: 2 },
}));
