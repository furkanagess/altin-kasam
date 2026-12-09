import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

export function LockIcon({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={4} y={10.5} width={16} height={11} rx={3} fill={color} />
      <Path d="M7.5 10.5V7.5a4.5 4.5 0 0 1 9 0v3" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" />
    </Svg>
  );
}
