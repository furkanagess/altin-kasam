import type { ChartUnit, Currency, Timeframe } from '@/src/core/constants/app';
import type { IMarketDatasource } from '@/src/data/datasources/marketDatasource';
import { HasfiyatMarketDatasource, STREAM_TITLES } from '@/src/data/datasources/hasfiyatMarketDatasource';
import {
  PRICE_STREAM_URL,
  PriceStreamDatasource,
  type PriceStreamStatus,
} from '@/src/data/datasources/priceStreamDatasource';
import type { HasfiyatPricesResponse } from '@/src/data/datasources/hasfiyatTypes';
import { BRENT, type BrentSymbol, type MetalSymbol } from '@/src/domain/enums';
import { fetchBrentHistory } from '@/src/data/datasources/brentHistoryDatasource';
import type { ChartSeries, MarketSnapshot } from '@/src/domain/models';

/**
 * Fiyatlar canlı akıştan (`applyStream`, aracı sunucu yapılandırıldıysa) ya da REST ile (Hasfiyat,
 * sunucu ucu üzerinden) düzenli aralıklarla gelir; istek başarısız olursa son başarılı snapshot
 * `stale: true` olarak kalır.
 */
export class MarketRepository {
  private lastSnapshot: MarketSnapshot | null = null;

  /** Akıştan gelen yanıtlar sırayla işlenir; geç biten eski çevrim yenisinin üzerine yazmaz. */
  private streamSeq = 0;

  constructor(
    private readonly datasource: IMarketDatasource = new HasfiyatMarketDatasource(),
    private readonly stream = new PriceStreamDatasource(PRICE_STREAM_URL, STREAM_TITLES),
  ) {}

  /** Canlı akış adresi yapılandırıldı ve kaynak akışı destekliyor. */
  get liveAvailable(): boolean {
    return this.stream.enabled && Boolean(this.datasource.quotesFrom);
  }

  /**
   * Canlı akışı başlatır (uygulama öndeyken). Her fiyat değişiminde yeni snapshot gelir; akış
   * koparsa `onStatus('down')` ile bildirilir ve çağıran REST yoklamasına döner.
   */
  startLive(handlers: { onSnapshot: (snapshot: MarketSnapshot) => void; onStatus: (status: PriceStreamStatus) => void }): void {
    if (!this.liveAvailable) return;
    this.stream.start({
      onPrices: (response) => {
        const seq = ++this.streamSeq;
        this.applyStream(response).then(
          (snapshot) => {
            if (seq === this.streamSeq) handlers.onSnapshot(snapshot);
          },
          () => {
            // Çevrilemeyen tek mesaj atlanır; bir sonraki değişimde yeniden denenir.
          },
        );
      },
      onStatus: handlers.onStatus,
    });
  }

  stopLive(): void {
    this.stream.stop();
  }

  /** Canlı akıştan gelen tam liste; REST yanıtıyla aynı yoldan modele çevrilir. */
  async applyStream(response: HasfiyatPricesResponse): Promise<MarketSnapshot> {
    if (!this.datasource.quotesFrom) throw new Error('Kaynak canlı akışı desteklemiyor');
    const quotes = await this.datasource.quotesFrom(response);
    this.lastSnapshot = { ...quotes, updatedAt: Date.now(), stale: response.stale };
    return this.lastSnapshot;
  }

  async getSnapshot(): Promise<MarketSnapshot> {
    try {
      const quotes = await this.datasource.fetchQuotes();
      this.lastSnapshot = { ...quotes, updatedAt: Date.now(), stale: false };
      return this.lastSnapshot;
    } catch (e) {
      if (!this.lastSnapshot) throw e;
      return { ...this.lastSnapshot, stale: true };
    }
  }

  async getHistory(
    symbol: MetalSymbol | BrentSymbol,
    timeframe: Timeframe,
    currency: Currency,
    unit: ChartUnit = 'gram',
  ): Promise<ChartSeries> {
    // Brent varil fiyatıdır; gram/ons ayrımı yoktur, seri her iki birimde de aynıdır.
    if (symbol === BRENT) return { symbol, timeframe, currency, unit, points: await fetchBrentHistory(timeframe, currency) };
    const points = await this.datasource.fetchHistory(symbol, timeframe, currency, unit);
    return { symbol, timeframe, currency, unit, points };
  }
}

export const marketRepository = new MarketRepository();
