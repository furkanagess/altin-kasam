import { makeStyles, paddings, radii } from '@/src/core/theme';
import type { ReelSummary } from '@/src/domain/models';
import { formatRelativeTr } from '@/src/utils/format';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Badge } from '@/src/widgets/atoms/Badge';
import React from 'react';
import { Image, Pressable, View } from 'react-native';

const COVER_WIDTH = 104;
/** Kartta özetten yalnızca ilk maddeler; tamamı detay ekranında. */
const PREVIEW_POINTS = 2;

type Props = {
  reel: ReelSummary;
  seen: boolean;
  onPress: () => void;
};

/** Topluluk sekmesinin başında en son reels: kapak, başlık ve özetin ilk maddeleri. */
export function ReelFeaturedCard({ reel, seen, onPress }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, !seen && styles.cardNew, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Son reels${seen ? '' : ', yeni'}: ${reel.title}`}
      accessibilityHint="Reels özetini açar"
    >
      <View style={styles.cover}>
        {reel.coverUrl ? <Image source={{ uri: reel.coverUrl }} style={styles.image} resizeMode="cover" /> : null}
      </View>
      <View style={styles.body}>
        <View style={styles.meta}>
          <AppText variant="caption" tone="gold" style={styles.kicker} numberOfLines={1}>
            {`SON REELS · ${formatRelativeTr(reel.publishedAt).toLocaleUpperCase('tr-TR')}`}
          </AppText>
          {seen ? null : <Badge label="Yeni" tone="gold" />}
        </View>
        <AppText variant="h3" numberOfLines={3}>
          {reel.title}
        </AppText>
        <View style={styles.points}>
          {reel.points.slice(0, PREVIEW_POINTS).map((point, i) => (
            <View key={i} style={styles.pointRow}>
              <AppText variant="caption" tone="gold">
                •
              </AppText>
              <AppText variant="caption" tone="secondary" numberOfLines={2} style={styles.flex}>
                {point}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" tone="gold" style={styles.more}>
          Özeti oku ›
        </AppText>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: 'row',
    gap: paddings.sm,
    padding: paddings.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
    backgroundColor: colors.surface.goldTint,
  },
  cardNew: { borderColor: colors.brand.gold },
  pressed: { opacity: 0.85 },
  cover: {
    width: COVER_WIDTH,
    aspectRatio: 9 / 16,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surface.muted,
  },
  image: { width: '100%', height: '100%' },
  body: { flex: 1, gap: 6, paddingVertical: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { flexShrink: 1, letterSpacing: 0.6, fontWeight: '700' },
  points: { gap: 4 },
  pointRow: { flexDirection: 'row', gap: 6 },
  flex: { flex: 1 },
  more: { fontWeight: '600', marginTop: 'auto' },
}));
