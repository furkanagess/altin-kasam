import { EVENT_COUNTRY_LABELS, EVENT_IMPACT_NOTES } from '@/src/core/constants/economicCalendar';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { EconomicEvent } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { BellIcon } from '@/src/widgets/atoms/BellIcon';
import { FlagIcon } from '@/src/widgets/atoms/FlagIcon';
import { EventGuideButton } from '@/src/widgets/molecules/EventGuideButton';
import React, { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const timeFormatter = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Istanbul',
});

type Props = {
  event: EconomicEvent;
  reminded: boolean;
  /** Verilmezse hatırlatma düğmesi gösterilmez (ör. web). */
  onToggleReminder?: (event: EconomicEvent) => void;
  /** Takvim ekranında olası etki notu da gösterilir (yalnızca yaklaşan olaylarda). */
  showNote?: boolean;
  first?: boolean;
  /** Açıklanmış olay: zil yerine açıklanan değer ya da "Bekleniyor" gösterilir. */
  past?: boolean;
  /** Verilirse satır dokunulabilir olur (ör. açıklanmış olayın raporu). */
  onPress?: (event: EconomicEvent) => void;
  /** Başlık sütununun altında (ör. "Analiz raporu" etiketi). */
  badge?: ReactNode;
};

function ClockIcon({ color }: { color: string }) {
  return (
    <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
      <Path d="M12 7v5l3 2" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke={color} strokeWidth={2.2} />
    </Svg>
  );
}

function CheckIcon({ color }: { color: string }) {
  return (
    <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
      <Path d="m5 12.5 4.5 4.5L19 7.5" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * Takvim satırı: bayrak, olay adı, altında saat ve dönem. Yaklaşan olayda sağda hatırlatma düğmesi;
 * açıklanmış olayda sağda açıklanan değer ve önceki değer (ya da "Bekleniyor").
 */
export const EconomicEventRow = memo(function EconomicEventRow({
  event,
  reminded,
  onToggleReminder,
  showNote,
  first,
  past,
  onPress,
  badge,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const time = timeFormatter.format(new Date(event.at));
  const result = past ? event.result : undefined;
  const meta = [time, event.period].filter(Boolean).join(' · ');
  const directionColor =
    result?.direction === 'up' ? colors.semantic.up : result?.direction === 'down' ? colors.semantic.down : colors.text.primary;

  const rowStyle = [styles.row, !first && styles.divider];
  // Stil fonksiyonunu yalnızca Pressable kabul eder; View'a verilirse yok sayılır.
  const Container = onPress ? Pressable : View;
  return (
    <Container
      onPress={onPress ? () => onPress(event) : undefined}
      style={onPress ? ({ pressed }: { pressed: boolean }) => [rowStyle, pressed && styles.pressed] : rowStyle}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? 'Raporu açar' : undefined}
      accessibilityLabel={[
        `${EVENT_COUNTRY_LABELS[event.country]} ${event.title}`,
        meta,
        past ? (result ? `açıklandı ${result.value}` : 'sonuç bekleniyor') : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.flag}>
        <FlagIcon country={event.country} />
      </View>

      <View style={styles.text}>
        <View style={styles.titleRow}>
          <AppText variant="body" style={styles.title} numberOfLines={1}>
            {event.title}
          </AppText>
          <EventGuideButton event={event} variant="icon" />
        </View>
        <View style={styles.metaRow}>
          <ClockIcon color={colors.text.tertiary} />
          <AppText variant="caption" tone="tertiary" style={styles.meta} numberOfLines={1}>
            {meta}
          </AppText>
        </View>
        {result?.detail ? (
          <AppText variant="caption" tone="secondary" numberOfLines={2}>
            {result.detail}
          </AppText>
        ) : null}

        {badge}
        {showNote && !past ? (
          <AppText variant="caption" tone="secondary" style={styles.note}>
            {EVENT_IMPACT_NOTES[event.country][event.kind]}
          </AppText>
        ) : null}
      </View>

      {past ? (
        result ? (
          <View style={styles.result}>
            <View style={styles.resultValueRow}>
              {result.direction === 'up' || result.direction === 'down' ? (
                <AppText variant="caption" style={[styles.arrow, { color: directionColor }]}>
                  {result.direction === 'up' ? '▲' : '▼'}
                </AppText>
              ) : (
                <CheckIcon color={colors.semantic.up} />
              )}
              <AppText variant="h3" style={styles.resultValue}>
                {result.value}
              </AppText>
            </View>
            {result.previous && result.previous !== result.value ? (
              <AppText variant="caption" tone="tertiary" style={styles.tabular}>
                {`önceki ${result.previous}`}
              </AppText>
            ) : null}
            {event.expectation ? (
              <AppText variant="caption" tone="tertiary" style={styles.tabular}>
                {`beklenti ${event.expectation.value}`}
              </AppText>
            ) : null}
          </View>
        ) : (
          <View style={styles.pending}>
            <View style={styles.pendingDot} />
            <AppText variant="caption" tone="secondary" style={styles.pendingText}>
              Bekleniyor
            </AppText>
          </View>
        )
      ) : onToggleReminder ? (
        <Pressable
          onPress={() => onToggleReminder(event)}
          style={({ pressed }) => [styles.bell, reminded && styles.bellOn, pressed && styles.pressed]}
          hitSlop={6}
          accessibilityRole="switch"
          accessibilityState={{ checked: reminded }}
          accessibilityLabel={`${event.title} için hatırlatma`}
        >
          <BellIcon color={reminded ? colors.text.onGold : colors.brand.goldDeep} filled={reminded} size={14} />
          <AppText variant="caption" style={[styles.bellText, reminded && styles.bellTextOn]}>
            {reminded ? 'Kurulu' : 'Hatırlat'}
          </AppText>
        </Pressable>
      ) : null}
      {onPress ? (
        <AppText variant="bodyStrong" tone="tertiary" style={styles.chevron}>
          ›
        </AppText>
      ) : null}
    </Container>
  );
});

const useStyles = makeStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingVertical: paddings.sm,
    paddingHorizontal: paddings.card,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.subtle },
  // Bayrak yuvarlak zeminde; satırlar hizalı durur.
  flag: {
    alignSelf: 'flex-start',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.muted,
  },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontWeight: '600', flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontVariant: ['tabular-nums'], flexShrink: 1 },
  note: { marginTop: 4, lineHeight: 17 },
  result: { alignItems: 'flex-end', gap: 1 },
  resultValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  resultValue: { fontVariant: ['tabular-nums'] },
  arrow: { fontSize: 10, lineHeight: 14 },
  tabular: { fontVariant: ['tabular-nums'] },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.semantic.warningSoft,
  },
  pendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.semantic.warning },
  pendingText: { fontWeight: '600' },
  bell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  bellOn: { backgroundColor: colors.brand.gold, borderColor: colors.brand.gold },
  bellText: { color: colors.brand.goldDeep, fontWeight: '700' },
  bellTextOn: { color: colors.text.onGold },
  pressed: { opacity: 0.7 },
  chevron: { marginLeft: -4 },
}));
