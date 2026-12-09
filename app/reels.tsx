import { pageMetadata } from '@/src/core/web/seo';
import { useReelSummaries } from '@/src/viewmodels/community/useReelSummaries';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Screen } from '@/src/widgets/atoms/Screen';
import { ReelsSection } from '@/src/widgets/organisms/ReelsSection';
import type { GenerateMetadataFunction } from 'expo-router/server';
import React from 'react';
import { StyleSheet } from 'react-native';

/** Sunucu çıktısındaki sayfa başlığı ve açıklaması (arama ve paylaşım önizlemesi). */
export const generateMetadata: GenerateMetadataFunction = () =>
  pageMetadata({
    title: 'Altın Kasam reels özetleri',
    description: 'Altın Kasam Instagram reels videolarının kısa ve bilgilendirici özetleri.',
    path: '/reels',
  });

/** Tüm reels özetleri: Analiz ekranındaki "Tümünü gör" bağlantısından açılır. */
export default function ReelsScreen() {
  const reels = useReelSummaries();
  return (
    <Screen scroll webWidth="readable" onRefresh={() => void reels.refresh()} refreshing={reels.refreshing}>
      <ReelsSection
        reels={reels.reels}
        loading={reels.loading}
        failed={reels.failed}
        seenIds={reels.seenIds}
        onRetry={() => void reels.refresh()}
        filterable
      />
      <AppText variant="caption" tone="tertiary" style={styles.disclaimer}>
        Bilgilendirme amaçlıdır, yatırım tavsiyesi değildir.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  disclaimer: { textAlign: 'center' },
});
