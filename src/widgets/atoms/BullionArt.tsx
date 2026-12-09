import React from 'react';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

/**
 * Altın birimlerinin ve kasanın "madeni" çizimleri: düz renk yerine metal degradeleri, tırtıllı kenar, kabartma,
 * pah (bevel) ve parlama. Nesne renkleri temaya göre değişmez (altın her temada altın); koyu zeminde de kenarı
 * seçilsin diye her nesnenin dışında ince açık bir kontur vardır. Gradyan kimlikleri her `Svg` kökünde
 * ayrı kapsamdadır, aynı çizim yan yana çok kez kullanılabilir.
 */

type MetalTone = { hi: string; mid: string; lo: string; edge: string; deep: string; shine: string };

const GOLD: MetalTone = {
  hi: '#FFF1BE',
  mid: '#E9B949',
  lo: '#B07A1E',
  edge: '#8A5A12',
  deep: '#6E450A',
  shine: '#FFFBEA',
};
const SILVER: MetalTone = {
  hi: '#FFFFFF',
  mid: '#CDD3DC',
  lo: '#8E97A5',
  edge: '#68717F',
  deep: '#4F5763',
  shine: '#FFFFFF',
};

/** Sikkenin tırtıllı kenarı: merkez 50,50, r 45.5 → 48.5 arası 72 kısa çentik. */
const REEDS = (() => {
  let d = '';
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    d += `M${(50 + c * 45.6).toFixed(2)} ${(50 + s * 45.6).toFixed(2)}L${(50 + c * 48.6).toFixed(2)} ${(50 + s * 48.6).toFixed(2)}`;
  }
  return d;
})();

/** Göbekteki defne çelengi: iki yanda küçük yapraklar. */
const LAUREL = (() => {
  let d = '';
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 6; i++) {
      // 200° ile 340° arası (alt yay), her yaprak yaya teğet küçük bir damla.
      const t = (i + 0.5) / 6;
      const a = side < 0 ? Math.PI * (0.62 + t * 0.5) : Math.PI * (0.38 - t * 0.5);
      const x = 50 + Math.cos(a) * 27;
      const y = 50 + Math.sin(a) * 27;
      const tx = -Math.sin(a) * side * -1;
      const ty = Math.cos(a) * side * -1;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      const L = 6;
      const W = 2.6;
      const x2 = x + tx * L;
      const y2 = y + ty * L;
      d += `M${x.toFixed(2)} ${y.toFixed(2)}Q${(x + tx * L * 0.5 + nx * W).toFixed(2)} ${(y + ty * L * 0.5 + ny * W).toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}Q${(x + tx * L * 0.5 - nx * W).toFixed(2)} ${(y + ty * L * 0.5 - ny * W).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}Z`;
    }
  }
  return d;
})();

/** Darphane sikkesi: tırtıllı kenar, pahlı kenar halkası, kabartma yıldız ve defne, sol üstten parlama. */
export function CoinArt({ size = 40, metal = 'gold' }: { size?: number; metal?: 'gold' | 'silver' }) {
  const m = metal === 'silver' ? SILVER : GOLD;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="rim" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <Stop offset="0" stopColor={m.hi} />
          <Stop offset="0.45" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.lo} />
        </LinearGradient>
        <LinearGradient id="rimIn" x1="0.85" y1="0.95" x2="0.15" y2="0.1">
          <Stop offset="0" stopColor={m.hi} />
          <Stop offset="0.5" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.lo} />
        </LinearGradient>
        <RadialGradient id="field" cx="0.4" cy="0.35" r="0.75">
          <Stop offset="0" stopColor={m.hi} />
          <Stop offset="0.55" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.lo} />
        </RadialGradient>
        <LinearGradient id="gloss" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={m.shine} stopOpacity={0.7} />
          <Stop offset="0.5" stopColor={m.shine} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {/* Tırtıllı dış kenar */}
      <Circle cx={50} cy={50} r={49} fill={m.edge} />
      <Path d={REEDS} stroke={m.lo} strokeWidth={1.6} />
      {/* Pahlı kenar halkası: ışık sol üstten, iç kenar ters yönde gölgeli */}
      <Circle cx={50} cy={50} r={44.5} fill="url(#rim)" />
      <Circle cx={50} cy={50} r={37} fill="url(#rimIn)" />
      <Circle cx={50} cy={50} r={34.5} fill="url(#field)" />
      {/* Kabartma: önce koyu gölge (sağ alta kayık), sonra parlak yüzey */}
      <G translateX={0.9} translateY={1.1}>
        <Polygon points="50,33 54.6,44 66.4,44.6 57.2,52 60.4,63.4 50,57 39.6,63.4 42.8,52 33.6,44.6 45.4,44" fill={m.deep} opacity={0.55} />
        <Path d={LAUREL} fill={m.deep} opacity={0.5} />
      </G>
      <Polygon points="50,33 54.6,44 66.4,44.6 57.2,52 60.4,63.4 50,57 39.6,63.4 42.8,52 33.6,44.6 45.4,44" fill={m.mid} />
      <Path d={LAUREL} fill={m.mid} />
      <Polygon points="50,33 54.6,44 50,46" fill={m.hi} opacity={0.8} />
      {/* Parlama */}
      <Ellipse cx={36} cy={30} rx={22} ry={12} fill="url(#gloss)" transform="rotate(-35 36 30)" />
      <Circle cx={50} cy={50} r={49} fill="none" stroke={m.shine} strokeOpacity={0.35} strokeWidth={1} />
    </Svg>
  );
}

/** Dökme külçe: üst yüzey, eğimli ön yüz, damga çerçevesi içinde ayar yazısı; kenarlarda pah ışığı. */
export function GoldBarArt({ width = 48 }: { width?: number }) {
  const m = GOLD;
  return (
    <Svg width={width} height={(width * 70) / 120} viewBox="0 0 120 70">
      <Defs>
        <LinearGradient id="front" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={m.hi} />
          <Stop offset="0.35" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.lo} />
        </LinearGradient>
        <LinearGradient id="top" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={m.mid} />
          <Stop offset="0.5" stopColor={m.shine} />
          <Stop offset="1" stopColor={m.mid} />
        </LinearGradient>
        <LinearGradient id="side" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={m.lo} />
          <Stop offset="1" stopColor={m.deep} />
        </LinearGradient>
      </Defs>
      {/* Gölge */}
      <Ellipse cx={60} cy={66} rx={54} ry={3.5} fill="#000" opacity={0.18} />
      {/* Yan yüzler */}
      <Polygon points="26,8 20,24 6,64 12,64" fill="url(#side)" />
      <Polygon points="94,8 100,24 114,64 108,64" fill="url(#side)" />
      {/* Üst yüzey */}
      <Polygon points="26,8 94,8 100,24 20,24" fill="url(#top)" stroke={m.edge} strokeWidth={1.2} strokeLinejoin="round" />
      {/* Ön yüz */}
      <Polygon points="20,24 100,24 114,64 6,64" fill="url(#front)" stroke={m.edge} strokeWidth={1.4} strokeLinejoin="round" />
      {/* Pah ışığı */}
      <Path d="M21 25.5 H99" stroke={m.shine} strokeWidth={1.6} opacity={0.9} />
      {/* Damga */}
      <Polygon points="30,31 90,31 98,57 22,57" fill="none" stroke={m.edge} strokeWidth={1.2} opacity={0.7} />
      <SvgText x={60} y={47} fontSize={13} fontWeight="700" fill={m.deep} textAnchor="middle" opacity={0.85}>
        999.9
      </SvgText>
      <SvgText x={60} y={54.5} fontSize={6} fontWeight="700" fill={m.deep} textAnchor="middle" opacity={0.7} letterSpacing={1}>
        24 AYAR
      </SvgText>
    </Svg>
  );
}

/** Bilezik: arka yay koyu, ön yay parlak (derinlik); ön yüzde kazıma desen ve tek parlama çizgisi. */
export function BangleArt({ width = 46 }: { width?: number }) {
  const m = GOLD;
  return (
    <Svg width={width} height={(width * 64) / 100} viewBox="0 0 100 64">
      <Defs>
        <LinearGradient id="band" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={m.hi} />
          <Stop offset="0.5" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.lo} />
        </LinearGradient>
      </Defs>
      {/* Arka yay */}
      <Path d="M8 32 A42 24 0 0 1 92 32" fill="none" stroke={m.deep} strokeWidth={13} strokeLinecap="round" />
      <Path d="M8 32 A42 24 0 0 1 92 32" fill="none" stroke={m.lo} strokeWidth={9} strokeLinecap="round" />
      {/* Ön yay */}
      <Path d="M8 32 A42 24 0 0 0 92 32" fill="none" stroke={m.edge} strokeWidth={14} strokeLinecap="round" />
      <Path d="M8 32 A42 24 0 0 0 92 32" fill="none" stroke="url(#band)" strokeWidth={10.5} strokeLinecap="round" />
      {/* Kazıma desen */}
      <Path d="M8 32 A42 24 0 0 0 92 32" fill="none" stroke={m.deep} strokeWidth={2.2} strokeDasharray="1.5 5" opacity={0.55} />
      {/* Parlama */}
      <Path d="M20 45 Q40 54 62 53" fill="none" stroke={m.shine} strokeWidth={2.2} strokeLinecap="round" opacity={0.9} />
    </Svg>
  );
}

/** Çelik kasa: metal gövde, pahlı kapı, menteşeler, kadranlı şifre çarkı ve üç kollu kol. Her temada aynı. */
export function VaultArt({ size = 160 }: { size?: number }) {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r1 = i % 6 === 0 ? 11.2 : 12.6;
    return `M${(46 + Math.cos(a) * r1).toFixed(2)} ${(60 + Math.sin(a) * r1).toFixed(2)}L${(46 + Math.cos(a) * 14.6).toFixed(2)} ${(60 + Math.sin(a) * 14.6).toFixed(2)}`;
  }).join('');
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <LinearGradient id="body" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#4A5262" />
          <Stop offset="0.5" stopColor="#2A3039" />
          <Stop offset="1" stopColor="#161A20" />
        </LinearGradient>
        <LinearGradient id="door" x1="1" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#3A414E" />
          <Stop offset="1" stopColor="#1E232B" />
        </LinearGradient>
        <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={GOLD.hi} />
          <Stop offset="0.5" stopColor={GOLD.mid} />
          <Stop offset="1" stopColor={GOLD.lo} />
        </LinearGradient>
        <RadialGradient id="knob" cx="0.35" cy="0.3" r="0.8">
          <Stop offset="0" stopColor="#9BA4B3" />
          <Stop offset="0.6" stopColor="#535B69" />
          <Stop offset="1" stopColor="#2A3039" />
        </RadialGradient>
        <LinearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#B5BDC9" />
          <Stop offset="1" stopColor="#5E6674" />
        </LinearGradient>
      </Defs>
      {/* Yer gölgesi ve ayaklar */}
      <Ellipse cx={60} cy={110} rx={46} ry={4} fill="#000" opacity={0.22} />
      <Rect x={20} y={100} width={14} height={8} rx={2.5} fill="#161A20" />
      <Rect x={86} y={100} width={14} height={8} rx={2.5} fill="#161A20" />
      {/* Gövde */}
      <Rect x={10} y={10} width={100} height={92} rx={12} fill="url(#body)" />
      <Rect x={10.75} y={10.75} width={98.5} height={90.5} rx={11.5} fill="none" stroke="#7A8496" strokeOpacity={0.55} strokeWidth={1.5} />
      <Path d="M22 12 H98" stroke="#FFFFFF" strokeOpacity={0.18} strokeWidth={2} strokeLinecap="round" />
      {/* Menteşeler */}
      <Rect x={13} y={28} width={6} height={14} rx={2} fill="url(#steel)" />
      <Rect x={13} y={70} width={6} height={14} rx={2} fill="url(#steel)" />
      {/* Kapı: pahlı çerçeve, altın ince çıta */}
      <Rect x={21} y={20} width={80} height={72} rx={7} fill="#0F1216" />
      <Rect x={23} y={22} width={76} height={68} rx={6} fill="url(#door)" />
      <Rect x={26.5} y={25.5} width={69} height={61} rx={4.5} fill="none" stroke="url(#gold)" strokeWidth={1.4} />
      {/* Şifre kadranı */}
      <Circle cx={46} cy={60} r={17} fill="#0F1216" />
      <Circle cx={46} cy={60} r={15.6} fill="url(#gold)" />
      <Circle cx={46} cy={60} r={14.6} fill="#1E232B" />
      <Path d={ticks} stroke={GOLD.mid} strokeWidth={1.1} strokeLinecap="round" />
      <Circle cx={46} cy={60} r={8.5} fill="url(#knob)" stroke="#0F1216" strokeWidth={1} />
      <Path d="M46 52.6 V56" stroke={GOLD.hi} strokeWidth={1.6} strokeLinecap="round" />
      <Polygon points="46,41.6 44.2,38.6 47.8,38.6" fill={GOLD.mid} />
      {/* Kol: üç kollu çark */}
      <G>
        <Path d="M80 60 L80 47 M80 60 L91.3 66.5 M80 60 L68.7 66.5" stroke="url(#steel)" strokeWidth={3.2} strokeLinecap="round" />
        <Circle cx={80} cy={47} r={2.8} fill="url(#gold)" />
        <Circle cx={91.3} cy={66.5} r={2.8} fill="url(#gold)" />
        <Circle cx={68.7} cy={66.5} r={2.8} fill="url(#gold)" />
        <Circle cx={80} cy={60} r={5.2} fill="url(#knob)" stroke="#0F1216" strokeWidth={1} />
      </G>
      {/* Gövde parlaması */}
      <Path d="M16 30 Q16 16 30 15" stroke="#FFFFFF" strokeOpacity={0.22} strokeWidth={2.2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}
