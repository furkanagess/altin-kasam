import { fetchJson } from '@/src/data/datasources/http';
import type { ReelChapter, ReelSummary } from '@/src/domain/models';

export interface IReelSummaryDatasource {
  list(): Promise<ReelSummary[]>;
}

/**
 * Özetler uygulama paketinde değil, Firebase Hosting'deki `firebase/public/reels.json` dosyasındadır;
 * yeni reels için uygulama güncellemesi gerekmez (`npm run reels:deploy`). Adres herkese açıktır.
 */
const URL = process.env.EXPO_PUBLIC_REELS_URL || 'https://altin-kasam-628d2.web.app/reels.json';
const TIMEOUT_MS = 10_000;
const MAX_POINTS = 4;
const MAX_CHAPTERS = 12;
/** Instagram reels en fazla 3 dakika; daha uzun süre bozuk veridir. */
const MAX_DURATION_SEC = 180;

const isString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/**
 * Kapak JSON'da dosyaya göre yazılır (`reels/tr-13.jpg`); tam adres de kabul edilir. React Native'in
 * `URL` sınıfı göreli adres çözmediği için birleştirme elle yapılır.
 */
function resolveCover(cover: unknown, base: string): string | undefined {
  if (!isString(cover)) return undefined;
  if (/^https:\/\//.test(cover)) return cover;
  if (cover.includes('..') || cover.startsWith('/')) return undefined;
  const dir = base.replace(/[^/]*$/, '');
  return /^https?:\/\//.test(dir) ? dir + cover : undefined;
}

const optionalText = (v: unknown): string | undefined => (isString(v) ? v.trim() : undefined);

/** Bozuk adım atlanır; saniye yoksa ya da geçersizse adım yine gösterilir, yalnızca zamanı çıkmaz. */
function parseChapters(raw: unknown): ReelChapter[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const chapters = raw
    .map((c): ReelChapter | null => {
      if (!c || typeof c !== 'object') return null;
      const { at, text } = c as Record<string, unknown>;
      if (!isString(text)) return null;
      const valid = typeof at === 'number' && Number.isFinite(at) && at >= 0 && at <= MAX_DURATION_SEC;
      return valid ? { at, text: text.trim() } : { text: text.trim() };
    })
    .filter((c): c is ReelChapter => c !== null)
    .slice(0, MAX_CHAPTERS);
  return chapters.length ? chapters : undefined;
}

/** Eksik ya da bozuk kayıt atlanır; biri tüm listeyi düşürmez. Video alanları isteğe bağlıdır. */
function parse(raw: unknown, base: string): ReelSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (![r.id, r.title, r.publishedAt].every(isString)) return null;
  if (Number.isNaN(Date.parse(r.publishedAt as string))) return null;
  const points = (Array.isArray(r.points) ? r.points : []).filter(isString).slice(0, MAX_POINTS);
  if (!points.length) return null;
  const reelUrl = isString(r.reelUrl) && /^https:\/\/(www\.)?instagram\.com\//.test(r.reelUrl) ? r.reelUrl : undefined;
  return {
    id: r.id as string,
    title: r.title as string,
    points,
    publishedAt: r.publishedAt as string,
    reelUrl,
    coverUrl: resolveCover(r.cover, base),
    category: optionalText(r.category),
    takeaway: optionalText(r.takeaway),
    chapters: parseChapters(r.chapters),
    durationSec:
      typeof r.durationSec === 'number' && r.durationSec > 0 && r.durationSec <= MAX_DURATION_SEC
        ? Math.round(r.durationSec)
        : undefined,
    sources: optionalText(r.sources),
    discussion: optionalText(r.discussion),
  };
}

export class RemoteReelSummaryDatasource implements IReelSummaryDatasource {
  constructor(private readonly url: string = URL) {}

  async list(): Promise<ReelSummary[]> {
    const data = await fetchJson<unknown>(this.url, TIMEOUT_MS);
    const items = Array.isArray(data) ? data : [];
    return items.map((item) => parse(item, this.url)).filter((r): r is ReelSummary => r !== null);
  }
}
