import React from 'react';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

/** Instagram marka renkleri (sarıdan mora); düğme zemininde de kullanılır. */
export const INSTAGRAM_GRADIENT = ['#FEDA75', '#FA7E1E', '#D62976', '#962FBF', '#4F5BD5'] as const;

type Props = {
  size?: number;
  /**
   * `color`: marka gradyanlı kare logo (bağlantı/etiket yanında).
   * `mono`: tek renk çizgi logo (renkli zemin üstünde, ör. Instagram düğmesi).
   */
  variant?: 'color' | 'mono';
  /** `mono` çizgi rengi. */
  color?: string;
};

/** Instagram logosu (glyph): yuvarlatılmış kare, ortada lens, sağ üstte flaş noktası. */
export function InstagramIcon({ size = 20, variant = 'color', color = '#FFFFFF' }: Props) {
  if (variant === 'mono') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
        <Rect x={2.5} y={2.5} width={19} height={19} rx={5.5} stroke={color} strokeWidth={2} />
        <Circle cx={12} cy={12} r={4.3} stroke={color} strokeWidth={2} />
        <Circle cx={17.4} cy={6.6} r={1.25} fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
      <Defs>
        <RadialGradient id="ig-glyph" cx="0.28" cy="1.05" r="1.25">
          <Stop offset="0" stopColor={INSTAGRAM_GRADIENT[0]} />
          <Stop offset="0.25" stopColor={INSTAGRAM_GRADIENT[1]} />
          <Stop offset="0.55" stopColor={INSTAGRAM_GRADIENT[2]} />
          <Stop offset="0.8" stopColor={INSTAGRAM_GRADIENT[3]} />
          <Stop offset="1" stopColor={INSTAGRAM_GRADIENT[4]} />
        </RadialGradient>
      </Defs>
      <Rect width={24} height={24} rx={6.5} fill="url(#ig-glyph)" />
      <Rect x={5} y={5} width={14} height={14} rx={4.2} stroke="#FFFFFF" strokeWidth={1.8} />
      <Circle cx={12} cy={12} r={3.3} stroke="#FFFFFF" strokeWidth={1.8} />
      <Circle cx={16.1} cy={7.9} r={0.95} fill="#FFFFFF" />
    </Svg>
  );
}

/** Düğme zemini için yatay marka gradyanı; kapsayıcıyı tamamen doldurur. */
export function InstagramGradientFill({ radius = 0 }: { radius?: number }) {
  return (
    <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="ig-fill" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor={INSTAGRAM_GRADIENT[1]} />
          <Stop offset="0.45" stopColor={INSTAGRAM_GRADIENT[2]} />
          <Stop offset="0.8" stopColor={INSTAGRAM_GRADIENT[3]} />
          <Stop offset="1" stopColor={INSTAGRAM_GRADIENT[4]} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" rx={radius} fill="url(#ig-fill)" />
    </Svg>
  );
}
