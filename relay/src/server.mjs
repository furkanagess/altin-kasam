/**
 * Altın Kasam fiyat aracısı.
 *
 * Hasfiyat'ın WebSocket akışına TEK bağlantıyla bağlanır (Starter pakette 1 eşzamanlı bağlantı
 * hakkı var; anahtar bu sunucuda kalır) ve fiyatları uygulamalara kendi WebSocket'inden dağıtır.
 * Akış REST kotasından düşmez; REST yalnızca günlük istatistikler için 5 dakikada bir ve akış
 * koptuğunda yedek olarak kullanılır.
 *
 *   GET  /health    durum (akış bağlı mı, son mesaj, istemci sayısı)
 *   GET  /snapshot  `/api/prices` ile aynı gövde (uygulamanın sunucu ucu buradan okuyabilir)
 *   WS   /stream    { type: 'snapshot', ...gövde } ardından { type: 'patch', items: [değişenler] }
 *                   ?titles=KÜLÇE ALTIN,USD/TL,...  yalnızca bu kalemler gönderilir
 *
 * Ortam değişkenleri: HASFIYAT_API_KEY (zorunlu), PORT (8080), HASFIYAT_SOURCE (harem).
 * Bu süreç tek kopya çalışmalıdır: iki kopya, tek bağlantı hakkı için yarışır.
 */

import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { PriceBook, normalizeTitle } from './prices.mjs';

const KEY = process.env.HASFIYAT_API_KEY?.trim();
const PORT = Number(process.env.PORT) || 8080;
const SOURCE = process.env.HASFIYAT_SOURCE || 'harem';
const STREAM_URL = 'wss://api.hasfiyat.com/stream';
const REST_URL = 'https://api.hasfiyat.com/api/prices';

/** Günlük istatistik (açılış, önceki kapanış) tazeleme aralığı. ~8.640 istek/ay. */
const STATS_INTERVAL_MS = 5 * 60_000;
/** Akıştan bu kadar süre mesaj gelmezse ve bağlantı da yoksa REST yedeğine geçilir. */
const STREAM_DOWN_AFTER_MS = 30_000;
/** Yedek REST yoklaması (yalnızca akış kopukken). */
const FALLBACK_POLL_MS = 20_000;
/** İstemcilere en sık yama aralığı; Hasfiyat zaten ~1,5 sn'de bir yayınlıyor. */
const BROADCAST_MIN_MS = 1_000;
/** Anahtar/paket hatasında (1008) yeniden deneme beklemesi. */
const AUTH_RETRY_MS = 5 * 60_000;
const MAX_CLIENTS = Number(process.env.MAX_CLIENTS) || 5_000;
const MAX_CLIENTS_PER_IP = Number(process.env.MAX_CLIENTS_PER_IP) || 20;
const CLIENT_PING_MS = 25_000;

if (!KEY) {
  console.error('[relay] HASFIYAT_API_KEY tanımlı değil');
  process.exit(1);
}

const book = new PriceBook();
const log = (...args) => console.log(new Date().toISOString(), '[relay]', ...args);

// ---------------------------------------------------------------------------
// Hasfiyat akışı (tek bağlantı)
// ---------------------------------------------------------------------------

let upstream = null;
let upstreamOpen = false;
let backoff = 1_000;
let stopping = false;

function connectUpstream() {
  if (stopping) return;
  const url = `${STREAM_URL}?source=${encodeURIComponent(SOURCE)}&token=${encodeURIComponent(KEY)}`;
  let authError = false;
  const ws = new WebSocket(url);
  upstream = ws;

  ws.on('open', () => {
    upstreamOpen = true;
    backoff = 1_000;
    log('upstream open');
  });

  ws.on('message', (data) => {
    let parsed;
    try {
      parsed = JSON.parse(String(data));
    } catch {
      return;
    }
    if (Array.isArray(parsed)) {
      const wasStale = isStale();
      const changed = book.applyStream(parsed);
      queue(changed, { forceStatus: wasStale });
    } else if (parsed?.error) {
      authError = true;
      log('upstream error:', parsed.error);
    }
  });

  ws.on('close', (code) => {
    upstreamOpen = false;
    if (upstream === ws) upstream = null;
    if (stopping) return;
    // 1008: anahtar geçersiz, paket yok ya da kaynak tanınmıyor. Düzeltilene kadar sık denenmez.
    const wait = authError || code === 1008 ? AUTH_RETRY_MS : backoff;
    log(`upstream closed (${code}); retry in ${Math.round(wait / 1000)}s`);
    backoff = Math.min(backoff * 2, 30_000);
    setTimeout(connectUpstream, wait + Math.random() * 500);
  });

  ws.on('error', (err) => {
    // `close` ardından gelir; yeniden bağlanma orada.
    log('upstream socket error:', err.message);
  });
}

/** Akış kopuk: bağlantı yok ve son mesaj eski. Bağlıyken mesaj gelmemesi normaldir (fiyat değişmiyor, piyasa kapalı). */
function streamDown(now = Date.now()) {
  if (upstreamOpen) return false;
  return !book.streamAt || now - book.streamAt > STREAM_DOWN_AFTER_MS;
}

/** Yedek REST'ten de taze fiyat alınamıyorsa fiyatlar eski sayılır (istemci "eski veri" gösterir). */
let restPricesAt = 0;
const STALE_AFTER_MS = 2 * FALLBACK_POLL_MS + 10_000;
function isStale(now = Date.now()) {
  if (!streamDown(now)) return false;
  return now - restPricesAt > STALE_AFTER_MS;
}

// ---------------------------------------------------------------------------
// REST: günlük istatistik + akış kopukken yedek
// ---------------------------------------------------------------------------

let restInflight = null;

async function fetchRest({ includePrices }) {
  if (restInflight) return restInflight;
  restInflight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch(`${REST_URL}?source=${encodeURIComponent(SOURCE)}&stats=1&turetilmis=1`, {
        headers: { Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        log('rest', res.status);
        return;
      }
      const body = await res.json();
      const changed = book.applyRest(body, { includePrices });
      if (includePrices) restPricesAt = Date.now();
      queue(changed, { withDay: true });
    } catch (err) {
      log('rest failed:', err.message);
    } finally {
      clearTimeout(timer);
      restInflight = null;
    }
  })();
  return restInflight;
}

function scheduleRest() {
  let lastStats = 0;
  setInterval(() => {
    const now = Date.now();
    const down = streamDown(now);
    if (down || now - lastStats >= STATS_INTERVAL_MS) {
      lastStats = now;
      void fetchRest({ includePrices: down });
    }
  }, FALLBACK_POLL_MS);
}

// ---------------------------------------------------------------------------
// İstemciler
// ---------------------------------------------------------------------------

/** @type {Map<WebSocket, { filter: Set<string> | null, ip: string, alive: boolean, needsSnapshot: boolean }>} */
const clients = new Map();
const perIp = new Map();

const pending = new Set();
const pendingDay = new Set();
let statusDirty = false;
let lastBroadcast = 0;
let flushTimer = null;

function queue(changed, { withDay = false, forceStatus = false } = {}) {
  for (const key of changed) {
    pending.add(key);
    if (withDay) pendingDay.add(key);
  }
  if (forceStatus) statusDirty = true;
  if (!pending.size && !statusDirty) return;
  if (flushTimer) return;
  const wait = Math.max(0, lastBroadcast + BROADCAST_MIN_MS - Date.now());
  flushTimer = setTimeout(flush, wait);
}

function flush() {
  flushTimer = null;
  lastBroadcast = Date.now();
  const stale = isStale();
  const keys = [...pending];
  const dayKeys = new Set(pendingDay);
  pending.clear();
  pendingDay.clear();
  const forceStatus = statusDirty;
  statusDirty = false;

  for (const [ws, client] of clients) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    // Veri gelmeden bağlanan istemci ilk dolu görüntüyü tam alır.
    if (client.needsSnapshot) {
      if (!book.items.size) continue;
      client.needsSnapshot = false;
      send(ws, { type: 'snapshot', ...book.snapshot({ stale, filter: client.filter }) });
      continue;
    }
    // Gün istatistiği değişenler tam, diğerleri yalın gider; filtre istemcinin istediği kalemlerdir.
    const plain = keys.filter((k) => !dayKeys.has(k));
    const full = keys.filter((k) => dayKeys.has(k));
    const a = book.patch(plain, { stale, filter: client.filter, withDay: false });
    const b = book.patch(full, { stale, filter: client.filter, withDay: true });
    const items = [...(a?.items ?? []), ...(b?.items ?? [])];
    if (!items.length && !forceStatus) continue;
    send(ws, { type: 'patch', lastUpdate: book.lastUpdate, stale, items });
  }
}

function send(ws, message) {
  // Yavaş istemcinin kuyruğu şişerse bağlantı kesilir; yeniden bağlanınca tam görüntü alır.
  if (ws.bufferedAmount > 512 * 1024) {
    ws.terminate();
    return;
  }
  ws.send(JSON.stringify(message));
}

/** Akış kopukken bütün istemcilere `stale` bildirilir (fiyat gelmese de). */
let lastStaleBroadcast = false;
setInterval(() => {
  const stale = isStale();
  if (stale !== lastStaleBroadcast) {
    lastStaleBroadcast = stale;
    queue([], { forceStatus: true });
  }
}, 5_000);

function parseFilter(url) {
  const raw = url.searchParams.get('titles');
  if (!raw) return null;
  const titles = raw
    .split(',')
    .map((t) => normalizeTitle(t))
    .filter(Boolean)
    .slice(0, 200);
  return titles.length ? new Set(titles) : null;
}

function clientIp(req) {
  // Fly/Cloud Run/Railway önünde vekil var; ilk adres istemcinindir.
  const forwarded = req.headers['fly-client-ip'] || req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (first?.split(',')[0] || req.socket.remoteAddress || 'unknown').trim();
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://relay');
  if (req.method === 'GET' && url.pathname === '/health') {
    const now = Date.now();
    const body = {
      ok: true,
      upstream: upstreamOpen ? 'open' : 'closed',
      stale: isStale(now),
      streamDown: streamDown(now),
      lastStreamMessageAgoMs: book.streamAt ? now - book.streamAt : null,
      items: book.items.size,
      clients: clients.size,
    };
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/snapshot') {
    if (!book.items.size) {
      res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ error: 'warming_up' }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=1' });
    res.end(JSON.stringify(book.snapshot({ stale: isStale(), filter: parseFilter(url) })));
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end('{"error":"not_found"}');
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://relay');
  if (url.pathname !== '/stream') {
    socket.destroy();
    return;
  }
  const ip = clientIp(req);
  if (clients.size >= MAX_CLIENTS || (perIp.get(ip) ?? 0) >= MAX_CLIENTS_PER_IP) {
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const client = { filter: parseFilter(url), ip, alive: true, needsSnapshot: !book.items.size };
    clients.set(ws, client);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    ws.on('pong', () => {
      client.alive = true;
    });
    // İstemci bir şey göndermez; gelen mesajlar yok sayılır.
    ws.on('message', () => {});
    ws.on('close', () => {
      clients.delete(ws);
      const left = (perIp.get(ip) ?? 1) - 1;
      if (left > 0) perIp.set(ip, left);
      else perIp.delete(ip);
    });
    ws.on('error', () => {});
    if (book.items.size) send(ws, { type: 'snapshot', ...book.snapshot({ stale: isStale(), filter: client.filter }) });
  });
});

// Ölü bağlantıları temizle (mobil ağda sessizce kopanlar).
setInterval(() => {
  for (const [ws, client] of clients) {
    if (!client.alive) {
      ws.terminate();
      continue;
    }
    client.alive = false;
    ws.ping();
  }
}, CLIENT_PING_MS);

function shutdown() {
  stopping = true;
  log('shutting down');
  upstream?.close();
  for (const ws of clients.keys()) ws.close(1012, 'restart');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  log(`listening on :${PORT} (source=${SOURCE})`);
  connectUpstream();
  // İlk görüntü için gün istatistiği hemen çekilir; akış gelmeden önce fiyat da buradan dolar.
  void fetchRest({ includePrices: true });
  scheduleRest();
});
