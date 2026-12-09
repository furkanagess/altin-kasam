import { isWeeklyAnalysisLocked } from '@/src/core/constants/premium';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { formatWeekRange } from '@/src/utils/format';
import { useWeeklyAnalyses } from '@/src/viewmodels/analysis/useWeeklyAnalyses';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { useMarketTicker } from '@/src/viewmodels/market/useMarketTicker';
import { MarketTicker } from '@/src/widgets/organisms/MarketTicker';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Screen } from '@/src/widgets/atoms/Screen';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { PremiumBlur } from '@/src/widgets/molecules/PremiumBlur';
import { AnalysisLevelsTable } from '@/src/widgets/organisms/AnalysisLevelsTable';
import { AnalysisOutlookCards } from '@/src/widgets/organisms/AnalysisOutlookCards';
import { WeeklyAnalysisArt } from '@/src/widgets/organisms/WeeklyAnalysisArt';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

/** Analizin konusu olan fiyatlar, bu sırayla ve okunaklı adlarla. */
const TICKER_ITEMS: { id: string; label: string }[] = [
  { id: 'gram', label: 'GRAM ALTIN' },
  { id: 'gumus', label: 'GRAM GÜMÜŞ' },
  { id: 'ons', label: 'ONS' },
];

/** Rapor bölümü: büyük harfli küçük başlık ve altında ince çizgi; kart çerçevesi yok. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="caption" tone="secondary" style={styles.sectionTitle}>
        {title.toLocaleUpperCase('tr-TR')}
      </AppText>
      {children}
    </View>
  );
}

/** Haftalık analiz: rapor düzeninde beklenti, seviyeler ve bölümler. */
export default function WeeklyAnalysisScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { analyses, loading } = useWeeklyAnalyses();
  const { isPremium, openPaywall } = useSubscription();
  const allTicker = useMarketTicker();
  const ticker = useMemo(
    () =>
      TICKER_ITEMS.flatMap(({ id, label }) => {
        const item = allTicker.find((t) => t.id === id);
        return item ? [{ ...item, label }] : [];
      }),
    [allTicker],
  );
  const analysis = analyses.find((a) => a.id === id);

  if (loading) {
    return (
      <Screen webWidth="readable">
        <ActivityIndicator color={colors.brand.gold} />
      </Screen>
    );
  }

  if (!analysis) {
    return (
      <Screen webWidth="readable">
        <EmptyState title="Analiz bulunamadı" message="Bu hafta için yayımlanmış bir analiz yok." />
      </Screen>
    );
  }

  // Ücretsiz planda bu haftanın analizi kilitlidir (bildirim/bağlantıyla gelinse de); önceki haftalar açıktır.
  const isLocked = (a: { id: string }) => isWeeklyAnalysisLocked(analyses.findIndex((x) => x.id === a.id), isPremium);

  if (isLocked(analysis)) {
    return (
      <Screen webWidth="readable">
        <WeeklyAnalysisArt
          height={170}
          eyebrow="HAFTALIK ANALİZ"
          title={formatWeekRange(analysis.weekStart)}
          style={styles.art}
        />
        <EmptyState
          title="Bu analiz Pro’da"
          message="Bu haftanın analizi Pro’ya özeldir. Önceki haftaların özetini, beklentisini ve seviyelerini ücretsiz görebilirsin."
          actionLabel="Pro’yu incele"
          onAction={() => openPaywall('weekly')}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      <MarketTicker items={ticker} />
      <Screen webWidth="readable" scroll>
        <View style={styles.header}>
          {/* Görselin içinde alt alta: "HAFTALIK ANALİZ", büyük hafta tarihi ve analiz özeti. */}
          <WeeklyAnalysisArt
            hero
            height={120}
            eyebrow="HAFTALIK ANALİZ"
            title={formatWeekRange(analysis.weekStart)}
            summary={analysis.summary}
            style={styles.art}
            accessibilityLabel={`${formatWeekRange(analysis.weekStart)} haftalık analiz: ${analysis.summary}`}
          />
        </View>

        {analysis.outlook.length ? (
          <Section title="Haftalık beklenti">
            <AnalysisOutlookCards outlook={analysis.outlook} />
          </Section>
        ) : null}

        {analysis.levels.length ? (
          <Section title="Takip edilen seviyeler">
            <AnalysisLevelsTable levels={analysis.levels} />
          </Section>
        ) : null}

        {/* Detaylı açıklamalar Pro'ya özel: ücretsiz planda başlık görünür, metnin ilk satırları bulanık. */}
        {analysis.sections.map((s) => (
          <Section key={s.title} title={s.title}>
            {isPremium ? (
              <AppText variant="body" style={styles.paragraph}>
                {s.comment}
              </AppText>
            ) : (
              <Pressable
                onPress={() => openPaywall('weekly')}
                accessibilityRole="button"
                accessibilityLabel={`${s.title} açıklaması Pro’da`}
              >
                <PremiumBlur locked label="Açıklama Pro’da">
                  <AppText variant="body" style={styles.paragraph} numberOfLines={3}>
                    {s.comment}
                  </AppText>
                </PremiumBlur>
              </Pressable>
            )}
          </Section>
        ))}

        <AppText variant="caption" tone="tertiary" style={styles.disclaimer}>
          Yatırım tavsiyesi değildir
        </AppText>
      </Screen>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  header: { gap: 6 },
  art: { borderRadius: radii.lg, marginBottom: paddings.xs },
  section: { gap: paddings.xs },
  sectionTitle: {
    fontWeight: '700',
    letterSpacing: 1.2,
    paddingBottom: paddings.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.strong,
  },
  paragraph: { lineHeight: 23 },
  disclaimer: { fontSize: 10, fontStyle: 'italic', textAlign: 'center' },
}));
