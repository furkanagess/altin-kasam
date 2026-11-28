import { openUrlSafely } from '@/src/core/linking/openUrlSafely';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { useReelSummaries } from '@/src/viewmodels/community/useReelSummaries';
import { AppButton } from '@/src/widgets/atoms/AppButton';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Screen } from '@/src/widgets/atoms/Screen';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { ScrollRow } from '@/src/widgets/molecules/ScrollRow';
import { ALTIN_KASAM_INSTAGRAM_URL, ReelTile } from '@/src/widgets/organisms/ReelTile';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, View } from 'react-native';

const publishedFormatter = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Analiz ekranındaki rapor bölümüyle aynı: büyük harfli küçük başlık, kart çerçevesi yok. */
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

/** Reels özeti: kapak, başlık, numaralı ana noktalar ve Instagram'da izleme; altında diğer özetler. */
export default function ReelSummaryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reels, loading, seenIds, markSeen } = useReelSummaries();
  const reel = reels.find((r) => r.id === id);

  // Bağlantı ya da bildirimle doğrudan gelinse de görüldü sayılır.
  useEffect(() => {
    if (reel) void markSeen(reel.id);
  }, [reel, markSeen]);

  if (loading) {
    return (
      <Screen webWidth="readable">
        <ActivityIndicator color={colors.brand.gold} />
      </Screen>
    );
  }

  if (!reel) {
    return (
      <Screen webWidth="readable">
        <EmptyState
          title="Özet bulunamadı"
          message="Bu reels özeti kaldırılmış olabilir."
          actionLabel="Instagram’da gör"
          onAction={() => void openUrlSafely(ALTIN_KASAM_INSTAGRAM_URL)}
        />
      </Screen>
    );
  }

  const watch = () => void openUrlSafely(reel.reelUrl ?? ALTIN_KASAM_INSTAGRAM_URL);
  const others = reels.filter((r) => r.id !== reel.id);

  return (
    <Screen webWidth="readable" scroll>
      <View style={styles.header}>
        {reel.coverUrl ? (
          <Pressable
            onPress={watch}
            style={({ pressed }) => [styles.coverWrap, pressed && styles.pressed]}
            accessibilityRole="link"
            accessibilityLabel="Reels’i Instagram’da izle"
          >
            <Image source={{ uri: reel.coverUrl }} style={styles.cover} resizeMode="cover" />
          </Pressable>
        ) : null}
        <View style={styles.headerText}>
          <AppText variant="caption" tone="gold" style={styles.kicker}>
            ALTIN KASAM REELS
          </AppText>
          <AppText variant="h2">{reel.title}</AppText>
          <AppText variant="caption" tone="tertiary">
            {publishedFormatter.format(new Date(reel.publishedAt))}
          </AppText>
        </View>
      </View>

      <Section title="Reels’te neler anlatıldı">
        <View>
          {reel.points.map((point, i) => (
            <View key={i} style={[styles.point, i > 0 && styles.divider]}>
              <View style={styles.number}>
                <AppText variant="caption" style={styles.numberText}>
                  {i + 1}
                </AppText>
              </View>
              <AppText variant="body" style={styles.flex}>
                {point}
              </AppText>
            </View>
          ))}
        </View>
      </Section>

      <View style={styles.actions}>
        <AppButton label={reel.reelUrl ? 'Reels’i Instagram’da izle' : 'Instagram’da Altın Kasam’ı aç'} onPress={watch} />
        <AppText variant="caption" tone="tertiary" style={styles.center}>
          Bilgilendirme amaçlıdır, yatırım tavsiyesi değildir.
        </AppText>
      </View>

      {others.length ? (
        <Section title="Diğer özetler">
          <ScrollRow
            style={styles.bleed}
            contentContainerStyle={styles.row}
            arrows={Platform.OS === 'web'}
            aria-label="Diğer reels özetleri"
          >
            {others.map((r) => (
              <ReelTile
                key={r.id}
                reel={r}
                width={100}
                seen={seenIds.has(r.id)}
                onPress={() => router.replace({ pathname: '/reel/[id]', params: { id: r.id } })}
              />
            ))}
          </ScrollRow>
        </Section>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', gap: paddings.md, alignItems: 'flex-start' },
  coverWrap: {
    width: 108,
    height: 192,
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.muted,
  },
  cover: { width: '100%', height: '100%' },
  pressed: { opacity: 0.85 },
  headerText: { flex: 1, gap: paddings.xs, paddingTop: 2 },
  kicker: { letterSpacing: 0.6, fontWeight: '700' },
  section: {
    gap: paddings.xs,
    paddingTop: paddings.md,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  sectionTitle: { letterSpacing: 0.6, fontWeight: '600' },
  point: { flexDirection: 'row', gap: paddings.sm, paddingVertical: paddings.sm, alignItems: 'flex-start' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border.subtle },
  number: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.goldBadge,
    marginTop: -1,
  },
  numberText: { fontWeight: '700', color: colors.brand.goldDeep },
  flex: { flex: 1 },
  actions: { gap: paddings.xs },
  center: { textAlign: 'center' },
  bleed: { marginHorizontal: -paddings.screen },
  row: { gap: paddings.sm, paddingHorizontal: paddings.screen },
}));
