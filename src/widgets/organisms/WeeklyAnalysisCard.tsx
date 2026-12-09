import { ANALYSIS_METAL_LABELS, OUTLOOK_LABELS, OUTLOOK_TONES } from '@/src/core/constants/analysis';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { WeeklyAnalysis } from '@/src/domain/models';
import { formatWeekRange } from '@/src/utils/format';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Badge } from '@/src/widgets/atoms/Badge';
import { LockIcon } from '@/src/widgets/atoms/LockIcon';
import { ProMark } from '@/src/widgets/atoms/ProMark';
import { WeeklyAnalysisArt } from '@/src/widgets/organisms/WeeklyAnalysisArt';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  analysis: WeeklyAnalysis;
  onPress: () => void;
  /** Liste satırında (önceki haftalar) kısa görünüm. */
  compact?: boolean;
  /** Yalnızca hafta tarihi (ör. Analiz sekmesindeki önceki haftalar). */
  dateOnly?: boolean;
  /** Yatay listedeki kutu (Analiz sekmesindeki önceki haftalar): yalnızca tarih (Pro işareti bölüm başlığında). */
  tile?: boolean;
  /** Pro'ya özel (en güncel hafta): kilit işareti, özet gizli; dokunma davranışı üst bileşende. */
  locked?: boolean;
};

/** Haftalık analizin özeti: hafta, başlık, metal başına beklenti ve "Devamını oku". */
export function WeeklyAnalysisCard({ analysis, onPress, compact, dateOnly, tile, locked }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (tile) {
    const week = formatWeekRange(analysis.weekStart);
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, styles.tile, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${week} haftalık analiz${locked ? ', Pro' : ''}`}
      >
        <AppText variant="bodyStrong" tone="gold">
          {week}
        </AppText>
        <AppText variant="bodyStrong" tone="gold">
          ›
        </AppText>
      </Pressable>
    );
  }
  if (dateOnly) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.dateOnly, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${formatWeekRange(analysis.weekStart)} haftalık analiz${locked ? ', Pro' : ''}`}
      >
        <AppText variant="caption" tone="gold" style={[styles.week, styles.flex]}>
          {formatWeekRange(analysis.weekStart).toLocaleUpperCase('tr-TR')}
        </AppText>
        {locked ? <ProMark /> : null}
        <AppText variant="bodyStrong" tone="gold">
          ›
        </AppText>
      </Pressable>
    );
  }
  if (!compact) {
    // Öne çıkan (aktif hafta) kart: yalnızca görsel ve üstündeki hafta tarihi.
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${formatWeekRange(analysis.weekStart)} haftalık analiz${locked ? ', Pro' : ''}`}
      >
        {/* Detaydaki görselle aynı düzen: üstte "HAFTALIK ANALİZ", altında tarih, en altta eylem. */}
        <WeeklyAnalysisArt hero height={0} eyebrow="HAFTALIK ANALİZ" title={formatWeekRange(analysis.weekStart)}>
          {locked ? (
            <View style={styles.lockPill}>
              <LockIcon color={colors.text.onGold} />
              <Text style={styles.lockText}>Pro ile oku</Text>
            </View>
          ) : (
            <View style={styles.readPill}>
              <Text style={styles.readText}>Oku ›</Text>
            </View>
          )}
        </WeeklyAnalysisArt>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${formatWeekRange(analysis.weekStart)} haftalık analiz: ${analysis.summary}${locked ? ', Pro' : ''}`}
    >
      <View style={styles.meta}>
        <AppText variant="caption" tone="gold" style={styles.week}>
          {formatWeekRange(analysis.weekStart).toLocaleUpperCase('tr-TR')}
        </AppText>
        {locked ? <ProMark /> : null}
      </View>
      <AppText variant="bodyStrong" numberOfLines={2}>
        {analysis.summary}
      </AppText>
      {locked ? null : <View style={styles.outlook}>
        {analysis.outlook.map((o) => (
          <Badge
            key={o.metal}
            label={`${ANALYSIS_METAL_LABELS[o.metal]}: ${OUTLOOK_LABELS[o.direction]}`}
            tone={OUTLOOK_TONES[o.direction]}
          />
        ))}
      </View>}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    gap: paddings.xs,
    padding: paddings.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
  banner: { borderRadius: radii.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.brand.goldSoft },
  // Öne çıkan kartın altındaki eylem: kilitliyse altın "Pro ile oku", değilse "Oku".
  lockPill: {
    alignSelf: 'flex-start',
    marginTop: paddings.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.brand.gold,
  },
  lockText: { color: colors.text.onGold, fontSize: 13, fontWeight: '800' },
  readPill: {
    alignSelf: 'flex-start',
    marginTop: paddings.sm,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  readText: { color: '#F7F3EC', fontSize: 13, fontWeight: '700' },
  tile: { flexDirection: 'row', alignItems: 'center', gap: paddings.xs, paddingVertical: paddings.sm },
  pressed: { opacity: 0.85 },
  dateOnly: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.xs,
    paddingVertical: paddings.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.subtle,
  },
  flex: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: paddings.xs },
  week: { letterSpacing: 0.6, fontWeight: '700' },
  outlook: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 },
}));
