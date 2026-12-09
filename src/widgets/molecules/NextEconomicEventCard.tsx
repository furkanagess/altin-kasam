import { EVENT_COUNTRY_LABELS, EVENT_REMINDER_LEAD_MINUTES } from '@/src/core/constants/economicCalendar';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { EconomicEvent } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { BellIcon } from '@/src/widgets/atoms/BellIcon';
import { FlagIcon } from '@/src/widgets/atoms/FlagIcon';
import { EventGuideButton } from '@/src/widgets/molecules/EventGuideButton';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

const ZONE = 'Europe/Istanbul';
const dayFormatter = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: ZONE });
const timeFormatter = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });

/** "3 gün 4 sa", "5 sa 20 dk", "12 dk"; geçtiyse "Açıklanıyor". */
function countdown(at: string, now: number): string {
  const ms = Date.parse(at) - now;
  if (ms <= 0) return 'Açıklanıyor';
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return hours ? `${days} gün ${hours} sa` : `${days} gün`;
  if (hours > 0) return `${hours} sa ${minutes % 60} dk`;
  return `${Math.max(1, minutes)} dk`;
}

type Props = {
  event: EconomicEvent;
  reminded: boolean;
  /** Hatırlatma; Pro değilse çağıran ödeme ekranını açar. Verilmezse düğme gösterilmez. */
  onReminder?: () => void;
  /** Ücretsiz planda düğme "Pro ile hatırlat" yazar. */
  locked?: boolean;
};

/**
 * Analiz sekmesindeki "Sıradaki" kartı: bayrak, olay, gün ve saat, kalan süre (dakikada bir
 * güncellenir), varsa piyasa beklentisi ve tek dokunuşla hatırlatma.
 */
export function NextEconomicEventCard({ event, reminded, onReminder, locked }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const date = new Date(event.at);
  const when = `${dayFormatter.format(date)} · ${timeFormatter.format(date)}`;

  return (
    <View
      style={styles.card}
      accessibilityLabel={`Sıradaki: ${EVENT_COUNTRY_LABELS[event.country]} ${event.title}, ${when}, ${countdown(event.at, now)} sonra`}
    >
      <View style={styles.top}>
        <AppText variant="caption" style={styles.eyebrow}>
          SIRADAKİ AÇIKLAMA
        </AppText>
        <View style={styles.countdown}>
          <View style={styles.liveDot} />
          <AppText variant="caption" style={styles.countdownText}>
            {countdown(event.at, now)}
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
          <View style={styles.guide}>
            <EventGuideButton event={event} />
          </View>
        </View>
      </View>

      {event.expectation || onReminder ? (
        <View style={styles.bottom}>
          {event.expectation ? (
            <View style={styles.expectation}>
              <AppText variant="caption" tone="tertiary">
                Beklenti
              </AppText>
              <AppText variant="bodyStrong" style={styles.tabular}>
                {event.expectation.value}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" tone="secondary" style={styles.flex}>
              {`Açıklamadan ${EVENT_REMINDER_LEAD_MINUTES} dk önce bildirim`}
            </AppText>
          )}
          {onReminder ? (
            <Pressable
              onPress={onReminder}
              style={({ pressed }) => [styles.remind, reminded && !locked && styles.remindOn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={locked ? 'Pro ile hatırlat' : reminded ? 'Hatırlatma kurulu' : 'Hatırlat'}
            >
              <BellIcon
                color={reminded && !locked ? colors.text.onGold : colors.brand.goldDeep}
                filled={reminded && !locked}
                size={14}
              />
              <AppText variant="caption" style={[styles.remindText, reminded && !locked && styles.remindTextOn]}>
                {locked ? 'Pro ile hatırlat' : reminded ? 'Hatırlatma kurulu' : 'Hatırlat'}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.8 },
  guide: { marginTop: 6 },
  card: {
    gap: paddings.sm,
    padding: paddings.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
    backgroundColor: colors.surface.goldTint,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.brand.goldDeep, fontWeight: '800', letterSpacing: 1 },
  countdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand.gold },
  countdownText: { color: colors.brand.goldDeep, fontWeight: '700', fontVariant: ['tabular-nums'] },
  main: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm },
  flag: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.elevated,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingTop: paddings.sm,
    borderTopWidth: 1,
    borderTopColor: colors.brand.goldSoft,
  },
  expectation: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  remind: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    // Kart zemininde çerçeveli düğme; kurulunca altın dolgulu.
    borderWidth: 1,
    borderColor: colors.brand.gold,
    backgroundColor: colors.surface.goldTint,
  },
  remindOn: { backgroundColor: colors.brand.gold },
  remindText: { color: colors.brand.goldDeep, fontWeight: '800' },
  remindTextOn: { color: colors.text.onGold },
}));
