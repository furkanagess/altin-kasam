import { WebAdSlot } from '@/src/widgets/organisms/WebAdSlot';
import { pageMetadata } from '@/src/core/web/seo';
import type { GenerateMetadataFunction } from 'expo-router/server';
import { useAdColumn, useBreakpoint } from '@/src/core/theme/web';
import { WideColumns } from '@/src/widgets/molecules/WideColumns';
import { isWeeklyAnalysisLocked } from '@/src/core/constants/premium';
import { MARKET_INFO, type MarketInfoId } from '@/src/core/constants/marketInfo';
import { makeStyles, paddings, useTheme } from '@/src/core/theme';
import type { EconomicEvent } from '@/src/domain/models';
import { useEconomicCalendar } from '@/src/viewmodels/analysis/EconomicCalendarProvider';
import { useWeeklyAnalyses } from '@/src/viewmodels/analysis/useWeeklyAnalyses';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { useMarketTicker } from '@/src/viewmodels/market/useMarketTicker';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Screen } from '@/src/widgets/atoms/Screen';
import { TourTarget } from '@/src/widgets/atoms/TourTarget';
import { InfoButton } from '@/src/widgets/molecules/InfoButton';
import { SectionHeader } from '@/src/widgets/molecules/SectionHeader';
import { ScrollRow } from '@/src/widgets/molecules/ScrollRow';
import { InfoSheet } from '@/src/widgets/organisms/InfoSheet';
import { MarketTicker } from '@/src/widgets/organisms/MarketTicker';
import { WeeklyAnalysisCard } from '@/src/widgets/organisms/WeeklyAnalysisCard';
import { ReelsSection } from '@/src/widgets/organisms/ReelsSection';
import { NextEconomicEventCard } from '@/src/widgets/molecules/NextEconomicEventCard';
import { RecentEconomicEventCard } from '@/src/widgets/molecules/RecentEconomicEventCard';
import { useReelSummaries } from '@/src/viewmodels/community/useReelSummaries';
import { router } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';

const openAnalysis = (id: string) => router.push({ pathname: '/analysis/[id]', params: { id } });

/** Piyasa göstergeleri ve haftalık değerlendirmeler. */
/** Analiz ekranında gösterilen son açıklanan olay sayısı; kalanı Takvim ekranında. */
const RECENT_PREVIEW_COUNT = 2;
/** Analiz ekranında gösterilen önceki reels özeti sayısı (bir ızgara satırı); kalanı Tüm özetler ekranında. */
const REELS_PREVIEW_COUNT = 3;

/** Sunucu çıktısındaki sayfa başlığı ve açıklaması (arama ve paylaşım önizlemesi). */
export const generateMetadata: GenerateMetadataFunction = () => pageMetadata({ title: 'Altın analizi ve ekonomik takvim', description: 'Haftalık altın analizi, Altın Kasam reels özetleri ve Fed, TCMB, enflasyon gibi altını etkileyen ekonomik takvim.', path: '/analytics' });

export default function AnalyticsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { refresh, state } = useMarketViewModel();
  const ticker = useMarketTicker();
  const calendar = useEconomicCalendar();
  const { isPremium, openPaywall } = useSubscription();
  const openReport = useCallback(
    (event: EconomicEvent) => router.push({ pathname: '/economic-event/[id]', params: { id: event.id } }),
    [],
  );
  const { analyses, loading } = useWeeklyAnalyses();
  const reels = useReelSummaries();
  const [info, setInfo] = useState<MarketInfoId | null>(null);
  const [latest, ...past] = analyses;
  const expanded = useBreakpoint() === 'expanded';
  // Geniş ekranda içerik sol menüye dayalı, sağda reklam alanı.
  const showAd = useAdColumn();

  const nextEvent = calendar.events[0];
  const calendarBlock = (
    <>
      <TourTarget id="analysis-calendar" style={styles.calendarBlock}>
      <SectionHeader
        title="Ekonomik takvim"
        right={<InfoButton label="Ekonomik takvim nedir?" onPress={() => setInfo('economicCalendar')} />}
      />
      {calendar.loading ? (
        <ActivityIndicator color={colors.brand.gold} />
      ) : calendar.events.length || calendar.recent.length ? (
        <>
          {/* Sıradaki açıklama: kalan süre ve tek dokunuşla hatırlatma (Pro). */}
          {nextEvent ? (
            <NextEconomicEventCard
              event={nextEvent}
              reminded={calendar.reminders.has(nextEvent.id)}
              locked={!isPremium}
              onReminder={
                calendar.remindersAvailable || !isPremium
                  ? () => (isPremium ? void calendar.toggleReminder(nextEvent) : openPaywall('calendar'))
                  : undefined
              }
            />
          ) : null}
          {calendar.recent.length ? (
            <View style={styles.recentBlock}>
              {calendar.recent.slice(0, RECENT_PREVIEW_COUNT).map((event) => (
                <RecentEconomicEventCard key={event.id} event={event} onOpen={openReport} locked={!isPremium} />
              ))}
            </View>
          ) : null}
          <Pressable
            onPress={() => router.push('/calendar')}
            style={({ pressed }) => [styles.calendarLink, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Tüm ekonomik takvim"
          >
            <AppText variant="bodyStrong" tone="gold">
              {`Tüm takvim · ${calendar.events.length} yaklaşan açıklama ›`}
            </AppText>
          </Pressable>
        </>
      ) : calendar.error ? (
        <Pressable onPress={() => void calendar.refresh()} accessibilityRole="button" style={styles.calendarLink}>
          <AppText variant="caption" tone="tertiary">
            Takvim şu an alınamadı.{' '}
            <AppText variant="caption" tone="gold" style={styles.link}>
              Tekrar dene
            </AppText>
          </AppText>
        </Pressable>
      ) : (
        <AppText variant="caption" tone="tertiary">
          Yaklaşan olay yok.
        </AppText>
      )}

      </TourTarget>
    </>
  );
  const weeklyBlock = (
    <>
      {/* Yayımlanmış analiz yoksa bölüm hiç gösterilmez. */}
      <TourTarget id="analysis-weekly" style={styles.tourBlock}>
      {/* Bölüm başlığı yok: "HAFTALIK ANALİZ" görselin içinde yazıyor. */}
      {loading ? (
        <ActivityIndicator color={colors.brand.gold} />
      ) : latest ? (
        <>
          <WeeklyAnalysisCard
            analysis={latest}
            locked={isWeeklyAnalysisLocked(0, isPremium)}
            onPress={() => (isWeeklyAnalysisLocked(0, isPremium) ? openPaywall('weekly') : openAnalysis(latest.id))}
          />
          {past.length ? (
            <View style={styles.pastBlock}>
              <ScrollRow
                style={styles.bleed}
                contentContainerStyle={styles.pastRow}
                arrows={Platform.OS === 'web'}
                role="list"
                aria-label="Önceki haftalık analizler"
              >
                {past.map((a, i) => {
                  // `latest` 0. sırada; geçmiş listesi 1. sıradan başlar.
                  const locked = isWeeklyAnalysisLocked(i + 1, isPremium);
                  return (
                    <WeeklyAnalysisCard
                      key={a.id}
                      analysis={a}
                      tile
                      locked={locked}
                      onPress={() => (locked ? openPaywall('weekly') : openAnalysis(a.id))}
                    />
                  );
                })}
              </ScrollRow>
            </View>
          ) : null}
        </>
      ) : null}

      </TourTarget>
    </>
  );

  // @altinkasam_ reels özetleri; Topluluk sekmesinden taşındı.
  const reelsBlock = (
    <TourTarget id="analysis-reels">
      <ReelsSection
        reels={reels.reels}
        loading={reels.loading}
        failed={reels.failed}
        seenIds={reels.seenIds}
        onRetry={() => void reels.refresh()}
        previewCount={REELS_PREVIEW_COUNT}
      />
    </TourTarget>
  );

  return (
    <View style={styles.root}>
      <MarketTicker items={ticker} />
      <Screen
        scroll
        webWidth="full"
        scrollId="analytics"
        onRefresh={() => {
          void refresh();
          void calendar.refresh();
          void reels.refresh();
        }}
        refreshing={state === 'loading'}
      >
        {/* Masaüstünde takvim sağ sütunda sabit durur; telefonda sıra: haftalık analiz, takvim, reels. */}
        {expanded ? (
          <WideColumns
            main={
              <>
                {weeklyBlock}
                {reelsBlock}
              </>
            }
            aside={calendarBlock}
            asideWidth={420}
            trailing={showAd ? <WebAdSlot id="analytics-right" /> : null}
            stickyAside
          />
        ) : (
          <>
            {weeklyBlock}
            {calendarBlock}
            {reelsBlock}
          </>
        )}

        <AppText variant="caption" tone="tertiary" style={styles.disclaimer}>
          Yatırım tavsiyesi değildir
        </AppText>
      </Screen>
      {info ? (
        <InfoSheet visible {...MARKET_INFO[info]} onClose={() => setInfo(null)} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  link: { fontWeight: '600' },
  tourBlock: { gap: 16 },
  // Takvim: başlık, kartlar ve bağlantı arasında sıkı boşluk.
  calendarBlock: { gap: paddings.xs },
  // Önceki haftalar: başlıksız, görselin hemen altında ekran kenarına kadar kayan yatay kutular.
  pastBlock: { gap: paddings.xs },
  bleed: { marginHorizontal: -paddings.screen },
  pastRow: { gap: paddings.sm, paddingHorizontal: paddings.screen },
  // Çerçevesiz, ortalanmış bağlantı.
  calendarLink: { alignSelf: 'center', paddingVertical: 2 },
  recentBlock: { gap: paddings.xs },
  pressed: { opacity: 0.75 },
  disclaimer: { fontSize: 10, fontStyle: 'italic', textAlign: 'center' },
}));
