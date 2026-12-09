import { makeStyles, radii, useTheme } from '@/src/core/theme';
import type { ReelSummary } from '@/src/domain/models';
import { formatRelativeTr, formatVideoDuration, formatVideoTimestamp } from '@/src/utils/format';
import { AppText } from '@/src/widgets/atoms/AppText';
import React from 'react';
import { Image, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export const ALTIN_KASAM_INSTAGRAM_URL = 'https://www.instagram.com/altinkasam_/';

/** Kapak 9:16; çerçeve biraz daha kısa, üst ve alttaki boşluk kırpılır, başlık ortada kalır. */
export const REEL_TILE_RATIO = 1.4;
/** Çerçeve kalınlığı + iç boşluk, her iki yanda. */
const FRAME_INSET = 3;
/** Süre rozeti kapak görselinin üstünde; temadan bağımsız koyu zemin, beyaz yazı. */
const DURATION_BG = 'rgba(20, 24, 31, 0.72)';
const DURATION_FG = '#FFFFFF';

type Props = {
  reel: ReelSummary;
  seen: boolean;
  onPress: () => void;
  /** Sayı verilirse sabit genişlik (yatay şerit); verilmezse bulunduğu sütunu doldurur (ızgara). */
  width?: number;
};

/** Reels kapağı: görülmemişse altın çerçeve ve nokta, altında yayın zamanı. */
export function ReelTile({ reel, seen, onPress, width }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const coverSize =
    width != null
      ? { width: width - FRAME_INSET * 2, height: (width - FRAME_INSET * 2) * REEL_TILE_RATIO }
      : styles.fluidCover;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, width != null && { width }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${reel.title}${seen ? '' : ', yeni'}${reel.durationSec ? `, ${formatVideoDuration(reel.durationSec)}` : ''}`}
      accessibilityHint="Reels özetini açar"
    >
      <View style={[styles.frame, seen ? styles.frameSeen : styles.frameNew]}>
        <View style={[styles.cover, coverSize]}>
          {/* Kapakta "Cevabı izle" düğmesi zaten var; oynat işareti yalnızca yer tutucuda. */}
          {reel.coverUrl ? (
            <Image source={{ uri: reel.coverUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={styles.placeholder}>
              <AppText variant="caption" style={styles.placeholderText} numberOfLines={5}>
                {reel.title}
              </AppText>
              <View style={styles.play}>
                <Svg width={10} height={10} viewBox="0 0 24 24">
                  <Path d="M7 4.5v15l12.5-7.5z" fill={colors.brand.gold} />
                </Svg>
              </View>
            </View>
          )}
        </View>
      </View>
      <View style={styles.metaRow}>
        {seen ? null : <View style={styles.dot} />}
        <AppText variant="caption" tone={seen ? 'tertiary' : 'secondary'} numberOfLines={1} style={styles.flex}>
          {formatRelativeTr(reel.publishedAt)}
        </AppText>
        {/* Sabit genişlikli dar şeritte tarih kesilmesin diye süre yalnızca ızgarada. */}
        {reel.durationSec && width == null ? (
          <AppText variant="caption" tone="tertiary" style={styles.durationMeta}>
            {formatVideoTimestamp(reel.durationSec)}
          </AppText>
        ) : null}
      </View>

    </Pressable>
  );
}

/**
 * Tam 9:16 kapağın sağ üst köşesinde video süresi ("0:45"); alt köşelerde kapağın kendi düğmeleri var.
 * Izgaradaki kırpılmış kapakta köşe boş kalmadığından orada süre tarih satırında yazılır.
 */
export function ReelDurationBadge({ seconds }: { seconds: number }) {
  const styles = useStyles();
  return (
    <View style={styles.duration} pointerEvents="none">
      <Svg width={7} height={7} viewBox="0 0 24 24">
        <Path d="M6 3.5v17l15-8.5z" fill={DURATION_FG} />
      </Svg>
      <AppText variant="caption" style={styles.durationText}>
        {formatVideoTimestamp(seconds)}
      </AppText>
    </View>
  );
}

/** Yükleme sırasında kapakla aynı ölçüde soluk kutu; sayfa veri gelince kaymaz. */
export function ReelTileSkeleton({ width }: { width?: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.tile, width != null && { width }]}>
      <View
        style={[
          styles.skeleton,
          width != null ? { height: (width - FRAME_INSET * 2) * REEL_TILE_RATIO + FRAME_INSET * 2 } : styles.fluidCover,
        ]}
      />
      <View style={styles.skeletonLine} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tile: { gap: 6 },
  pressed: { opacity: 0.85 },
  frame: { borderRadius: radii.md + FRAME_INSET, borderWidth: 2, padding: 1 },
  frameNew: { borderColor: colors.brand.gold },
  frameSeen: { borderColor: colors.border.subtle },
  cover: {
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surface.muted,
  },
  fluidCover: { width: '100%', aspectRatio: 1 / REEL_TILE_RATIO },
  image: { width: '100%', height: '100%' },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    padding: 8,
    backgroundColor: colors.surface.goldTint,
  },
  placeholderText: { fontWeight: '700', color: colors.text.primary },
  play: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
    backgroundColor: colors.surface.inverse,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand.gold },
  durationMeta: { fontVariant: ['tabular-nums'] },
  duration: {
    position: 'absolute',
    right: 5,
    top: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radii.pill,
    backgroundColor: DURATION_BG,
  },
  durationText: { color: DURATION_FG, fontSize: 10, lineHeight: 14, fontWeight: '700' },
  flex: { flex: 1 },
  skeleton: { borderRadius: radii.md + FRAME_INSET, backgroundColor: colors.surface.muted },
  skeletonLine: { height: 10, width: '60%', borderRadius: 5, backgroundColor: colors.surface.muted },
}));
