import { openUrlSafely } from '@/src/core/linking/openUrlSafely';
import { makeStyles, paddings } from '@/src/core/theme';
import { useBreakpoint } from '@/src/core/theme/web';
import type { ReelSummary } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { SectionHeader } from '@/src/widgets/molecules/SectionHeader';
import { ReelFeaturedCard } from '@/src/widgets/organisms/ReelFeaturedCard';
import { ALTIN_KASAM_INSTAGRAM_URL, ReelTile, ReelTileSkeleton } from '@/src/widgets/organisms/ReelTile';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

/** Izgaradaki sütun sayısı: telefonda Instagram profili gibi 3, geniş ekranda daha fazla. */
const COLUMNS = { compact: 3, medium: 4, expanded: 4 } as const;
const GRID_GAP = paddings.sm;
const SKELETON_COUNT = 3;

const openReel = (reel: ReelSummary) => router.push({ pathname: '/reel/[id]', params: { id: reel.id } });

type Props = {
  reels: ReelSummary[];
  loading: boolean;
  failed: boolean;
  seenIds: ReadonlySet<string>;
  onRetry: () => void;
  /** Verilirse önceki özetlerden yalnızca bu kadarı gösterilir; altında "Tümünü gör" bağlantısı çıkar. */
  previewCount?: number;
};

/** Analiz ekranındaki "Altın Kasam’dan" bölümü: en son reels kartta, öncekiler kapak ızgarasında. */
export function ReelsSection({ reels, loading, failed, seenIds, onRetry, previewCount }: Props) {
  const styles = useStyles();
  const columns = COLUMNS[useBreakpoint()];
  const cell = { width: `${100 / columns}%` as const };
  const [latest, ...older] = reels;
  const unseen = reels.filter((r) => !seenIds.has(r.id)).length;
  const shown = previewCount === undefined ? older : older.slice(0, previewCount);

  return (
    <View style={styles.root}>
      <SectionHeader
        title="Altın Kasam’dan"
        subtitle={
          loading
            ? 'Reels’lerimizin kısa özetleri'
            : unseen
              ? `${unseen} yeni reels özeti`
              : `${reels.length} reels özeti · hepsini gördün`
        }
        right={
          <AppText
            variant="caption"
            tone="gold"
            style={styles.link}
            onPress={() => void openUrlSafely(ALTIN_KASAM_INSTAGRAM_URL)}
            accessibilityRole="link"
          >
            Instagram ›
          </AppText>
        }
      />

      {loading ? (
        <View style={styles.grid} accessibilityLabel="Reels özetleri yükleniyor">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <View key={i} style={[styles.cell, cell]}>
              <ReelTileSkeleton />
            </View>
          ))}
        </View>
      ) : !latest ? (
        <EmptyState
          title={failed ? 'Özetler alınamadı' : 'Henüz özet yok'}
          message={
            failed
              ? 'Bağlantını kontrol edip aşağı çekerek yenileyebilirsin.'
              : 'Yeni reels paylaştıkça kısa özetleri burada olacak.'
          }
          actionLabel={failed ? 'Yenile' : 'Instagram’da gör'}
          onAction={() => (failed ? onRetry() : void openUrlSafely(ALTIN_KASAM_INSTAGRAM_URL))}
        />
      ) : (
        <>
          <ReelFeaturedCard reel={latest} seen={seenIds.has(latest.id)} onPress={() => openReel(latest)} />
          {older.length ? (
            <View style={styles.section}>
              <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>
                {`ÖNCEKİ ÖZETLER · ${older.length}`}
              </AppText>
              <View style={styles.grid}>
                {shown.map((reel) => (
                  <View key={reel.id} style={[styles.cell, cell]}>
                    <ReelTile reel={reel} seen={seenIds.has(reel.id)} onPress={() => openReel(reel)} />
                  </View>
                ))}
              </View>
              {shown.length < older.length ? (
                <Pressable
                  onPress={() => router.push('/reels')}
                  style={styles.seeAll}
                  accessibilityRole="button"
                  accessibilityLabel="Tüm reels özetlerini gör"
                >
                  <AppText variant="bodyStrong" tone="gold">
                    {`Tümünü gör (${reels.length}) ›`}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  root: { gap: paddings.sm },
  link: { fontWeight: '600', paddingTop: 4 },
  section: { gap: paddings.xs },
  sectionTitle: { letterSpacing: 0.6 },
  // Hücreler yarım boşlukla çevrili; dıştaki yarım boşluk negatif kenarla dengelenir.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -GRID_GAP / 2, rowGap: GRID_GAP },
  cell: { paddingHorizontal: GRID_GAP / 2 },
  seeAll: { alignSelf: 'center', paddingVertical: paddings.xs },
}));
