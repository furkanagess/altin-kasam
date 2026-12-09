/**
 * Hasfiyat istemcisi (yalnızca sunucu): API anahtarı `HASFIYAT_API_KEY` ortam değişkeninde durur,
 * istemci paketine girmez. Yanıt düz sayılara çevrilir ve kısa süre önbellekte tutulur; `/api/prices`
 * ve `/api/alarm-values` aynı önbelleği paylaşır, böylece Hasfiyat REST kotası tek yerden harcanır.
 */

import { PRICES_ERROR_BACKOFF_S, PRICES_TTL_CLOSED_S, PRICES_TTL_OPEN_S } from '@/src/core/constants/hasfiyatCache';
import type { HasfiyatItem, HasfiyatPricesResponse } from '@/src/data/datasources/hasfiyatTypes';
import { isMarketClosed } from '@/src/utils/marketHours';
import { acquireUpstream, reportUpstreamStatus } from '@/src/server/upstreamGuard';

const UPSTREAM = 'https://api.hasfiyat.com/api/prices';
const SOURCE = 'harem';
const TIMEOUT_MS = 8_000;

type UpstreamItem = Record<string, unknown> & { title?: string; buy?: unknown; sell?: unknown };

export type UpstreamResponse = {
  source?: string;
  data?: UpstreamItem[];
  stale?: boolean | null;
  lastUpdate?: string | null;
};

/** Piyasa kapalıyken fiyat değişmez; önbellek süresi uzar. */
export function pricesTtlSeconds(now = Date.now()): number {
  return isMarketClosed(now) ? PRICES_TTL_CLOSED_S : PRICES_TTL_OPEN_S;
}

/** Son hata; kısa süre aynen döner, Hasfiyat'a yeniden gidilmez. */
let failure: { at: number; result: Extract<PricesResult, { ok: false }> } | null = null;

let cache: { at: number; body: HasfiyatPricesResponse } | null = null;

/**
 * Metin fiyatlar her zaman Türkçe biçimlidir: nokta binlik, virgül ondalık ayırıcı
 * ("6.584,13", "10.687" = on bin altı yüz seksen yedi). `stats` içindeki değerler düz sayıdır.
 */
function parseTrNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  return Number(value.replace(/[^\d,-]/g, '').replace(',', '.'));
}

type SideValues = { buy?: number };
type UpstreamStats = {
  changePercent?: SideValues;
  previousClose?: SideValues;
  open?: SideValues;
  high?: SideValues;
  low?: SideValues;
};

const positive = (value: unknown): value is number => typeof value === 'number' && value > 0;

/** `stats=1` yalnızca Harem kalemlerinde gelir; türetilmiş kalemlerde (GRAM ALTIN) `null`dır. */
function readDay(item: UpstreamItem): HasfiyatItem['day'] {
  const stats = item.stats as UpstreamStats | null | undefined;
  const open = stats?.open?.buy;
  const high = stats?.high?.buy;
  const low = stats?.low?.buy;
  const previousClose = stats?.previousClose?.buy;
  if (!positive(open) || !positive(high) || !positive(low) || !positive(previousClose)) return null;
  return { open, high, low, previousClose };
}

function readChangePercent(item: UpstreamItem, bid: number): number | null {
  const stats = item.stats as UpstreamStats | null | undefined;
  const direct = stats?.changePercent?.buy;
  if (typeof direct === 'number' && Number.isFinite(direct)) return direct;
  const previous = stats?.previousClose?.buy;
  if (typeof previous === 'number' && previous > 0) return Math.round(((bid - previous) / previous) * 10_000) / 100;
  return null;
}

function normalize(data: UpstreamResponse): HasfiyatPricesResponse {
  const items: HasfiyatItem[] = [];
  for (const item of data.data ?? []) {
    const bid = parseTrNumber(item.buy);
    const ask = parseTrNumber(item.sell);
    if (!item.title || !(bid > 0) || !(ask > 0)) continue;
    items.push({
      title: item.title,
      bid,
      ask,
      changePercent: readChangePercent(item, bid),
      day: readDay(item),
    });
  }
  return {
    source: data.source ?? SOURCE,
    lastUpdate: data.lastUpdate ?? null,
    stale: data.stale === true,
    items,
  };
}

export type PricesResult =
  | { ok: true; body: HasfiyatPricesResponse; raw?: UpstreamResponse }
  | { ok: false; status: number; error: string; reason?: string | null };

/** Kesintide son iyi fiyat (eski olarak işaretli) verilir; hiç yoksa hata. */
function orStale(result: Extract<PricesResult, { ok: false }>, wantsRaw = false): PricesResult {
  return !wantsRaw && cache ? { ok: true, body: { ...cache.body, stale: true } } : result;
}

function remember(result: Extract<PricesResult, { ok: false }>): Extract<PricesResult, { ok: false }> {
  failure = { at: Date.now(), result };
  return result;
}

/** Önbellekteki ya da Hasfiyat'tan alınan güncel fiyatlar; `raw` yalnızca geliştirmede kalem adlarını görmek içindir. */
export async function loadPrices(wantsRaw = false): Promise<PricesResult> {
  const key = process.env.HASFIYAT_API_KEY;
  if (!key) return { ok: false, status: 503, error: 'not_configured' };
  if (!wantsRaw && cache && Date.now() - cache.at < pricesTtlSeconds() * 1000) return { ok: true, body: cache.body };
  if (!wantsRaw && failure && Date.now() - failure.at < PRICES_ERROR_BACKOFF_S * 1000) return orStale(failure.result);
  if (!wantsRaw && inflight) return inflight;
  // Bütçe dolduysa ya da Hasfiyat kota/anahtar hatası verdiyse gidilmez; son iyi fiyat (eski de
  // olsa) verilir. Hiç yoksa 429 (503 değil: istemci 503'ü "uç yok" sayıp 5 dk bekler).
  if (!acquireUpstream('prices')) {
    return orStale({ ok: false, status: 429, error: 'busy' });
  }
  if (wantsRaw) return fetchUpstream(key, true);
  // Önbellek süresi dolduğunda aynı anda gelen istekler tek Hasfiyat çağrısını paylaşır.
  inflight = fetchUpstream(key, false).finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Önbellekteki son fiyat listesinin kalem adları; Hasfiyat'a gitmez (geçmiş ucunun sembol denetimi). */
export function cachedTitles(): readonly string[] {
  return cache?.body.items.map((item) => item.title) ?? [];
}

let inflight: Promise<PricesResult> | null = null;

/**
 * Canlı akışı tutan aracı sunucu (`relay/`) yapılandırıldıysa fiyatlar önce oradan okunur: aynı
 * gövde, Hasfiyat REST kotasından düşmez. Aracı ulaşılamaz ya da fiyatı eskiyse Hasfiyat'a gidilir.
 */
const RELAY_SNAPSHOT_TIMEOUT_MS = 3_000;

async function fetchFromRelay(): Promise<HasfiyatPricesResponse | null> {
  const base = process.env.PRICE_RELAY_URL?.trim().replace(/\/+$/, '');
  if (!base) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RELAY_SNAPSHOT_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/snapshot`, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!res.ok) return null;
    const body = (await res.json()) as HasfiyatPricesResponse;
    return !body.stale && body.items?.length ? body : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchUpstream(key: string, wantsRaw: boolean): Promise<PricesResult> {
  if (!wantsRaw) {
    const relayed = await fetchFromRelay();
    if (relayed) {
      cache = { at: Date.now(), body: relayed };
      failure = null;
      return { ok: true, body: relayed };
    }
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Hasfiyat REST kotasından düşen gerçek istek; sayım için günlüğe yazılır.
    console.log('[hasfiyat] upstream prices');
    const res = await fetch(`${UPSTREAM}?source=${SOURCE}&stats=1&turetilmis=1`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      reportUpstreamStatus(res.status, res.headers.get('retry-after'));
      const detail = (await res.json().catch(() => null)) as { reason?: string } | null;
      return orStale(remember({ ok: false, status: 502, error: 'upstream', reason: detail?.reason ?? null }), wantsRaw);
    }
    const data = (await res.json()) as UpstreamResponse;
    const body = normalize(data);
    if (wantsRaw) return { ok: true, body, raw: data };
    if (!body.items.length) return remember({ ok: false, status: 502, error: 'empty' });
    cache = { at: Date.now(), body };
    failure = null;
    return { ok: true, body };
  } catch {
    return orStale(remember({ ok: false, status: 504, error: 'unreachable' }), wantsRaw);
  } finally {
    clearTimeout(timeout);
  }
}
