import { WebAdSlot } from '@/src/widgets/organisms/WebAdSlot';
import { pageMetadata } from '@/src/core/web/seo';
import type { GenerateMetadataFunction } from 'expo-router/server';
import { useAdColumn, useBreakpoint } from '@/src/core/theme/web';
import { WideColumns } from '@/src/widgets/molecules/WideColumns';
import { EVENT_REMINDER_LEAD_MINUTES } from '@/src/core/constants/economicCalendar';
import { makeStyles, paddings, useTheme } from '@/src/core/theme';
import { useEconomicCalendar } from '@/src/viewmodels/analysis/EconomicCalendarProvider';
import { useNetworkStatus } from '@/src/viewmodels/network/useNetworkStatus';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Screen } from '@/src/widgets/atoms/Screen';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { PremiumLock } from '@/src/widgets/molecules/PremiumLock';
import { NextEconomicEventCard } from '@/src/widgets/molecules/NextEconomicEventCard';
import { RecentEconomicEventCard } from '@/src/widgets/molecules/RecentEconomicEventCard';
import { CalendarPremiumTeaser } from '@/src/widgets/organisms/CalendarPremiumTeaser';
import type { EconomicEvent } from '@/src/domain/models';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { router } from 'expo-router';
import { EconomicCalendarList } from '@/src/widgets/organisms/EconomicCalendarList';
import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

const FOOTNOTES = [
  'Tüm saatler Türkiye saatidir.',
  'Açıklanan sonuçlar yayımlandıktan sonra, genellikle birkaç saat içinde burada görünür.',
  'Etki notları genel eğilimleri anlatır; yatırım tavsiyesi değildir.',
];

/** Yaklaşan tüm faiz kararları ve veri açıklamaları, olası etkileriyle. */
/** Sunucu çıktısındaki sayfa başlığı ve açıklaması (arama ve paylaşım önizlemesi). */
export const generateMetadata: GenerateMetadataFunction = () => pageMetadata({ title: 'Ekonomik takvim', description: 'Altını etkileyen faiz kararları, enflasyon ve istihdam verileri: tarih, beklenti ve açıklanan değerler.', path: '/calendar' });

export default function EconomicCalendarScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { events, recent, loading, error, reminders, remindersAvailable, toggleReminder, refresh } =
    useEconomicCalendar();
  const [refreshing, setRefreshing] = useState(false);
  const { isPremium, openPaywall } = useSubscription();
  const { isOffline } = useNetworkStatus();
  const openReport = (event: EconomicEvent) =>
    router.push({ pathname: '/economic-event/[id]', params: { id: event.id } });
  const [openedAt] = useState(() => Date.now());
  // Zil yalnızca Pro'da ve bildirim desteklenen platformda görünür; açıklaması da öyle.
  const footnotes =
    remindersAvailable && isPremium
      ? [
          FOOTNOTES[0],
          `Zil simgesine dokunursan açıklamadan ${EVENT_REMINDER_LEAD_MINUTES} dakika önce bildirim gelir.`,
          ...FOOTNOTES.slice(1),
        ]
      : FOOTNOTES;

  const expanded = useBreakpoint() === 'expanded';
  // Geniş ekranda içerik sol menüye dayalı, sağda reklam alanı.
  const showAd = useAdColumn();
  const nextEvent = events[0];
  const later = events.slice(1);
  const sectionTitle = (text: string) => (
    <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>
      {text}
    </AppText>
  );
  // Sıradaki açıklama: Analiz sekmesindeki kartla aynı; geri sayım ve tek dokunuşla hatırlatma (Pro).
  const nextBlock =
    !loading && nextEvent ? (
      <NextEconomicEventCard
        event={nextEvent}
        reminded={reminders.has(nextEvent.id)}
        locked={!isPremium}
        onReminder={
          remindersAvailable || !isPremium
            ? () => (isPremium ? void toggleReminder(nextEvent) : openPaywall('calendar'))
            : undefined
        }
      />
    ) : null;
  // Son açıklananlar: her olay ayrı kartta, açıklanan değer ve rapor düğmesiyle.
  const recentList = recent.length ? (
    <View style={styles.block}>
      {recent.map((event) => (
        <RecentEconomicEventCard key={event.id} event={event} onOpen={openReport} locked={!isPremium} />
      ))}
    </View>
  ) : null;
  const upcomingBlock = (
    <>
    {loading ? (
      <ActivityIndicator color={colors.brand.gold} />
    ) : events.length ? (
      isPremium ? (
        later.length ? (
          <View style={styles.block}>
            {sectionTitle('SONRAKİ AÇIKLAMALAR')}
            <EconomicCalendarList
              events={later}
              reminders={reminders}
              onToggleReminder={remindersAvailable ? (e) => void toggleReminder(e) : undefined}
              showNotes
            />
          </View>
        ) : null
      ) : (
        <View style={styles.block}>
          {sectionTitle('SONRAKİ AÇIKLAMALAR')}
          <CalendarPremiumTeaser
            upcoming={events}
            reportCount={recent.filter((e) => e.result).length}
            onPress={() => openPaywall('calendar')}
            now={openedAt}
            hideNext
          />
          {/* Sıradakinden sonraki olayların bulanık önizlemesi: listenin dolu olduğu görünür. */}
          {later.length ? (
            <PremiumLock
              locked
              onLockedPress={() => openPaywall('calendar')}
              label={`${later.length} olay daha · Pro`}
              accessibilityLabel="Yaklaşan ekonomik takvim"
            >
              <EconomicCalendarList events={later.slice(0, 3)} reminders={reminders} showNotes />
            </PremiumLock>
          ) : null}
        </View>
      )
    ) : error ? (
      <EmptyState
        title="Takvim alınamadı"
        message={
          isOffline
            ? 'İnternet bağlantın yok. Bağlantı gelince takvim kendiliğinden yüklenecek.'
            : 'Kurum takvimlerine şu an ulaşılamıyor. Biraz sonra tekrar dene.'
        }
        actionLabel="Tekrar dene"
        onAction={() => void refresh()}
      />
    ) : (
      <EmptyState
        title="Yaklaşan olay yok"
        message="Kurumlar yeni dönemin takvimini duyurunca burada listelenir."
      />
    )}
    </>
  );
  const notesBlock = (
    <>
    <View style={styles.notes}>
      {footnotes.map((note) => (
        <View key={note} style={styles.noteRow}>
          <View style={styles.noteDot} />
          <AppText variant="caption" tone="tertiary" style={styles.noteText}>
            {note}
          </AppText>
        </View>
      ))}
    </View>
    </>
  );

  return (
    <Screen
      scroll
      webWidth="full"
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void refresh().finally(() => setRefreshing(false));
      }}
    >
      {/* Masaüstünde yaklaşan olaylar solda, son açıklananlar ve notlar sağda. */}
      {expanded ? (
        <WideColumns
          asideWidth={420}
          trailing={showAd ? <WebAdSlot id="calendar-right" /> : null}
          main={
            <>
              {nextBlock}
              {upcomingBlock}
            </>
          }
          aside={
            <>
              {recentList}
              {notesBlock}
            </>
          }
        />
      ) : (
        <>
          {nextBlock}
          {recentList}
          {upcomingBlock}
          {notesBlock}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  notes: { gap: 6, paddingTop: paddings.xs },
  noteRow: { flexDirection: 'row', gap: paddings.xs },
  noteDot: { width: 4, height: 4, marginTop: 7, borderRadius: 2, backgroundColor: colors.text.tertiary },
  noteText: { flex: 1, lineHeight: 17 },
  sectionTitle: { letterSpacing: 0.6, fontWeight: '700', paddingLeft: 2 },
  block: { gap: paddings.xs },
}));
