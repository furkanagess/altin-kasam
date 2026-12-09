/**
 * Fiyat durumu: Hasfiyat akışından gelen anlık alış/satış ile REST'ten gelen günlük istatistikleri
 * (`stats=1`) birleştirir. Çıktı, uygulamanın `/api/prices` ucundaki `HasfiyatItem` biçimiyle
 * aynıdır (src/data/datasources/hasfiyatTypes.ts): uygulama iki kaynağı aynı kodla işler.
 */

/**
 * Metin fiyatlar Türkçe biçimlidir: nokta binlik, virgül ondalık ("6.584,13", "10.687").
 * Uygulamadaki `parseTrNumber` (src/server/hasfiyatPrices.ts) ile aynı kural.
 */
export function parseTrNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  return Number(value.replace(/[^\d,-]/g, '').replace(',', '.'));
}

/** Uygulamadaki `normalizeTitle` (src/core/constants/hasfiyatPriceMap.ts) ile aynı kural. */
export function normalizeTitle(title) {
  return String(title)
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9/]/g, '');
}

const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Alış tarafının günlük istatistiği; türetilmiş kalemlerde (GRAM ALTIN) gelmez. */
function readDay(stats) {
  const open = stats?.open?.buy;
  const high = stats?.high?.buy;
  const low = stats?.low?.buy;
  const previousClose = stats?.previousClose?.buy;
  if (!positive(open) || !positive(high) || !positive(low) || !positive(previousClose)) return null;
  return { open, high, low, previousClose };
}

const round2 = (n) => Math.round(n * 100) / 100;

/** Akış `ALTIN/GÜMÜŞ` vermez; ons fiyatlarının orta değerinden hesaplanır. */
const RATIO_TITLE = 'ALTIN/GÜMÜŞ';
/**
 * REST'in türettiği ve akışta karşılığı olmayan kalemler. Yalnızca 5 dakikada bir tazelendikleri
 * için akış canlıyken gönderilmez: eski fiyat canlı gibi görünmesin. Uygulama gram altında
 * önce `KÜLÇE ALTIN`'a bakar (GRAM_GOLD_TITLES).
 */
const REST_ONLY_TITLES = new Set([normalizeTitle('GRAM ALTIN')]);

function sameDay(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.open === b.open && a.high === b.high && a.low === b.low && a.previousClose === b.previousClose;
}

/**
 * Tek kaynaklı fiyat durumu. `applyStream` ve `applyRest` değişen kalemlerin adlarını döndürür;
 * sunucu bunları biriktirip istemcilere yama olarak yollar.
 */
export class PriceBook {
  constructor() {
    /** @type {Map<string, {title: string, bid: number, ask: number, changePercent: number | null, day: object | null}>} */
    this.items = new Map();
    /** Son REST yanıtının günlük istatistikleri ve yüzdeleri, normalize başlıkla. */
    this.stats = new Map();
    this.lastUpdate = null;
    /** Akıştan en son mesaj zamanı (ms); 0 = hiç gelmedi. */
    this.streamAt = 0;
  }

  /** Değişim (%), önceki kapanışa göre; istatistik yoksa REST'in verdiği yüzde, o da yoksa null. */
  changeFor(key, bid) {
    const s = this.stats.get(key);
    const previous = s?.day?.previousClose;
    if (positive(previous)) return round2(((bid - previous) / previous) * 100);
    return typeof s?.changePercent === 'number' ? s.changePercent : null;
  }

  /** @returns {Set<string>} değişen normalize başlıklar */
  set(key, next) {
    const prev = this.items.get(key);
    if (
      prev &&
      prev.bid === next.bid &&
      prev.ask === next.ask &&
      prev.changePercent === next.changePercent &&
      sameDay(prev.day, next.day)
    ) {
      return false;
    }
    this.items.set(key, next);
    return true;
  }

  /** Akış mesajı: kaynağın bütün kalemleri `{ title, buy, sell }` (metin). */
  applyStream(list, now = Date.now()) {
    const changed = new Set();
    for (const raw of list) {
      if (!raw?.title) continue;
      const bid = parseTrNumber(raw.buy);
      const ask = parseTrNumber(raw.sell);
      if (!(bid > 0) || !(ask > 0)) continue;
      const key = normalizeTitle(raw.title);
      const next = {
        title: raw.title,
        bid,
        ask,
        changePercent: this.changeFor(key, bid),
        day: this.stats.get(key)?.day ?? null,
      };
      if (this.set(key, next)) changed.add(key);
    }
    for (const key of REST_ONLY_TITLES) if (this.items.delete(key)) changed.add(key);
    if (this.updateRatio()) changed.add(normalizeTitle(RATIO_TITLE));
    this.streamAt = now;
    this.lastUpdate = new Date(now).toISOString();
    return changed;
  }

  /**
   * REST yanıtı (`stats=1&turetilmis=1`). Günlük istatistikler her zaman alınır; fiyatlar yalnızca
   * akış yoksa (`includePrices`) yazılır, çünkü akış REST'ten tazedir.
   */
  applyRest(body, { includePrices }) {
    const changed = new Set();
    for (const raw of body?.data ?? []) {
      if (!raw?.title) continue;
      const key = normalizeTitle(raw.title);
      const bid = parseTrNumber(raw.buy);
      const ask = parseTrNumber(raw.sell);
      const day = readDay(raw.stats);
      const changePercent = raw.stats?.changePercent?.buy;
      this.stats.set(key, { day, changePercent: Number.isFinite(changePercent) ? changePercent : null });
      const current = this.items.get(key);
      if (includePrices) {
        if (!(bid > 0) || !(ask > 0)) continue;
        if (this.set(key, { title: raw.title, bid, ask, changePercent: this.changeFor(key, bid), day })) changed.add(key);
      } else if (current) {
        // Fiyat akıştan kalır; yalnızca gün istatistiği ve ona bağlı yüzde güncellenir.
        if (this.set(key, { ...current, day, changePercent: this.changeFor(key, current.bid) })) changed.add(key);
      }
    }
    if (includePrices) {
      if (this.updateRatio()) changed.add(normalizeTitle(RATIO_TITLE));
      if (body?.lastUpdate) this.lastUpdate = body.lastUpdate;
    }
    return changed;
  }

  /** ALTIN/GÜMÜŞ = ons altın ÷ ons gümüş (orta değerler). */
  updateRatio() {
    const gold = this.items.get(normalizeTitle('ONS'));
    const silver = this.items.get(normalizeTitle('GÜMÜŞ ONS'));
    if (!gold || !silver) return false;
    const value = round2((gold.bid + gold.ask) / 2 / ((silver.bid + silver.ask) / 2));
    if (!positive(value)) return false;
    return this.set(normalizeTitle(RATIO_TITLE), { title: RATIO_TITLE, bid: value, ask: value, changePercent: null, day: null });
  }

  /** `/api/prices` ile aynı gövde. `filter`: normalize başlık kümesi (yoksa hepsi). */
  snapshot({ stale, filter } = {}) {
    const items = [];
    for (const [key, item] of this.items) if (!filter || filter.has(key)) items.push(item);
    return { source: 'harem', lastUpdate: this.lastUpdate, stale: Boolean(stale), items };
  }

  /** Yama: yalnızca değişen kalemler; gün istatistiği değişmediyse gönderilmez (bant genişliği). */
  patch(keys, { stale, filter, withDay }) {
    const items = [];
    for (const key of keys) {
      if (filter && !filter.has(key)) continue;
      const item = this.items.get(key);
      if (!item) {
        items.push({ title: key, removed: true });
        continue;
      }
      items.push(withDay ? item : { title: item.title, bid: item.bid, ask: item.ask, changePercent: item.changePercent });
    }
    return items.length ? { type: 'patch', lastUpdate: this.lastUpdate, stale: Boolean(stale), items } : null;
  }
}
