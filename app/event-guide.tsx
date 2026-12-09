import {
  EVENT_GUIDES,
  EVENT_IMPORTANCE_LABELS,
  isEventGuideKey,
  type EventGuide,
} from '@/src/core/constants/economicEventGuides';
import { makeStyles, paddings, radii } from '@/src/core/theme';
import { MetalSymbol } from '@/src/domain/enums';
import { AppText } from '@/src/widgets/atoms/AppText';
import { FlagIcon } from '@/src/widgets/atoms/FlagIcon';
import { MetalIcon } from '@/src/widgets/atoms/MetalIcon';
import { useLocalSearchParams } from 'expo-router';
import React, { type ReactNode } from 'react';
import { View } from 'react-native';

const DISCLAIMER = 'Bilgilendirme amaçlıdır, yatırım tavsiyesi değildir.';
const ICON_SIZE = 26;

/** Önem derecesi: üç çubuk, dolu olanlar altın. */
function ImportanceMeter({ level }: { level: EventGuide['importance'] }) {
  const styles = useStyles();
  return (
    <View style={styles.importance} accessibilityLabel={EVENT_IMPORTANCE_LABELS[level]}>
      <View style={styles.bars}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={[styles.bar, { height: 4 + i * 3 }, i <= level && styles.barOn]} />
        ))}
      </View>
      <AppText variant="caption" style={styles.importanceText}>
        {EVENT_IMPORTANCE_LABELS[level]}
      </AppText>
    </View>
  );
}

/** Kur satırları için metal rozetiyle aynı boyda sembol rozeti ($, ₺). */
function CurrencyBadge({ symbol }: { symbol: string }) {
  const styles = useStyles();
  return (
    <View style={styles.currencyBadge}>
      <AppText variant="caption" style={styles.currencyText}>
        {symbol}
      </AppText>
    </View>
  );
}

function EffectRow({ icon, label, text }: { icon: ReactNode; label: string; text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.effectRow}>
      {icon}
      <AppText variant="body" style={styles.flex}>
        <AppText variant="bodyStrong">{label}: </AppText>
        <AppText variant="body" tone="secondary">
          {text}
        </AppText>
      </AppText>
    </View>
  );
}

/**
 * "Neden önemli?" alt sayfası (`?key=US-inflation`): verinin kısa özeti; altın, gümüş, dolar
 * endeksi ve dolar/TL'ye etkisi. Sayfa içeriği kadar açılır, bu yüzden metinler kısa tutulur.
 */
export default function EventGuideScreen() {
  const styles = useStyles();
  const { key } = useLocalSearchParams<{ key?: string }>();
  if (!isEventGuideKey(key)) return null;
  const guide = EVENT_GUIDES[key];

  const effects = [
    { label: 'Altın', text: guide.gold, icon: <MetalIcon symbol={MetalSymbol.XAU} size={ICON_SIZE} /> },
    { label: 'Gümüş', text: guide.silver, icon: <MetalIcon symbol={MetalSymbol.XAG} size={ICON_SIZE} /> },
    { label: 'Dolar endeksi (DXY)', text: guide.dxy, icon: <CurrencyBadge symbol="$" /> },
    { label: 'Dolar/TL', text: guide.usdtry, icon: <CurrencyBadge symbol="₺" /> },
  ];

  return (
    <View style={styles.root}>
      <View style={styles.hero}>
        <View style={styles.flag}>
          <FlagIcon country={guide.country} width={24} />
        </View>
        <View style={styles.flex}>
          <AppText variant="h2">{guide.title}</AppText>
          <AppText variant="caption" tone="secondary">
            {guide.source}
          </AppText>
        </View>
      </View>

      <View style={styles.tags}>
        <ImportanceMeter level={guide.importance} />
        <View style={styles.chips}>
          {guide.affects.map((a) => (
            <View key={a} style={styles.chip}>
              <AppText variant="caption" style={styles.chipText}>
                {a}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <AppText variant="body">{guide.why}</AppText>

      <View style={styles.effectCard}>
        {effects.map((e, i) => (
          <React.Fragment key={e.label}>
            {i > 0 ? <View style={styles.divider} /> : null}
            <EffectRow icon={e.icon} label={e.label} text={e.text} />
          </React.Fragment>
        ))}
      </View>

      <AppText variant="caption" tone="tertiary">
        {DISCLAIMER}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: {
    backgroundColor: colors.surface.canvas,
    padding: paddings.screen,
    paddingTop: paddings.xl,
    // Alt güvenli alan boşluğunu sayfa zaten ekler.
    paddingBottom: paddings.xs,
    gap: paddings.md,
  },
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm },
  flag: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.goldTint,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  tags: { gap: paddings.xs },
  importance: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: 4, borderRadius: 1, backgroundColor: colors.border.subtle },
  barOn: { backgroundColor: colors.brand.gold },
  importanceText: { color: colors.brand.goldDeep, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surface.goldTint,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  chipText: { color: colors.brand.goldDeep, fontWeight: '600' },
  effectCard: {
    padding: paddings.sm,
    gap: paddings.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  effectRow: { flexDirection: 'row', alignItems: 'flex-start', gap: paddings.sm },
  divider: { height: 1, backgroundColor: colors.border.subtle },
  currencyBadge: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.goldTint,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  currencyText: { color: colors.brand.goldDeep, fontWeight: '800', fontSize: 13 },
}));
