import { openUrlSafely } from '@/src/core/linking/openUrlSafely';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { ReelSummary } from '@/src/domain/models';
import { formatVideoDuration } from '@/src/utils/format';
import { useReelSummaries } from '@/src/viewmodels/community/useReelSummaries';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Badge } from '@/src/widgets/atoms/Badge';
import { ClockIcon } from '@/src/widgets/atoms/ClockIcon';
import { InstagramIcon } from '@/src/widgets/atoms/InstagramIcon';
import { Screen } from '@/src/widgets/atoms/Screen';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { InstagramButton } from '@/src/widgets/molecules/InstagramButton';
import { ScrollRow } from '@/src/widgets/molecules/ScrollRow';
import { ALTIN_KASAM_INSTAGRAM_URL, ReelTile } from '@/src/widgets/organisms/ReelTile';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

const publishedFormatter = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const INSTAGRAM_HANDLE = '@altinkasam_';

function CalendarIcon({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={2.5} stroke={color} strokeWidth={2} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function SourceIcon({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 3h9l4 4v14H6zM9 12h7M9 16h5" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Bölüm: büyük harfli başlık, sağda isteğe bağlı sayaç ya da kısa bilgi; kart çerçevesi yok. */
function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <AppText variant="caption" tone="secondary" style={styles.sectionTitle}>
          {title.toLocaleUpperCase('tr-TR')}
        </AppText>
        {aside ? (
          <AppText variant="caption" tone="tertiary">
            {aside}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Önce aynı seriden, sonra en yeniler; açık olan hariç. */
function relatedReels(reels: ReelSummary[], reel: ReelSummary): ReelSummary[] {
  const others = reels.filter((r) => r.id !== reel.id);
  if (!reel.category) return others;
  return [...others.filter((r) => r.category === reel.category), ...others.filter((r) => r.category !== reel.category)];
}

/**
 * Reels özeti. Hiyerarşi: 1) kimlik (kapak, seri, başlık, tarih/süre, hesap), 2) "Kısaca" cevabı,
 * 3) öne çıkanlar, 4) kaynaklar, 5) benzer özetler. Instagram'da izleme düğmesi altta sabittir. Video alanları yoksa bölüm çıkmaz.
 */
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
      <Screen
        webWidth="readable"
        footer={<InstagramButton label="Instagram’da Altın Kasam" onPress={() => void openUrlSafely(ALTIN_KASAM_INSTAGRAM_URL)} />}
      >
        <EmptyState title="Özet bulunamadı" message="Bu reels özeti kaldırılmış olabilir." />
      </Screen>
    );
  }

  const watch = () => void openUrlSafely(reel.reelUrl ?? ALTIN_KASAM_INSTAGRAM_URL);
  const others = relatedReels(reels, reel);
  const sameSeries = !!reel.category && others[0]?.category === reel.category;

  return (
    <Screen
      webWidth="readable"
      scroll
      footer={<InstagramButton label={reel.reelUrl ? 'Instagram’da izle' : 'Instagram’da Altın Kasam'} onPress={watch} />}
    >
      {/* 1) Kimlik: kapak (dokununca izlenir) ve künye. */}
      <View style={styles.hero}>
        {reel.coverUrl ? (
          <Pressable
            onPress={watch}
            style={({ pressed }) => [styles.coverWrap, pressed && styles.pressed]}
            accessibilityRole="link"
            accessibilityLabel="Reels’i Instagram’da izle"
          >
            {/* Kapakta "Cevabı izle" düğmesi zaten var; üstüne oynat işareti konmaz, yalnızca Instagram rozeti. */}
            <Image source={{ uri: reel.coverUrl }} style={styles.cover} resizeMode="cover" />
            <View style={styles.coverBrand} pointerEvents="none">
              <InstagramIcon size={18} />
            </View>
          </Pressable>
        ) : null}

        <View style={styles.heroText}>
          {reel.category ? <Badge label={reel.category} tone="gold" /> : null}
          <AppText variant="h2">{reel.title}</AppText>

          <View style={styles.metaList}>
            <View style={styles.metaRow}>
              <CalendarIcon color={colors.text.tertiary} />
              <AppText variant="caption" tone="secondary">
                {publishedFormatter.format(new Date(reel.publishedAt))}
              </AppText>
            </View>
            {reel.durationSec ? (
              <View style={styles.metaRow}>
                <ClockIcon color={colors.text.tertiary} />
                <AppText variant="caption" tone="secondary">
                  {`${formatVideoDuration(reel.durationSec)} video`}
                </AppText>
              </View>
            ) : null}
            <Pressable
              onPress={() => void openUrlSafely(ALTIN_KASAM_INSTAGRAM_URL)}
              style={({ pressed }) => [styles.metaRow, pressed && styles.pressed]}
              hitSlop={6}
              accessibilityRole="link"
              accessibilityLabel="Altın Kasam Instagram hesabı"
            >
              <InstagramIcon size={14} />
              <AppText variant="caption" style={styles.handle}>
                {INSTAGRAM_HANDLE}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>

      {/* 2) Tek cümlelik cevap: ekranın en önemli bilgisi. */}
      {reel.takeaway ? (
        <View style={styles.takeaway} accessibilityRole="summary">
          <AppText variant="caption" style={styles.takeawayLabel}>
            KISACA
          </AppText>
          <AppText variant="bodyStrong" style={styles.takeawayText}>
            {reel.takeaway}
          </AppText>
        </View>
      ) : null}

      {/* 3) Öne çıkanlar. */}
      {reel.points.length ? (
        <Section title="Öne çıkanlar" aside={`${reel.points.length} madde`}>
          <View style={styles.card}>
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
      ) : null}

      {/* 4) Kaynaklar. */}
      {reel.sources ? (
        <View style={styles.sources}>
          <SourceIcon color={colors.text.tertiary} />
          <AppText variant="caption" tone="tertiary" style={styles.flex}>
            <AppText variant="caption" tone="secondary" style={styles.sourcesLabel}>
              Kaynaklar:{' '}
            </AppText>
            {reel.sources}
          </AppText>
        </View>
      ) : null}

      <AppText variant="caption" tone="tertiary" style={styles.center}>
        Bilgilendirme amaçlıdır, yatırım tavsiyesi değildir.
      </AppText>

      {/* 5) Devam: aynı seriden ya da en yeni özetler. */}
      {others.length ? (
        <Section title={sameSeries ? `${reel.category} serisinden` : 'Diğer özetler'}>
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
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  center: { textAlign: 'center' },

  hero: { flexDirection: 'row', gap: paddings.md, alignItems: 'flex-start' },
  coverWrap: {
    width: 116,
    height: 206,
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.muted,
  },
  cover: { width: '100%', height: '100%' },
  coverBrand: { position: 'absolute', left: 8, bottom: 8 },
  heroText: { flex: 1, gap: paddings.xs, paddingTop: 2 },
  metaList: { gap: 6, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  handle: { color: colors.text.primary, fontWeight: '700' },

  takeaway: {
    gap: 6,
    padding: paddings.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.brand.gold,
    backgroundColor: colors.surface.goldTint,
  },
  takeawayLabel: { color: colors.brand.goldDeep, letterSpacing: 1, fontWeight: '800' },
  takeawayText: { fontSize: 17, lineHeight: 25 },

  section: { gap: paddings.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionTitle: { letterSpacing: 0.8, fontWeight: '700' },
  card: {
    paddingHorizontal: paddings.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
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



  sources: { flexDirection: 'row', gap: paddings.xs, alignItems: 'flex-start' },
  sourcesLabel: { fontWeight: '700' },

  bleed: { marginHorizontal: -paddings.screen },
  row: { gap: paddings.sm, paddingHorizontal: paddings.screen },
}));
