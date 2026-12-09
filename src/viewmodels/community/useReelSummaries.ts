import { reelSummaryRepository, seenReelRepository } from '@/src/data/repositories/reelSummaryRepository';
import type { ReelSummary } from '@/src/domain/models';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

/**
 * @altinkasam_ reels özetleri (yeniden eskiye) ve görülenler. Alınamazsa liste boş kalır ve bölüm
 * gizlenir. Görülenler ekrana her dönüşte yenilenir: detaydan geri gelince çerçeve söner.
 */
export function useReelSummaries() {
  const [reels, setReels] = useState<ReelSummary[] | null>(null);
  const [seenIds, setSeenIds] = useState<ReadonlySet<string>>(new Set());

  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  /** Aşağı çekip yenileme: önbellek atlanır; liste ekranda kalır. */
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setReels(await reelSummaryRepository.list(true));
      setFailed(false);
    } catch {
      setReels((prev) => prev ?? []);
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    reelSummaryRepository
      .list()
      .then((items) => {
        if (alive) {
          setReels(items);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!alive) return;
        setReels([]);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void seenReelRepository.list().then((ids) => {
        if (alive) setSeenIds(new Set(ids));
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  const markSeen = useCallback(async (id: string) => {
    setSeenIds(new Set(await seenReelRepository.markSeen(id)));
  }, []);

  return { reels: reels ?? [], loading: reels === null, failed, refreshing, seenIds, markSeen, refresh };
}
