import { EVENT_COUNTRY_LABELS } from '@/src/core/constants/economicCalendar';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { EconomicEvent } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { FlagIcon } from '@/src/widgets/atoms/FlagIcon';
import { ProMark } from '@/src/widgets/atoms/ProMark';
import { EventGuideButton } from '@/src/widgets/molecules/EventGuideButton';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const ZONE = 'Europe/Istanbul';
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });
const dayFormatter = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: ZONE });
const timeFormatter = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });

/** Türkiye takvimine göre "Bugün", "Dün", "18 gün önce". */
function relativeDay(at: string, now: number): string {
  const day = (t: number) => Date.parse(`${dayKey.format(t)}T00:00:00Z`);
  const diff = Math.round((day(now) - day(Date.parse(at))) / 86_400_000);
  if (diff <= 0) return 'Bugün';
  if (diff === 1) return 'Dün';
  return `${diff} gün önce`;
}

function ReportIcon({ color }: { color: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Path d="M6 3h9l4 4v14H6zM9 12h7M9 16h5" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

type Props = {
  event: EconomicEvent;
  /** Karta ya da rapor düğmesine dokununca (rapor ekranı). */
  onOpen: (event: EconomicEvent) => void;
  /** Rapor Pro içerik; ücretsiz planda düğmede kilit işareti. */
  locked?: boolean;
};

/**
 * Analiz sekmesindeki "Son açıklanan" kartı; "Sıradaki açıklama" kartıyla aynı düzen: üstte etiket
 * ve kaç gün önce, ortada bayrak ve olay, altta açıklanan değer (önceki ve beklentiyle) ve rapor düğmesi.
 */
export function RecentEconomicEventCard({ event, onOpen, locked }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [now] = useState(() => Date.now());
  const date = new Date(event.at);
  const when = `${dayFormatter.format(date)} · ${timeFormatter.format(date)}`;
  const result = event.result;
  const directionColor =
    result?.direction === 'up' ? colors.semantic.up : result?.direction === 'down' ? colors.semantic.down : colors.text.primary;

  return (
    <Pressable
      onPress={() => onOpen(event)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="Raporu açar"
      accessibilityLabel={[
        `Son açıklanan: ${EVENT_COUNTRY_LABELS[event.country]} ${event.title}`,
        when,
        result ? `açıklanan ${result.value}${result.previous ? `, önceki ${result.previous}` : ''}` : 'sonuç bekleniyor',
      ].join(', ')}
    >
      <View style={styles.top}>
        <AppText variant="caption" style={styles.eyebrow}>
          SON AÇIKLANAN
        </AppText>
        <View style={styles.chip}>
          <AppText variant="caption" style={styles.chipText}>
            {relativeDay(event.at, now)}
          </AppText>
        </View>
      </View>

      <View style={styles.main}>
        <View style={styles.flag}>
          <FlagIcon country={event.country} />
        </View>
        <View style={styles.flex}>
          <AppText variant="h3">{event.title}</AppText>
          <AppText variant="caption" tone="secondary">
            {[when, event.period].filter(Boolean).join(' · ')}
          </AppText>
          {result?.detail ? (
            <AppText variant="caption" tone="tertiary">
              {result.detail}
            </AppText>
          ) : null}
          <View style={styles.guide}>
            <EventGuideButton event={event} />
          </View>
        </View>
      </View>

      <View style={styles.bottom}>
        {result ? (
          <View style={styles.flex}>
            <View style={styles.valueRow}>
              <AppText variant="caption" tone="tertiary">
                Açıklanan
              </AppText>
              {result.direction === 'up' || result.direction === 'down' ? (
                <AppText variant="caption" style={[styles.arrow, { color: directionColor }]}>
                  {result.direction === 'up' ? '▲' : '▼'}
                </AppText>
              ) : null}
              <AppText variant="h3" style={styles.tabular}>
                {result.value}
              </AppText>
            </View>
            <AppText variant="caption" tone="tertiary" style={styles.tabular}>
              {[
                result.previous && result.previous !== result.value ? `önceki ${result.previous}` : null,
                event.expectation ? `beklenti ${event.expectation.value}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        ) : (
          <View style={[styles.flex, styles.pendingRow]}>
            <View style={styles.pendingDot} />
            <AppText variant="caption" tone="secondary" style={styles.pendingText}>
              Sonuç bekleniyor
            </AppText>
          </View>
        )}
        {result ? (
          <View style={styles.report}>
            <ReportIcon color={colors.brand.goldDeep} />
            <AppText variant="caption" style={styles.reportText}>
              Rapor
            </AppText>
            {locked ? <ProMark /> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.85 },
  guide: { marginTop: 6 },
  card: {
    gap: paddings.sm,
    padding: paddings.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.text.secondary, fontWeight: '800', letterSpacing: 1 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surface.muted,
  },
  chipText: { color: colors.text.secondary, fontWeight: '700' },
  main: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm },
  flag: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.muted,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingTop: paddings.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  arrow: { fontSize: 10, lineHeight: 14 },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.semantic.warning },
  pendingText: { fontWeight: '600' },
  report: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.brand.gold,
    backgroundColor: colors.surface.elevated,
  },
  reportText: { color: colors.brand.goldDeep, fontWeight: '800' },
}));
