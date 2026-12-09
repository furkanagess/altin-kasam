import { openUrlSafely } from '@/src/core/linking/openUrlSafely';
import { makeStyles, paddings, radii } from '@/src/core/theme';
import { useBreakpoint } from '@/src/core/theme/web';
import type { ReelSummary } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { InstagramIcon } from '@/src/widgets/atoms/InstagramIcon';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { HashtagChip } from '@/src/widgets/molecules/HashtagChip';
import { ScrollRow } from '@/src/widgets/molecules/ScrollRow';
import { SectionHeader } from '@/src/widgets/molecules/SectionHeader';
import { ReelFeaturedCard } from '@/src/widgets/organisms/ReelFeaturedCard';
import { ALTIN_KASAM_INSTAGRAM_URL, ReelTile, ReelTileSkeleton } from '@/src/widgets/organisms/ReelTile';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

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
  /** Tüm özetler ekranı: video serisine göre süzgeç ("Neden oynadı?", "Birikim rehberi"…). */
  filterable?: boolean;
};

/** Seriler en çok videosu olandan aza; seriye bağlı olmayan özet yalnızca "Tümü"nde görünür. */
function categoriesOf(reels: ReelSummary[]): string[] {
  const counts = new Map<string, number>();
  for (const r of reels) if (r.category) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

/** Analiz ekranındaki "Altın Kasam’dan" bölümü: en son reels kartta, öncekiler kapak ızgarasında. */
export function ReelsSection({ reels, loading, failed, seenIds, onRetry, previewCount, filterable }: Props) {
  const styles = useStyles();
  const columns = COLUMNS[useBreakpoint()];
  const cell = { width: `${100 / columns}%` as const };
  const categories = useMemo(() => (filterable ? categoriesOf(reels) : []), [filterable, reels]);
  const [category, setCategory] = useState<string | null>(null);
  // Yenilemeden sonra seçili seri listeden kalkarsa "Tümü"ne dönülür.
  const active = category && categories.includes(category) ? category : null;
  const visible = active ? reels.filter((r) => r.category === active) : reels;
  const [latest, ...older] = visible;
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
          <Pressable
            onPress={() => void openUrlSafely(ALTIN_KASAM_INSTAGRAM_URL)}
            style={({ pressed }) => [styles.igLink, pressed && styles.igPressed]}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel="Altın Kasam Instagram hesabı"
          >
            <InstagramIcon size={18} />
            <AppText variant="caption" style={styles.igHandle}>
              @altinkasam_
            </AppText>
          </Pressable>
        }
      />

      {categories.length > 1 ? (
        <ScrollRow
          style={styles.bleed}
          contentContainerStyle={styles.chips}
          arrows={Platform.OS === 'web'}
          aria-label="Reels serileri"
        >
          <HashtagChip label={`Tümü · ${reels.length}`} active={!active} onPress={() => setCategory(null)} />
          {categories.map((name) => (
            <HashtagChip
              key={name}
              label={name}
              active={active === name}
              onPress={() => setCategory(active === name ? null : name)}
            />
          ))}
        </ScrollRow>
      ) : null}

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
                {`${active ? 'BU SERİDEN DAHA FAZLA' : 'ÖNCEKİ ÖZETLER'} · ${older.length}`}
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

const useStyles = makeStyles((colors) => ({
  root: { gap: paddings.sm },
  igLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    paddingLeft: 4,
    paddingRight: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
  igPressed: { opacity: 0.7 },
  igHandle: { color: colors.text.primary, fontWeight: '700' },
  section: { gap: paddings.xs },
  sectionTitle: { letterSpacing: 0.6 },
  // Hücreler yarım boşlukla çevrili; dıştaki yarım boşluk negatif kenarla dengelenir.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -GRID_GAP / 2, rowGap: GRID_GAP },
  cell: { paddingHorizontal: GRID_GAP / 2 },
  seeAll: { alignSelf: 'center', paddingVertical: paddings.xs },
  bleed: { marginHorizontal: -paddings.screen },
  chips: { gap: paddings.xs, paddingHorizontal: paddings.screen },
}));
