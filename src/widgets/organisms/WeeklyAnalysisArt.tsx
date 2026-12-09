import { makeStyles } from '@/src/core/theme';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const STAGE = '#0E1117';
const GOLD = '#F2C35C';
const GOLD_LIGHT = '#FBE7A1';
const GOLD_DEEP = '#9A6B12';
const BEAR = '#59627A';
const SUPPORT = '#3FB27F';
const RESISTANCE = '#E06A5A';
/** Mum genişliği + aralık (px); mum sayısı genişliğe göre seçilir, grafik her zaman alanı doldurur. */
const CANDLE_PITCH = 13;

type Candle = { open: number; close: number; high: number; low: number };

/**
 * Sabit (her çizimde aynı) bir hafta: düşüş, dip ve güçlü toparlanma. Değerler 0–1 arası; küçük
 * dalgalanmalar sinüslerle üretilir ki rastgelelik olmadan doğal görünsün.
 */
function buildCandles(count: number): Candle[] {
  const closes = Array.from({ length: count }, (_, i) => {
    const t = count > 1 ? i / (count - 1) : 0;
    return 0.6 - 0.42 * Math.sin(Math.PI * t) + 0.3 * t + 0.045 * Math.sin(i * 2.7) + 0.02 * Math.cos(i * 1.3);
  });
  return closes.map((close, i) => {
    const open = i ? closes[i - 1] : close + 0.03;
    const wick = 0.025 + 0.025 * Math.abs(Math.sin(i * 1.7));
    return { open, close, high: Math.max(open, close) + wick, low: Math.min(open, close) - wick };
  });
}

function Coin({ x, y, r, silver }: { x: number; y: number; r: number; silver?: boolean }) {
  const id = silver ? 'waCoinS' : 'waCoinG';
  const edge = silver ? '#7D8592' : GOLD_DEEP;
  return (
    <G>
      <Circle cx={x} cy={y + r * 0.12} r={r} fill="#000000" opacity={0.35} />
      <Circle cx={x} cy={y} r={r} fill={`url(#${id})`} stroke={edge} strokeWidth={r * 0.1} />
      <Circle cx={x} cy={y} r={r * 0.72} fill="none" stroke={edge} strokeWidth={r * 0.06} strokeDasharray="2 2" opacity={0.65} />
      <Path
        d={`M${x - r * 0.62} ${y - r * 0.28} A${r * 0.72} ${r * 0.72} 0 0 1 ${x - r * 0.12} ${y - r * 0.7}`}
        stroke="#FFFFFF"
        strokeOpacity={0.75}
        strokeWidth={r * 0.13}
        strokeLinecap="round"
        fill="none"
      />
    </G>
  );
}

function Sparkle({ x, y, s, opacity }: { x: number; y: number; s: number; opacity: number }) {
  return (
    <Path
      d={`M${x} ${y - s} C${x + s * 0.08} ${y - s * 0.25} ${x + s * 0.25} ${y - s * 0.08} ${x + s} ${y} C${x + s * 0.25} ${y + s * 0.08} ${x + s * 0.08} ${y + s * 0.25} ${x} ${y + s} C${x - s * 0.08} ${y + s * 0.25} ${x - s * 0.25} ${y + s * 0.08} ${x - s} ${y} C${x - s * 0.25} ${y - s * 0.08} ${x - s * 0.08} ${y - s * 0.25} ${x} ${y - s} Z`}
      fill={GOLD_LIGHT}
      opacity={opacity}
    />
  );
}

/**
 * Haftalık analiz görseli: alanın tamamını kaplayan altın mum grafiği (düşüş, dip, toparlanma),
 * destek (yeşil) ve direnç (kırmızı) bantları, hacim çubukları, altın ışıma, parıltılar ve geniş
 * görünümde altın/gümüş sikkeler. Genişlik ölçülüp gerçek piksellerle çizilir; her oranda boşluk
 * kalmaz. Yazı solda, okunurluk için sol taraf hafifçe koyulaştırılır.
 */
export function WeeklyAnalysisArt({
  height: fixedHeight,
  eyebrow,
  title,
  summary,
  hero = false,
  style,
  accessibilityLabel,
  children,
}: {
  height: number;
  eyebrow?: string;
  title?: string;
  /** Başlığın altında daha küçük punto metin (detay ekranında analiz özeti). */
  summary?: string;
  /** Detay ekranı: uzun başlık (analiz özeti) alt kısımda tam genişlikte; alt taraf koyulaştırılır. */
  hero?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Verilirse görsel ekran okuyucuya bu metinle tek parça okunur; yoksa süs sayılıp gizlenir. */
  accessibilityLabel?: string;
  /** Hero'da yazının altına, akış içinde eklenen içerik (ör. "Pro ile oku" düğmesi). */
  children?: React.ReactNode;
}) {
  const styles = useStyles();
  // Detay (hero) görünümünde yükseklik yazıya göre belirlenir; çizim ölçülen boyuta yapılır.
  const [size, setSize] = useState({ w: 0, h: 0 });
  const width = size.w;
  const height = hero ? size.h : fixedHeight;
  const compact = !hero && fixedHeight < 110;
  const lineStart = hero ? width * 0.72 : eyebrow || title ? width * 0.5 : 0;

  const art = useMemo(() => {
    if (!width || !height) return null;
    const count = Math.max(10, Math.round(width / CANDLE_PITCH));
    const candles = buildCandles(count);
    const pitch = width / count;
    const top = height * (compact ? 0.16 : 0.14);
    const bottom = height * (compact ? 0.1 : 0.16);
    const lo = Math.min(...candles.map((c) => c.low));
    const hi = Math.max(...candles.map((c) => c.high));
    const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom);
    const x = (i: number) => pitch * i + pitch / 2;
    const closes = candles.map((c, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(c.close).toFixed(1)}`).join(' ');
    const last = candles[candles.length - 1];
    const area = `${closes} L${width} ${y(last.close).toFixed(1)} L${width} ${height} L0 ${height} L0 ${y(candles[0].close).toFixed(1)} Z`;
    const support = lo + (hi - lo) * 0.14;
    const resistance = lo + (hi - lo) * 0.78;
    return { candles, pitch, y, x, closes, area, support, resistance, last, count };
  }, [width, height, compact]);

  return (
    <View
      style={[styles.stage, hero ? [styles.stageHero, { minHeight: fixedHeight }] : { height: fixedHeight }, style]}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        const h = Math.round(e.nativeEvent.layout.height);
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }}
      {...(accessibilityLabel
        ? { accessible: true, accessibilityRole: 'header' as const, accessibilityLabel }
        : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}
    >
      {art ? (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="waBg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#0B0E14" />
              <Stop offset="0.55" stopColor="#15161A" />
              <Stop offset="1" stopColor="#2B2312" />
            </LinearGradient>
            <RadialGradient id="waGlow" cx="80%" cy="20%" r="65%">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.38} />
              <Stop offset="0.5" stopColor={GOLD} stopOpacity={0.1} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="waGlow2" cx="35%" cy="100%" r="55%">
              <Stop offset="0" stopColor="#E3B23C" stopOpacity={0.16} />
              <Stop offset="1" stopColor="#E3B23C" stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id="waArea" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.32} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="waLine" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.35} />
              <Stop offset="1" stopColor={GOLD_LIGHT} stopOpacity={1} />
            </LinearGradient>
            <LinearGradient id="waReadBottom" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={STAGE} stopOpacity={0} />
              <Stop offset="0.35" stopColor={STAGE} stopOpacity={0.45} />
              <Stop offset="0.7" stopColor={STAGE} stopOpacity={0.88} />
              <Stop offset="1" stopColor={STAGE} stopOpacity={0.96} />
            </LinearGradient>
            <LinearGradient id="waRead" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={STAGE} stopOpacity={0.92} />
              <Stop offset="0.35" stopColor={STAGE} stopOpacity={0.6} />
              <Stop offset="0.62" stopColor={STAGE} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="waCoinG" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FBE7A1" />
              <Stop offset="0.5" stopColor="#E3B23C" />
              <Stop offset="1" stopColor="#A87718" />
            </LinearGradient>
            <LinearGradient id="waCoinS" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#F4F6F9" />
              <Stop offset="0.5" stopColor="#C9CED6" />
              <Stop offset="1" stopColor="#8A929E" />
            </LinearGradient>
          </Defs>

          <Rect width={width} height={height} fill="url(#waBg)" />
          <Rect width={width} height={height} fill="url(#waGlow)" />
          <Rect width={width} height={height} fill="url(#waGlow2)" />

          {/* Izgara */}
          {[0.25, 0.5, 0.75].map((f) => (
            <Line key={f} x1={0} y1={height * f} x2={width} y2={height * f} stroke="#FFFFFF" strokeOpacity={0.05} />
          ))}
          {Array.from({ length: Math.floor(width / 64) }, (_, i) => (
            <Line key={i} x1={(i + 1) * 64} y1={0} x2={(i + 1) * 64} y2={height} stroke="#FFFFFF" strokeOpacity={0.035} />
          ))}

          {/* Destek ve direnç bantları; yazının arkasında çizgi olmasın diye yazı alanından sonra başlar */}
          <Rect x={0} y={art.y(art.resistance) - 5} width={width} height={10} fill={RESISTANCE} opacity={0.1} />
          <Line x1={lineStart} y1={art.y(art.resistance)} x2={width} y2={art.y(art.resistance)} stroke={RESISTANCE} strokeWidth={1.2} strokeDasharray="6 4" opacity={0.85} />
          <Rect x={0} y={art.y(art.support) - 5} width={width} height={10} fill={SUPPORT} opacity={0.1} />
          <Line x1={lineStart} y1={art.y(art.support)} x2={width} y2={art.y(art.support)} stroke={SUPPORT} strokeWidth={1.2} strokeDasharray="6 4" opacity={0.85} />

          {/* Hacim */}
          {art.candles.map((c, i) => {
            const h = (compact ? 6 : 12) + Math.abs(Math.sin(i * 1.9)) * (compact ? 8 : 16);
            return (
              <Rect
                key={`v${i}`}
                x={art.x(i) - art.pitch * 0.32}
                y={height - h}
                width={art.pitch * 0.64}
                height={h}
                fill={c.close >= c.open ? GOLD : BEAR}
                opacity={0.18}
              />
            );
          })}

          <Path d={art.area} fill="url(#waArea)" />

          {/* Mumlar */}
          {art.candles.map((c, i) => {
            const up = c.close >= c.open;
            const color = up ? GOLD : BEAR;
            const bodyTop = art.y(Math.max(c.open, c.close));
            const bodyH = Math.max(1.5, Math.abs(art.y(c.open) - art.y(c.close)));
            return (
              <G key={i}>
                <Line x1={art.x(i)} y1={art.y(c.high)} x2={art.x(i)} y2={art.y(c.low)} stroke={color} strokeWidth={1.1} />
                <Rect x={art.x(i) - art.pitch * 0.3} y={bodyTop} width={art.pitch * 0.6} height={bodyH} rx={1} fill={color} />
              </G>
            );
          })}
          <Path d={art.closes} stroke="url(#waLine)" strokeWidth={1.8} fill="none" strokeLinejoin="round" />

          {/* Son fiyat noktası */}
          <Circle cx={art.x(art.count - 1)} cy={art.y(art.last.close)} r={9} fill={GOLD} opacity={0.18} />
          <Circle cx={art.x(art.count - 1)} cy={art.y(art.last.close)} r={4} fill={GOLD_LIGHT} stroke={GOLD} strokeWidth={1.5} />

          {/* Parıltılar */}
          <Sparkle x={width * 0.62} y={height * 0.2} s={compact ? 4 : 6} opacity={0.8} />
          <Sparkle x={width * 0.9} y={height * (compact ? 0.78 : 0.62)} s={compact ? 3 : 4} opacity={0.6} />
          <Sparkle x={width * 0.74} y={height * 0.08 + 6} s={3} opacity={0.5} />

          {/* Yazı tarafı okunurluk için koyulaştırılır */}
          <Rect width={width} height={height} fill={hero ? 'url(#waReadBottom)' : 'url(#waRead)'} />

          {/* Geniş görünümde sağ altta sikke yığını (başlık altta olduğunda gösterilmez) */}
          {compact || hero ? null : (
            <G>
              <Coin x={width - 64} y={height - 30} r={18} silver />
              <Coin x={width - 38} y={height - 26} r={22} />
            </G>
          )}
        </Svg>
      ) : null}

      {eyebrow || title || children ? (
        <View
          style={[styles.text, compact && styles.textCompact, hero && styles.textHero]}
          pointerEvents={children ? 'box-none' : 'none'}
        >
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          {title ? (
            <Text
              style={[styles.title, compact && styles.titleCompact, hero && styles.titleHero]}
              numberOfLines={compact ? 1 : 2}
            >
              {title}
            </Text>
          ) : null}
          {summary ? (
            <Text style={styles.summary} numberOfLines={5}>
              {summary}
            </Text>
          ) : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  stage: { overflow: 'hidden', backgroundColor: STAGE },
  // Hero: yazı alta yaslanır; kısa içerikte grafik üstte görünür kalır.
  stageHero: { justifyContent: 'flex-end' },
  text: { position: 'absolute', left: 16, top: 16, right: '40%', gap: 4 },
  textCompact: { top: 0, bottom: 0, justifyContent: 'center', gap: 2 },
  eyebrow: { color: GOLD, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: {
    color: '#F7F3EC',
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  titleCompact: { fontSize: 18, lineHeight: 22 },
  // Hero'da yazı akışta: görselin yüksekliğini belirler; grafik yazının arkasında kalır.
  textHero: { position: 'relative', left: 0, top: 0, right: 0, paddingTop: 18, paddingHorizontal: 16, paddingBottom: 18, gap: 4 },
  titleHero: { fontSize: 24, lineHeight: 30 },
  summary: { color: '#E9E3D6', fontSize: 15, lineHeight: 21, fontWeight: '600', marginTop: 4 },
}));
