import { radii } from '@/src/core/theme';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const STAGE = '#0E1117';
const STAGE_TOP = '#1A1F2B';
const GOLD = '#F2C35C';
const GOLD_LIGHT = '#FBE7A1';
const GOLD_DEEP = '#9A6B12';
const DIM = '#3A4152';
const HEIGHT = 176;
const COLS = 8;
const ROWS = 5;

function Sparkle({ x, y, s, opacity }: { x: number; y: number; s: number; opacity: number }) {
  return (
    <Path
      d={`M${x} ${y - s} C${x + s * 0.08} ${y - s * 0.25} ${x + s * 0.25} ${y - s * 0.08} ${x + s} ${y} C${x + s * 0.25} ${y + s * 0.08} ${x + s * 0.08} ${y + s * 0.25} ${x} ${y + s} C${x - s * 0.08} ${y + s * 0.25} ${x - s * 0.25} ${y + s * 0.08} ${x - s} ${y} C${x - s * 0.25} ${y - s * 0.08} ${x - s * 0.08} ${y - s * 0.25} ${x} ${y - s} Z`}
      fill={GOLD_LIGHT}
      opacity={opacity}
    />
  );
}

/** Beş köşeli yıldız. */
function starPath(cx: number, cy: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${cx + radius * Math.cos(a)} ${cy + radius * Math.sin(a)}`;
  });
  return `M${points.join(' L')} Z`;
}

/**
 * Zekât ekranının başlık görseli: koyu sahnede hilal ve yıldız (hicri yıl), sağda 40 sikkelik ızgara;
 * biri altın ve parlıyor: "kırkta bir". Genişlik ölçülür; ızgara her genişlikte sağa yaslı sığar.
 */
export function ZakatHeroArt({ dueText }: { dueText?: string }) {
  const [width, setWidth] = useState(0);
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // Izgara: sağ yarı, en fazla 25 px aralık; yükseklik 5 satıra yeter.
  const pitch = Math.min((width * 0.5) / COLS, (HEIGHT - 44) / ROWS, 25);
  const gridW = pitch * COLS;
  const gridX = width - gridW - 16;
  const gridY = (HEIGHT - pitch * ROWS) / 2;
  const r = pitch * 0.36;
  // Parlayan sikke: son satırın ortasına yakın, ışıma kenara taşmasın.
  const hi = { col: COLS - 3, row: ROWS - 2 };
  const hx = gridX + pitch * (hi.col + 0.5);
  const hy = gridY + pitch * (hi.row + 0.5);

  return (
    <View
      style={styles.stage}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="image"
      accessibilityLabel="Kırk sikkeden biri altın: zekât, malın kırkta biridir"
    >
      {width > 0 ? (
        <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="zkBg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={STAGE_TOP} />
              <Stop offset="1" stopColor={STAGE} />
            </LinearGradient>
            <RadialGradient id="zkGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.55} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="zkMoonGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={GOLD_LIGHT} stopOpacity={0.22} />
              <Stop offset="1" stopColor={GOLD_LIGHT} stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id="zkCoin" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={GOLD_LIGHT} />
              <Stop offset="0.55" stopColor={GOLD} />
              <Stop offset="1" stopColor={GOLD_DEEP} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={HEIGHT} fill="url(#zkBg)" />

          {/* Hilal ve yıldız: sol üstte, yazının arkasında hafif ışıma. */}
          <Circle cx={width * 0.2} cy={46} r={64} fill="url(#zkMoonGlow)" />
          <Circle cx={width * 0.2 - 6} cy={42} r={22} fill={GOLD} />
          <Circle cx={width * 0.2 + 3} cy={36} r={19} fill={STAGE_TOP} />
          <Path d={starPath(width * 0.2 + 18, 40, 7)} fill={GOLD_LIGHT} />

          {/* 40 sikke; biri altın. */}
          <G>
            {Array.from({ length: COLS * ROWS }, (_, i) => {
              const col = i % COLS;
              const row = Math.floor(i / COLS);
              if (col === hi.col && row === hi.row) return null;
              return (
                <Circle
                  key={i}
                  cx={gridX + pitch * (col + 0.5)}
                  cy={gridY + pitch * (row + 0.5)}
                  r={r}
                  fill="none"
                  stroke={DIM}
                  strokeWidth={1.4}
                />
              );
            })}
          </G>
          <Circle cx={hx} cy={hy} r={pitch * 1.6} fill="url(#zkGlow)" />
          <Circle cx={hx} cy={hy + r * 0.12} r={r * 1.45} fill="#000000" opacity={0.35} />
          <Circle cx={hx} cy={hy} r={r * 1.45} fill="url(#zkCoin)" stroke={GOLD_DEEP} strokeWidth={1.2} />
          <Circle cx={hx} cy={hy} r={r * 1} fill="none" stroke={GOLD_DEEP} strokeWidth={0.8} strokeDasharray="1.5 1.5" />

          <Sparkle x={gridX - 8} y={gridY + 4} s={5} opacity={0.7} />
          <Sparkle x={hx + pitch * 1.3} y={hy - pitch * 1.1} s={6} opacity={0.9} />
          <Sparkle x={width * 0.42} y={HEIGHT - 26} s={4} opacity={0.5} />
        </Svg>
      ) : null}

      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulse,
            {
              left: hx - pitch * 1.1,
              top: hy - pitch * 1.1,
              width: pitch * 2.2,
              height: pitch * 2.2,
              borderRadius: pitch * 1.1,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) }],
            },
          ]}
        />
      ) : null}

      <View style={[styles.copy, width > 0 && { maxWidth: gridX - 30 }]} pointerEvents="none">
        <Text style={styles.eyebrow}>KIRKTA BİR</Text>
        <Text style={styles.title}>Zekât</Text>
        <Text style={styles.summary} numberOfLines={2}>
          {dueText ?? 'Malının %2,5’i, her hicri yılda'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: HEIGHT, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: STAGE },
  pulse: { position: 'absolute', borderWidth: 2, borderColor: GOLD_LIGHT },
  copy: { position: 'absolute', left: 18, bottom: 18, maxWidth: '46%' },
  eyebrow: { color: GOLD, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#FFFFFF', fontSize: 26, lineHeight: 31, fontWeight: '800', marginTop: 2 },
  summary: { color: '#E9E3D6', fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 2 },
});
