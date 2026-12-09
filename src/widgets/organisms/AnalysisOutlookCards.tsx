import { ANALYSIS_METAL_LABELS, OUTLOOK_LABELS } from '@/src/core/constants/analysis';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { MetalSymbol } from '@/src/domain/enums';
import type { AnalysisOutlook, WeeklyAnalysis } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { MetalIcon } from '@/src/widgets/atoms/MetalIcon';
import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type Outlook = WeeklyAnalysis['outlook'][number];

/** Yön göstergesinin sırası: soldan sağa düşüş, yatay, yükseliş. */
const SCALE: AnalysisOutlook[] = ['down', 'neutral', 'up'];
const SCALE_LABELS: Record<AnalysisOutlook, string> = { down: 'Düşüş', neutral: 'Yatay', up: 'Yükseliş' };

/** Yön oku: yükselişte yukarı-sağ, düşüşte aşağı-sağ, yatayda sağ. */
function DirectionArrow({ direction, color, size = 14 }: { direction: AnalysisOutlook; color: string; size?: number }) {
  const d =
    direction === 'up'
      ? 'M5 15 L11 9 L14 12 L19 7 M14 7 H19 V12'
      : direction === 'down'
        ? 'M5 9 L11 15 L14 12 L19 17 M14 17 H19 V12'
        : 'M4 12 H19 M15 8 L19 12 L15 16';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * Haftalık analizin "Haftalık beklenti" bölümü: metal başına kart. Üstte metal ikonu, adı ve renkli yön
 * etiketi (oklu); ortada düşüş–yatay–yükseliş ölçeğinde seçili yön; altta analistin kısa notu.
 */
export function AnalysisOutlookCards({ outlook }: { outlook: Outlook[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const tone: Record<AnalysisOutlook, { fg: string; bg: string }> = {
    up: { fg: colors.semantic.up, bg: colors.semantic.upSoft },
    down: { fg: colors.semantic.down, bg: colors.semantic.downSoft },
    neutral: { fg: colors.text.secondary, bg: colors.surface.muted },
  };

  return (
    <View style={styles.root}>
      {outlook.map((o) => {
        const t = tone[o.direction];
        return (
          <View
            key={o.metal}
            style={[styles.card, { borderLeftColor: t.fg }]}
            accessible
            accessibilityLabel={`${ANALYSIS_METAL_LABELS[o.metal]}: ${OUTLOOK_LABELS[o.direction]}${o.note ? `. ${o.note}` : ''}`}
          >
            <View style={styles.head}>
              <MetalIcon symbol={o.metal === 'gold' ? MetalSymbol.XAU : MetalSymbol.XAG} size={30} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{ANALYSIS_METAL_LABELS[o.metal]}</AppText>
                <AppText variant="caption" tone="tertiary">
                  Haftalık yön
                </AppText>
              </View>
              <View style={[styles.chip, { backgroundColor: t.bg }]}>
                <DirectionArrow direction={o.direction} color={t.fg} />
                <AppText variant="caption" style={[styles.chipText, { color: t.fg }]}>
                  {OUTLOOK_LABELS[o.direction]}
                </AppText>
              </View>
            </View>

            {/* Düşüş – yatay – yükseliş ölçeği; seçili yön renkli. */}
            <View style={styles.scale}>
              {SCALE.map((step) => {
                const active = step === o.direction;
                return (
                  <View key={step} style={styles.scaleStep}>
                    <View style={[styles.scaleBar, active && { backgroundColor: tone[step].fg }]} />
                    <AppText
                      variant="caption"
                      style={[styles.scaleLabel, active ? { color: tone[step].fg, fontWeight: '700' } : null]}
                    >
                      {SCALE_LABELS[step]}
                    </AppText>
                  </View>
                );
              })}
            </View>

            {o.note ? (
              <AppText variant="body" tone="secondary" style={styles.note}>
                {o.note}
              </AppText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: paddings.xs },
  flex: { flex: 1 },
  card: {
    gap: paddings.sm,
    padding: paddings.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
  },
  chipText: { fontWeight: '700' },
  scale: { flexDirection: 'row', gap: 4 },
  scaleStep: { flex: 1, gap: 4 },
  scaleBar: { height: 4, borderRadius: 2, backgroundColor: colors.surface.muted },
  scaleLabel: { fontSize: 10, lineHeight: 13, textAlign: 'center', color: colors.text.tertiary },
  note: { lineHeight: 22 },
}));
