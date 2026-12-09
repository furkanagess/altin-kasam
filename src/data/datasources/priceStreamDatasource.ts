import type { HasfiyatItem, HasfiyatPricesResponse } from '@/src/data/datasources/hasfiyatTypes';
import { normalizeTitle } from '@/src/core/constants/hasfiyatPriceMap';

/**
 * Canlı fiyat akışının adresi (aracı sunucu, `relay/`). Boşsa akış kullanılmaz ve fiyatlar
 * eskisi gibi `/api/prices` yoklamasıyla gelir. Örn. `wss://fiyat.altinkasam.app/stream`.
 */
export const PRICE_STREAM_URL = process.env.EXPO_PUBLIC_PRICE_STREAM_URL?.trim() || '';

export type PriceStreamStatus = 'connecting' | 'live' | 'down';

export type PriceStreamListener = {
  /** Her görüntü/yamadan sonra birleşmiş tam liste (`/api/prices` gövdesiyle aynı biçim). */
  onPrices: (response: HasfiyatPricesResponse) => void;
  onStatus: (status: PriceStreamStatus) => void;
};

type PatchItem = Partial<HasfiyatItem> & { title: string; removed?: true };
type StreamMessage =
  | ({ type: 'snapshot' } & HasfiyatPricesResponse)
  | { type: 'patch'; lastUpdate: string | null; stale: boolean; items: PatchItem[] };

const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
/** Bağlantı açık ama bu süre içinde ilk görüntü gelmezse kopuk sayılır (REST yedeği devreye girer). */
const FIRST_MESSAGE_TIMEOUT_MS = 10_000;

/**
 * Aracı sunucuya tek WebSocket bağlantısı: açılışta tam görüntü, sonra yalnızca değişen kalemler.
 * Kopunca artan beklemelerle yeniden bağlanır. React Native ve tarayıcının yerleşik `WebSocket`'ini
 * kullanır; ek paket gerekmez. Sunucu 25 sn'de bir ping atar, platform kendiliğinden yanıtlar.
 */
export class PriceStreamDatasource {
  private socket: WebSocket | null = null;
  private listener: PriceStreamListener | null = null;
  private items = new Map<string, HasfiyatItem>();
  private backoff = MIN_BACKOFF_MS;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private firstMessageTimer: ReturnType<typeof setTimeout> | null = null;
  private status: PriceStreamStatus = 'down';

  constructor(
    private readonly url: string = PRICE_STREAM_URL,
    private readonly titles: readonly string[] = [],
  ) {}

  get enabled(): boolean {
    return Boolean(this.url) && typeof WebSocket !== 'undefined';
  }

  start(listener: PriceStreamListener): void {
    this.listener = listener;
    if (!this.enabled || this.socket) return;
    this.connect();
  }

  /** Arka plana geçince çağrılır: bağlantı kapanır, yeniden bağlanma planı iptal edilir. */
  stop(): void {
    this.clearTimers();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      try {
        socket.close();
      } catch {
        // Zaten kapanmış.
      }
    }
    this.setStatus('down');
    this.listener = null;
  }

  private connect() {
    const query = this.titles.length ? `?titles=${encodeURIComponent(this.titles.join(','))}` : '';
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url + query);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.socket = socket;
    this.setStatus('connecting');

    socket.onopen = () => {
      this.firstMessageTimer = setTimeout(() => {
        // Sunucu açık ama veri vermiyor (ör. ısınıyor): REST yedeği çalışsın, bağlantı açık kalır.
        if (this.status !== 'live') this.setStatus('down');
      }, FIRST_MESSAGE_TIMEOUT_MS);
    };

    socket.onmessage = (event) => {
      let message: StreamMessage;
      try {
        message = JSON.parse(String(event.data)) as StreamMessage;
      } catch {
        return;
      }
      this.apply(message);
    };

    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.setStatus('down');
      this.scheduleRetry();
    };

    // Hata ardından `onclose` gelir; yeniden bağlanma orada.
    socket.onerror = () => {};
  }

  private apply(message: StreamMessage) {
    if (message.type === 'snapshot') {
      this.items = new Map(message.items.map((item) => [normalizeTitle(item.title), item]));
    } else if (message.type === 'patch') {
      for (const patch of message.items) {
        const key = normalizeTitle(patch.title);
        if (patch.removed) {
          this.items.delete(key);
          continue;
        }
        const prev = this.items.get(key);
        // Yalın yamada gün istatistiği gelmez; öncekisi korunur.
        const next: HasfiyatItem = {
          title: patch.title,
          bid: patch.bid ?? prev?.bid ?? NaN,
          ask: patch.ask ?? prev?.ask ?? NaN,
          changePercent: patch.changePercent !== undefined ? patch.changePercent : (prev?.changePercent ?? null),
          day: patch.day !== undefined ? patch.day : (prev?.day ?? null),
        };
        if (next.bid > 0 && next.ask > 0) this.items.set(key, next);
      }
    } else {
      return;
    }
    // Görüntü gelmeden yama gelmez; yine de boş listeyle uygulamayı rahatsız etme.
    if (!this.items.size) return;
    this.backoff = MIN_BACKOFF_MS;
    if (this.firstMessageTimer) {
      clearTimeout(this.firstMessageTimer);
      this.firstMessageTimer = null;
    }
    this.setStatus('live');
    this.listener?.onPrices({
      source: 'harem',
      lastUpdate: message.lastUpdate,
      stale: message.stale,
      items: [...this.items.values()],
    });
  }

  private scheduleRetry() {
    if (!this.listener || this.retryTimer) return;
    const wait = this.backoff + Math.random() * 500;
    this.backoff = Math.min(this.backoff * 2, MAX_BACKOFF_MS);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.listener && !this.socket) this.connect();
    }, wait);
  }

  private clearTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.firstMessageTimer) clearTimeout(this.firstMessageTimer);
    this.retryTimer = null;
    this.firstMessageTimer = null;
  }

  private setStatus(status: PriceStreamStatus) {
    if (this.status === status) return;
    this.status = status;
    this.listener?.onStatus(status);
  }
}
