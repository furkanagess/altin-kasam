import {
  RemoteReelSummaryDatasource,
  type IReelSummaryDatasource,
} from '@/src/data/datasources/reelSummaryDatasource';
import { storageGet, storageSet } from '@/src/core/storage/storage';
import type { ReelSummary } from '@/src/domain/models';

const CACHE_MS = 10 * 60_000;
/** Topluluk sekmesinde yatay listede gösterilen en fazla özet. */
const MAX_ITEMS = 20;

export class ReelSummaryRepository {
  private cache: { at: number; items: ReelSummary[] } | null = null;

  constructor(private readonly datasource: IReelSummaryDatasource = new RemoteReelSummaryDatasource()) {}

  /** Yeniden eskiye. `force` aşağı çekip yenilemede önbelleği atlar. */
  async list(force = false): Promise<ReelSummary[]> {
    if (!force && this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.items;
    const items = [...(await this.datasource.list())]
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, MAX_ITEMS);
    this.cache = { at: Date.now(), items };
    return items;
  }
}

export const reelSummaryRepository = new ReelSummaryRepository();

const SEEN_KEY = 'altin_kasam_seen_reels_v1';
const MAX_SEEN = 200;

/** Detayı açılmış reels özetleri; şeritte altın çerçeve yalnızca görülmemişlerde kalır. */
export class SeenReelRepository {
  async list(): Promise<string[]> {
    return (await storageGet<string[]>(SEEN_KEY)) ?? [];
  }

  async markSeen(id: string): Promise<string[]> {
    const current = await this.list();
    if (current.includes(id)) return current;
    const next = [id, ...current].slice(0, MAX_SEEN);
    await storageSet(SEEN_KEY, next);
    return next;
  }
}

export const seenReelRepository = new SeenReelRepository();
