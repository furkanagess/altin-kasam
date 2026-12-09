import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type DocumentReference, type Firestore, type Query } from 'firebase-admin/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import nodemailer from 'nodemailer';

initializeApp();
const db = getFirestore();

/** Uygulama sunucusundaki `/api/alarm-values` adresi (ör. https://altin-kasam.expo.app/api/alarm-values). */
const ALARM_VALUES_URL = defineString('ALARM_VALUES_URL');
/** `/api/alarm-values` ucunun beklediği gizli anahtar (uygulama sunucusundaki `ALARM_SERVER_SECRET`). */
const ALARM_SERVER_SECRET = defineSecret('ALARM_SERVER_SECRET');

const MAX_ALARMS_PER_INSTALL = 30;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Uygulama açılışta ve her alarm değişikliğinde eşitler; normal kullanım saatte birkaç istektir. */
const SYNC_LIMIT_PER_INSTALL = 30;
const SYNC_LIMIT_PER_IP = 120;
/**
 * Saatte sunucuya ilk kez alarm yazabilecek yeni kurulum sayısı (tüm uygulama için). `installId`'yi
 * istemci seçtiği için kurulum başına sınır tek başına yetmez; bu tavan, rastgele kimliklerle yapılan
 * toplu kaydın yazma ve depolama maliyetini sınırlar. Aşılırsa alarm yalnızca cihazda çalışır ve
 * cihaz bir sonraki eşitlemede yeniden dener.
 */
const NEW_INSTALLS_PER_HOUR = 200;
/** 30 alarm ≈ 10 KB; fazlası kötüye kullanımdır. */
const MAX_SYNC_BODY_BYTES = 64 * 1024;
/** Bu kadar gün eşitlenmeyen (uygulaması açılmayan) bekleyen alarm silinir; cihaz açılışta yeniden yazar. */
const STALE_PENDING_DAYS = 45;
/** Değişmeyen alarmın `syncedAt` alanı en fazla günde bir yenilenir (gereksiz yazma olmasın). */
const SYNCED_AT_REFRESH_MS = DAY_MS;
/** Bir kontrolde tek sorgudan alınan en fazla tetiklenen alarm; fazlası bir sonraki dakikaya kalır. */
const MAX_HITS_PER_QUERY = 400;
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Cihazın desteklediği bildirim sesi; göndermeyen eski sürümlerde yoktur. */
type SoundId = 'yukselis';
const parseSound = (v: unknown): SoundId | undefined => (v === 'yukselis' ? v : undefined);

/**
 * Ses (iOS) ve kanal (Android; sesi kanal belirler). Kimlikler uygulamadaki `notificationsDatasource` ile
 * aynı olmalı. Eski sürümde yeni ses dosyası ve kanal yoktur (Android olmayan kanala gelen bildirimi
 * göstermez), bu yüzden onlara eski değerler gönderilir.
 */
function pushStyle(kind: 'alarm' | 'brief', sound: SoundId | undefined): { sound: string; channelId: string } {
  if (sound) return { sound: `${sound}.wav`, channelId: kind === 'alarm' ? 'price-alarms-yukselis' : 'reminders-yukselis' };
  return kind === 'alarm'
    ? { sound: 'coin_chlinc.wav', channelId: 'price-alarms-chlinc' }
    : { sound: 'default', channelId: 'price-alarms' };
}

type Direction = 'above' | 'below';
type Unit = 'try' | 'usd' | 'ratio';

type AlarmDoc = {
  installId: string;
  alarmId: string;
  pushToken: string;
  sound?: SoundId;
  assetId: string;
  direction: Direction;
  target: number;
  /** Bildirim metni için istemcinin gönderdiği görünen değerler. */
  label: string;
  noun: string;
  unit: Unit;
  /** Kullanıcının notu (isteğe bağlı); bildirim metnine eklenir. */
  note?: string;
  triggeredAt: string | null;
  createdAt: string;
  /** Cihazın bu alarmı en son eşitlediği an; eskiyen bekleyen alarmlar bununla temizlenir. */
  syncedAt?: string;
};

type IncomingAlarm = Pick<AlarmDoc, 'assetId' | 'direction' | 'target' | 'label' | 'noun' | 'unit' | 'note'> & {
  id: string;
  createdAt?: string;
};

// --- Hız sınırı -----------------------------------------------------------------------------

/** Hız sınırı sayaçları; `cleanupAlarms` süresi geçenleri siler. */
const RATE_COLLECTION = 'rateLimits';

/** IP'yi belge kimliğinde kullanılabilir hale getirir (IPv6 `:` dahil). */
const ipKey = (ip: string | undefined) => (ip ?? 'unknown').replace(/[^\w.:-]/g, '_');

/**
 * Sabit pencereli sayaç: anahtar başına saatte `limit` istek. Sınır aşıldıysa ya da sayaç
 * okunamadıysa (ör. yoğun yükte transaction çakışması) `false` – kapalı tarafta kalır.
 */
async function takeQuota(key: string, limit: number): Promise<boolean> {
  const ref = db.collection(RATE_COLLECTION).doc(key);
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = Date.now();
      const data = snap.data() as { windowStart: number; count: number } | undefined;
      if (!data || now - data.windowStart >= HOUR_MS) {
        tx.set(ref, { windowStart: now, count: 1 });
        return true;
      }
      if (data.count >= limit) return false;
      tx.update(ref, { count: data.count + 1 });
      return true;
    });
  } catch (error) {
    logger.warn('takeQuota: sayaç okunamadı', { key, error: String(error) });
    return false;
  }
}

const docId = (installId: string, alarmId: string) => `${installId}_${alarmId}`;
const isText = (v: unknown, max = 80): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

function parseAlarm(raw: unknown): IncomingAlarm | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  if (!isText(a.id, 64) || !/^[\w-]+$/.test(a.id) || !isText(a.assetId, 64)) return null;
  if (a.direction !== 'above' && a.direction !== 'below') return null;
  if (typeof a.target !== 'number' || !Number.isFinite(a.target) || a.target <= 0) return null;
  if (!isText(a.label) || !isText(a.noun, 20)) return null;
  const unit: Unit = a.unit === 'ratio' ? 'ratio' : a.unit === 'usd' ? 'usd' : 'try';
  return {
    id: a.id,
    assetId: a.assetId,
    direction: a.direction,
    target: a.target,
    label: a.label,
    noun: a.noun,
    unit,
    note: typeof a.note === 'string' && a.note.trim() ? a.note.trim().slice(0, 80) : undefined,
    createdAt: typeof a.createdAt === 'string' ? a.createdAt : undefined,
  };
}

/** Alarmın sunucudaki kaydı cihazdan gelenle aynı mı (aynıysa yeniden yazılmaz). */
function sameAlarm(current: AlarmDoc, next: IncomingAlarm, pushToken: string, sound: SoundId | undefined): boolean {
  return (
    current.pushToken === pushToken &&
    current.sound === sound &&
    current.assetId === next.assetId &&
    current.direction === next.direction &&
    current.target === next.target &&
    current.label === next.label &&
    current.noun === next.noun &&
    current.unit === next.unit &&
    (current.note ?? undefined) === next.note
  );
}

/**
 * Cihaz alarm listesini sunucuyla eşitler. Gövde: `{ installId, pushToken, sound?, alarms: [...] }` (yalnızca
 * bekleyen alarmlar). Listede olmayan alarmlar silinir. Yanıt, uygulama kapalıyken sunucunun tetiklediği
 * alarmları döner; cihaz bunları yeniden bildirmeden tetiklenmiş sayar.
 *
 * Kötüye kullanıma karşı: gövde boyutu, kurulum ve IP başına saatlik sınır, saatlik yeni kurulum tavanı;
 * yalnızca değişen alarmlar yazılır. Sınır aşılırsa 429 döner, alarm cihazda çalışmaya devam eder.
 */
export const syncAlarms = onRequest({ cors: false, maxInstances: 5 }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method' });
    return;
  }
  if ((req.rawBody?.length ?? 0) > MAX_SYNC_BODY_BYTES) {
    res.status(413).json({ error: 'too_large' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const installId = body.installId;
  const pushToken = body.pushToken;
  const sound = parseSound(body.sound);
  if (!isText(installId, 64) || !/^[\w-]{16,}$/.test(installId) || !Array.isArray(body.alarms)) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  if (!isText(pushToken, 200) || !/^Expo(nent)?PushToken\[.+\]$/.test(pushToken)) {
    res.status(400).json({ error: 'token' });
    return;
  }
  const incoming = body.alarms.map(parseAlarm).filter((a): a is IncomingAlarm => a !== null);
  if (incoming.length > MAX_ALARMS_PER_INSTALL) {
    res.status(400).json({ error: 'too_many' });
    return;
  }

  const [installOk, ipOk] = await Promise.all([
    takeQuota(`sync_i_${installId}`, SYNC_LIMIT_PER_INSTALL),
    takeQuota(`sync_ip_${ipKey(req.ip)}`, SYNC_LIMIT_PER_IP),
  ]);
  if (!installOk || !ipOk) {
    res.status(429).json({ error: 'rate' });
    return;
  }

  const existing = await db.collection('alarms').where('installId', '==', installId).get();
  if (existing.empty && incoming.length && !(await takeQuota('sync_new_installs', NEW_INSTALLS_PER_HOUR))) {
    logger.warn('syncAlarms: saatlik yeni kurulum tavanı doldu');
    res.status(429).json({ error: 'rate' });
    return;
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const byId = new Map(existing.docs.map((d) => [d.id, d.data() as AlarmDoc]));
  const keep = new Set(incoming.map((a) => docId(installId, a.id)));
  const triggered: { id: string; at: string }[] = [];
  const changed: AlarmDoc[] = [];
  const batch = db.batch();
  let writes = 0;

  for (const doc of existing.docs) {
    const data = doc.data() as AlarmDoc;
    if (!keep.has(doc.id)) {
      batch.delete(doc.ref);
      writes += 1;
    } else if (data.triggeredAt) triggered.push({ id: data.alarmId, at: data.triggeredAt });
  }
  for (const a of incoming) {
    const ref = db.collection('alarms').doc(docId(installId, a.id));
    const current = byId.get(ref.id);
    if (current?.triggeredAt) continue; // sunucuda tetiklenmiş; yanıtla bildirilir
    if (current && sameAlarm(current, a, pushToken, sound)) {
      const synced = current.syncedAt ? Date.parse(current.syncedAt) : 0;
      if (now - synced > SYNCED_AT_REFRESH_MS) {
        batch.update(ref, { syncedAt: nowIso });
        writes += 1;
      }
      continue;
    }
    const next: AlarmDoc = {
      installId,
      alarmId: a.id,
      pushToken,
      ...(sound ? { sound } : {}),
      assetId: a.assetId,
      direction: a.direction,
      target: a.target,
      label: a.label,
      noun: a.noun,
      unit: a.unit,
      ...(a.note ? { note: a.note } : {}),
      triggeredAt: null,
      createdAt: a.createdAt ?? current?.createdAt ?? nowIso,
      syncedAt: nowIso,
    };
    batch.set(ref, next);
    writes += 1;
    changed.push(next);
  }
  if (writes) await batch.commit();
  if (changed.length) {
    await lowerNearestGap(changed).catch((error: unknown) =>
      logger.warn('syncAlarms: nearestGap güncellenemedi', { error: String(error) }),
    );
  }
  res.json({ triggered });
});

/**
 * Yeni ya da değişen alarm, son fiyata bilinen en yakın hedeften daha yakınsa kontrol sıklığını hemen
 * artırır; aksi halde zamanlanmış kontrol bir sonraki fiyat çekimine kadar (en fazla 15 dk) bunu bilmez.
 */
async function lowerNearestGap(alarms: AlarmDoc[]): Promise<void> {
  const ref = db.collection('meta').doc('poll');
  const state = ((await ref.get()).data() ?? {}) as PollState;
  const gap = Math.min(...alarms.map((a) => gapPercent(a, state.values)));
  if (state.nearestGap == null || gap < state.nearestGap) await ref.set({ nearestGap: gap }, { merge: true });
}

// --- Zamanlanmış kontrol --------------------------------------------------------------------

type PollState = {
  lastFetchAt?: number;
  values?: Record<string, number>;
  /** Son çekimde bekleyen alarmların fiyata en yakın olanının uzaklığı (%); bekleyen yoksa `null`. */
  nearestGap?: number | null;
};

/** Hedefe uzaklık yüzdesi → bir sonraki fiyat çekimine kadar beklenecek süre (ms). */
function intervalFor(gapPercent: number | null): number {
  if (gapPercent == null) return 15 * 60_000; // bekleyen alarm yok
  if (gapPercent <= 0.5) return 60_000;
  if (gapPercent <= 1.5) return 2 * 60_000;
  if (gapPercent <= 4) return 5 * 60_000;
  return 15 * 60_000;
}

/** Cumartesi ve pazar 22:00'a kadar (İstanbul) piyasa kapalıdır; fiyat çekilmez. */
function marketClosed(now: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value;
  const hour = Number(parts.find((p) => p.type === 'hour')?.value);
  return weekday === 'Sat' || (weekday === 'Sun' && hour < 22);
}

function gapPercent(alarm: AlarmDoc, values: Record<string, number> | undefined): number {
  const price = values?.[alarm.assetId];
  if (!price) return 0; // bilinmiyorsa sık kontrol et
  return (Math.abs(alarm.target - price) / price) * 100;
}

const NOUN_TITLE: Record<string, string> = { alış: 'Fiyat', değer: 'Değer', rasyo: 'Rasyo' };

function formatValue(value: number): string {
  return value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function fetchValues(): Promise<Record<string, number> | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  const res = await fetch(ALARM_VALUES_URL.value(), {
    headers: { 'x-alarm-secret': ALARM_SERVER_SECRET.value() },
    signal: controller.signal,
  }).finally(() => clearTimeout(timeout));
  if (!res.ok) return null;
  const json = (await res.json()) as { values?: Record<string, number>; stale?: boolean };
  // Eski veriyle alarm tetiklenmez.
  return json.stale ? null : (json.values ?? null);
}

type Hit = { ref: DocumentReference; alarm: AlarmDoc; price: number };

type PushTicket = { status: string; id?: string; message?: string; details?: { error?: string } };

const PUSH_ATTEMPTS = 3;

/**
 * Tek paketi Expo'ya gönderir; ağ hatası, 429 ve 5xx'te kısa arayla yeniden dener.
 * `retry`: hata geçicidir, alarmlar sonraki dakikada yeniden denenebilir.
 */
async function postPush(messages: object[]): Promise<{ tickets: PushTicket[] } | { retry: boolean }> {
  for (let attempt = 1; ; attempt += 1) {
    let reason: string;
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) return { tickets: ((await res.json()) as { data?: PushTicket[] }).data ?? [] };
      reason = `HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`;
      if (res.status !== 429 && res.status < 500) {
        logger.error('alarm push: Expo isteği reddetti', { reason });
        return { retry: false };
      }
    } catch (error) {
      reason = String(error);
    }
    if (attempt >= PUSH_ATTEMPTS) {
      logger.error('alarm push: gönderilemedi', { reason, attempt });
      return { retry: true };
    }
    logger.warn('alarm push: yeniden denenecek', { reason, attempt });
    await new Promise((r) => setTimeout(r, attempt * 1_500));
  }
}

/** Tetiklenen alarmları bildirir; geçici hata yüzünden gönderilemeyenleri döner. */
async function sendPush(store: Firestore, hits: Hit[]): Promise<Hit[]> {
  const messages = hits.map(({ alarm, price }) => ({
    to: alarm.pushToken,
    // Android'de varsayılan öncelik "normal"dir ve uyuyan cihazda bildirim gecikir.
    priority: 'high',
    ...pushStyle('alarm', alarm.sound),
    title: `${alarm.label} Alarmı Tetiklendi`,
    body: `Güncel ${NOUN_TITLE[alarm.noun] ?? 'Fiyat'} ${formatValue(price)}${alarm.note ? ` · ${alarm.note}` : ''}`,
    // Uygulama `moment` ile alarmın çaldığını anlar ve uygunsa Pro tanıtımını gösterir.
    data: { path: '/?moment=alarm_triggered' },
  }));
  const unsent: Hit[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const result = await postPush(chunk);
    if (!('tickets' in result)) {
      if (!result.retry) continue;
      // Expo'ya ulaşılamıyor: kalan paketler de beklesin, fonksiyon süresi dolmasın.
      unsent.push(...hits.slice(i));
      break;
    }
    const dead = new Set<string>();
    const ids: string[] = [];
    result.tickets.forEach((ticket, idx) => {
      if (ticket.status === 'ok') {
        if (ticket.id) ids.push(ticket.id);
        return;
      }
      const error = ticket.details?.error;
      logger.error('alarm push: Expo hatası', { error, reason: ticket.message });
      if (error === 'DeviceNotRegistered') dead.add(chunk[idx].to);
      else if (error === 'MessageRateExceeded') unsent.push(hits[i + idx]);
    });
    // Kimliklerle 24 saat içinde teslim sonucu sorgulanabilir (docs/FIREBASE_ALARM_KURULUM.md).
    if (ids.length) logger.info('alarm push: Expo kabul etti', { accepted: ids.length, total: chunk.length, ids });
    // Geçersiz token'a bağlı alarmlar silinir; cihaz uygulamayı açınca yeniden eşitler.
    if (dead.size) {
      const snap = await store.collection('alarms').where('pushToken', 'in', [...dead].slice(0, 30)).get();
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
    }
  }
  return unsent;
}

/**
 * Tek varlık için tetiklenen alarmlar ve kalan en yakın hedefin uzaklığı (%). Okuma sayısı bekleyen
 * alarm sayısından bağımsızdır: dört sorgu + tetiklenen alarm kadar belge.
 * Bileşik dizinler: firebase/firestore.indexes.json.
 */
async function scanAsset(assetId: string, price: number): Promise<{ hits: Hit[]; nearest: number | null }> {
  const base = db.collection('alarms').where('triggeredAt', '==', null).where('assetId', '==', assetId);
  const above = base.where('direction', '==', 'above');
  const below = base.where('direction', '==', 'below');
  const [upHits, downHits, nextUp, nextDown] = await Promise.all([
    above.where('target', '<=', price).limit(MAX_HITS_PER_QUERY).get(),
    below.where('target', '>=', price).limit(MAX_HITS_PER_QUERY).get(),
    above.where('target', '>', price).orderBy('target', 'asc').limit(1).get(),
    below.where('target', '<', price).orderBy('target', 'desc').limit(1).get(),
  ]);
  const hits = [...upHits.docs, ...downHits.docs].map((d) => ({ ref: d.ref, alarm: d.data() as AlarmDoc, price }));
  // Sınıra takıldıysa kalanlar bir sonraki dakikada işlensin.
  if (upHits.size >= MAX_HITS_PER_QUERY || downHits.size >= MAX_HITS_PER_QUERY) return { hits, nearest: 0 };
  const gaps = [...nextUp.docs, ...nextDown.docs].map((d) => gapPercent(d.data() as AlarmDoc, { [assetId]: price }));
  return { hits, nearest: gaps.length ? Math.min(...gaps) : null };
}

/**
 * Her dakika çalışır ama Hasfiyat'a nadiren gider: piyasa kapalıysa ya da en yakın hedef uzaksa fiyat
 * çekilmez (bkz. `intervalFor`). Atlanan dakikalarda yalnızca `meta/poll` okunur; fiyat çekildiğinde
 * varlık başına sorgu yapılır. Böylece okuma maliyeti bekleyen alarm sayısıyla büyümez.
 */
export const checkAlarms = onSchedule(
  { schedule: 'every 1 minutes', timeZone: 'Europe/Istanbul', secrets: [ALARM_SERVER_SECRET], maxInstances: 1 },
  async () => {
    const now = new Date();
    if (marketClosed(now)) {
      logger.info('atlandı: piyasa kapalı');
      return;
    }

    const stateRef = db.collection('meta').doc('poll');
    const state = ((await stateRef.get()).data() ?? {}) as PollState;
    // `nearestGap` hiç yazılmadıysa (ilk çalışma) sık kontrol edilir; bekleyen alarm yoksa (null) seyrek.
    const gap = state.nearestGap === undefined ? 0 : state.nearestGap;
    if (state.lastFetchAt && now.getTime() - state.lastFetchAt < intervalFor(gap) - 5_000) {
      logger.info('atlandı: hedef uzak', { nearestPercent: gap == null ? null : Math.round(gap * 100) / 100 });
      return;
    }

    const values = await fetchValues();
    if (!values) {
      await stateRef.set({ lastFetchAt: now.getTime() }, { merge: true });
      logger.info('fiyat alınamadı');
      return;
    }

    const scans = await Promise.all(
      Object.entries(values)
        .filter(([, price]) => typeof price === 'number' && price > 0)
        .map(([assetId, price]) => scanAsset(assetId, price)),
    );
    const hits = scans.flatMap((s) => s.hits);
    const gaps = scans.flatMap((s) => (s.nearest == null ? [] : [s.nearest]));
    const nearestGap = gaps.length ? Math.min(...gaps) : null;
    await stateRef.set({ lastFetchAt: now.getTime(), values, nearestGap }, { merge: true });
    logger.info('fiyat çekildi', { hits: hits.length, nearestPercent: nearestGap });
    if (!hits.length) return;

    // Önce kalıcı olarak işaretlenir: fonksiyon gönderim sırasında kesilse de alarm tekrar tetiklenmez.
    for (let i = 0; i < hits.length; i += 450) {
      const batch = db.batch();
      for (const { ref } of hits.slice(i, i + 450)) {
        batch.update(ref, { triggeredAt: now.toISOString(), triggeredAtServer: FieldValue.serverTimestamp() });
      }
      await batch.commit();
    }
    const unsent = await sendPush(db, hits);
    if (!unsent.length) return;
    // Gönderilemeyenler yeniden beklemeye alınır ve sonraki dakikada denenir. Bu arada cihazın sildiği
    // belge güncellenemez; o alarm zaten kullanıcıya bildirilmiş ya da kaldırılmıştır.
    await Promise.allSettled(
      unsent.map(({ ref }) => ref.update({ triggeredAt: null, triggeredAtServer: FieldValue.delete() })),
    );
    await stateRef.set({ nearestGap: 0 }, { merge: true });
  },
);

// --- Günlük altın açılış / kapanış bildirimi -----------------------------------------------

/**
 * Günlük bildirime abone cihazlar: `pushSubscribers/{installId}`. Uygulama açılışta (en fazla günde
 * bir) ve Ayarlar'daki anahtar değişince yazar; uzun süre açılmayan cihazlar `cleanupAlarms` ile silinir.
 */
const SUBSCRIBERS = 'pushSubscribers';
/**
 * Yeni haftalık analiz bildirimi (Pro): `weeklyAnalysisSubscribers/{installId}`. Uygulama yalnızca Pro
 * aboneyken ve Ayarlar'daki anahtar açıkken kaydeder; Pro bitince ya da anahtar kapanınca siler.
 */
const WEEKLY_SUBSCRIBERS = 'weeklyAnalysisSubscribers';
const PUSH_TOPICS: Record<string, string> = { daily: SUBSCRIBERS, weekly: WEEKLY_SUBSCRIBERS };
const SUBSCRIBE_LIMIT_PER_INSTALL = 10;
const SUBSCRIBE_LIMIT_PER_IP = 60;
const NEW_SUBSCRIBERS_PER_HOUR = 2000;
const STALE_SUBSCRIBER_DAYS = 60;
/** Bildirimde kullanılan fiyat: gram altın (has, alış). */
const BRIEF_ASSET = 'gram-24';

type SubscriberDoc = { pushToken: string; sound?: SoundId; enabled: boolean; updatedAt: string };

/**
 * Gövde: `{ installId, pushToken, enabled, topic?, sound? }`. `enabled: false` aboneliği siler. `topic`:
 * `daily` (günlük altın bildirimi, varsayılan) ya da `weekly` (yeni haftalık analiz, Pro).
 */
export const pushSubscribe = onRequest({ cors: false, maxInstances: 5 }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method' });
    return;
  }
  if ((req.rawBody?.length ?? 0) > 2048) {
    res.status(413).json({ error: 'too_large' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const { installId, pushToken, enabled } = body;
  const collection = PUSH_TOPICS[body.topic === undefined ? 'daily' : String(body.topic)];
  if (!collection || !isText(installId, 64) || !/^[\w-]{16,}$/.test(installId) || typeof enabled !== 'boolean') {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  if (enabled && (!isText(pushToken, 200) || !/^Expo(nent)?PushToken\[.+\]$/.test(pushToken))) {
    res.status(400).json({ error: 'token' });
    return;
  }
  const [installOk, ipOk] = await Promise.all([
    takeQuota(`sub_i_${installId}`, SUBSCRIBE_LIMIT_PER_INSTALL),
    takeQuota(`sub_ip_${ipKey(req.ip)}`, SUBSCRIBE_LIMIT_PER_IP),
  ]);
  if (!installOk || !ipOk) {
    res.status(429).json({ error: 'rate' });
    return;
  }
  const ref = db.collection(collection).doc(installId);
  if (!enabled) {
    await ref.delete();
    res.json({ ok: true });
    return;
  }
  const exists = (await ref.get()).exists;
  if (!exists && !(await takeQuota('sub_new_installs', NEW_SUBSCRIBERS_PER_HOUR))) {
    logger.warn('pushSubscribe: saatlik yeni abone tavanı doldu');
    res.status(429).json({ error: 'rate' });
    return;
  }
  const sound = parseSound(body.sound);
  const doc: SubscriberDoc = {
    pushToken: pushToken as string,
    ...(sound ? { sound } : {}),
    enabled: true,
    updatedAt: new Date().toISOString(),
  };
  await ref.set(doc);
  res.json({ ok: true });
});

/** Pazartesi–cuma (İstanbul). Hafta sonu piyasa kapalı olduğundan açılış/kapanış bildirimi gönderilmez. */
function isWeekdayIstanbul(now: Date): boolean {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Istanbul', weekday: 'short' }).format(now);
  return weekday !== 'Sat' && weekday !== 'Sun';
}

function istanbulDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(now); // YYYY-MM-DD
}

/** Tüm abonelere aynı bildirimi 100'lük paketlerle gönderir; kayıtsız cihazların aboneliğini siler. */
async function broadcast(title: string, body: string, path: string, collection = SUBSCRIBERS): Promise<number> {
  let sent = 0;
  let last: string | undefined;
  for (;;) {
    let query = db.collection(collection).where('enabled', '==', true).orderBy('__name__').limit(500);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    if (snap.empty) break;
    last = snap.docs[snap.docs.length - 1].id;
    const byToken = new Map<string, { ref: DocumentReference; sound?: SoundId }>();
    for (const d of snap.docs) {
      const { pushToken, sound } = d.data() as SubscriberDoc;
      byToken.set(pushToken, { ref: d.ref, sound });
    }
    const tokens = [...byToken.keys()];
    for (let i = 0; i < tokens.length; i += 100) {
      const chunk = tokens.slice(i, i + 100);
      const messages = chunk.map((to) => ({ to, title, body, ...pushStyle('brief', byToken.get(to)?.sound), data: { path } }));
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(messages),
        });
        if (!res.ok) {
          logger.warn('broadcast: Expo push hatası', { status: res.status });
          continue;
        }
        const { data } = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
        const dead = (data ?? [])
          .map((ticket, idx) => (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? chunk[idx] : null))
          .filter((t): t is string => t !== null);
        await Promise.all(dead.map((t) => byToken.get(t)?.ref.delete()));
        sent += chunk.length - dead.length;
      } catch (error) {
        logger.warn('broadcast: gönderilemedi', { error: String(error) });
      }
    }
    if (snap.size < 500) break;
  }
  return sent;
}

async function goldPrice(): Promise<number | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const values = await fetchValues().catch(() => null);
    const price = values?.[BRIEF_ASSET];
    if (typeof price === 'number' && price > 0) return price;
    await new Promise((r) => setTimeout(r, 20_000));
  }
  return null;
}

function formatTry(value: number): string {
  return `${formatValue(value)} ₺`;
}

/** Hafta içi her sabah 09.00 (İstanbul): "Altın günü X ₺ ile açtı". Açılış fiyatı kapanış için saklanır. */
export const dailyGoldOpen = onSchedule(
  { schedule: '0 9 * * 1-5', timeZone: 'Europe/Istanbul', secrets: [ALARM_SERVER_SECRET], maxInstances: 1 },
  async () => {
    const now = new Date();
    if (!isWeekdayIstanbul(now)) return;
    const price = await goldPrice();
    if (!price) {
      logger.warn('dailyGoldOpen: fiyat alınamadı, bildirim gönderilmedi');
      return;
    }
    await db.collection('meta').doc('dailyBrief').set({ day: istanbulDay(now), open: price }, { merge: true });
    const sent = await broadcast('Altın güne başladı', `Gram altın günü ${formatTry(price)} ile açtı.`, '/?src=daily_open');
    logger.info('dailyGoldOpen', { price, sent });
  },
);

/** Hafta içi her akşam 23.00 (İstanbul): "Altın günü X ₺ ile kapadı" (+ açılışa göre değişim). */
export const dailyGoldClose = onSchedule(
  { schedule: '0 23 * * 1-5', timeZone: 'Europe/Istanbul', secrets: [ALARM_SERVER_SECRET], maxInstances: 1 },
  async () => {
    const now = new Date();
    if (!isWeekdayIstanbul(now)) return;
    const price = await goldPrice();
    if (!price) {
      logger.warn('dailyGoldClose: fiyat alınamadı, bildirim gönderilmedi');
      return;
    }
    const state = ((await db.collection('meta').doc('dailyBrief').get()).data() ?? {}) as { day?: string; open?: number };
    let change = '';
    if (state.day === istanbulDay(now) && state.open) {
      const pct = ((price - state.open) / state.open) * 100;
      const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
      change = ` Gün içi değişim: %${sign}${Math.abs(pct).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`;
    }
    const sent = await broadcast(
      'Altın günü kapattı',
      `Gram altın günü ${formatTry(price)} ile kapadı.${change}`,
      '/?src=daily_close',
    );
    logger.info('dailyGoldClose', { price, sent });
  },
);

/**
 * Yeni haftalık analiz yayımlanınca (Firestore `weeklyAnalyses`, `published == true`) Pro abonelere
 * bir kez bildirim: "Bu haftanın analizi yayında". Son bildirilen analiz `meta/weeklyAnalysisPush`
 * belgesinde tutulur; ilk çalışmada yalnızca kaydedilir, eski analiz için bildirim gönderilmez.
 */
export const weeklyAnalysisPush = onSchedule({ schedule: 'every 30 minutes', maxInstances: 1 }, async () => {
  const snap = await db.collection('weeklyAnalyses').where('published', '==', true).get();
  const latest = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { weekStart?: string; summary?: string }) }))
    .filter((a) => typeof a.weekStart === 'string')
    .sort((a, b) => String(b.weekStart).localeCompare(String(a.weekStart)))[0];
  if (!latest) return;
  const metaRef = db.collection('meta').doc('weeklyAnalysisPush');
  const last = ((await metaRef.get()).data() ?? {}) as { lastId?: string };
  if (last.lastId === latest.id) return;
  await metaRef.set({ lastId: latest.id, at: new Date().toISOString() });
  if (!last.lastId) {
    logger.info('weeklyAnalysisPush: ilk çalışma, yalnızca kaydedildi', { id: latest.id });
    return;
  }
  const summary = typeof latest.summary === 'string' ? latest.summary.trim() : '';
  const body = summary.length > 140 ? `${summary.slice(0, 137)}…` : summary || 'Altın ve gümüş için bu haftanın yol haritası hazır.';
  const sent = await broadcast('Haftalık analiz yayında', body, `/analysis/${latest.id}?src=weekly_push`, WEEKLY_SUBSCRIBERS);
  logger.info('weeklyAnalysisPush', { id: latest.id, sent });
});

async function deleteAll(query: Query): Promise<number> {
  let deleted = 0;
  for (;;) {
    const snap = await query.limit(400).get();
    if (snap.empty) return deleted;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.size;
    if (snap.size < 400) return deleted;
  }
}

/**
 * Günlük temizlik: 14 gündür cihaza bildirilmemiş tetiklenmiş alarmlar, `STALE_PENDING_DAYS` gündür
 * eşitlenmemiş bekleyen alarmlar (cihaz açılışta yeniden yazar) ve süresi geçmiş hız sınırı sayaçları.
 */
export const cleanupAlarms = onSchedule({ schedule: 'every 24 hours', maxInstances: 1 }, async () => {
  const now = Date.now();
  const alarms = db.collection('alarms');
  const triggered = await deleteAll(alarms.where('triggeredAt', '<', new Date(now - 14 * DAY_MS).toISOString()));
  const stale = await deleteAll(
    alarms.where('triggeredAt', '==', null).where('syncedAt', '<', new Date(now - STALE_PENDING_DAYS * DAY_MS).toISOString()),
  );
  const counters = await deleteAll(db.collection(RATE_COLLECTION).where('windowStart', '<', now - 2 * HOUR_MS));
  const subscribers = await deleteAll(
    db.collection(SUBSCRIBERS).where('updatedAt', '<', new Date(now - STALE_SUBSCRIBER_DAYS * DAY_MS).toISOString()),
  );
  const weeklySubscribers = await deleteAll(
    db.collection(WEEKLY_SUBSCRIBERS).where('updatedAt', '<', new Date(now - STALE_SUBSCRIBER_DAYS * DAY_MS).toISOString()),
  );
  logger.info('temizlik', { triggered, stale, counters, subscribers, weeklySubscribers });
});

/**
 * Haftalık analizler: Firestore `weeklyAnalyses/{id}` belgelerini (Firebase Console'dan elle girilir)
 * `published == true` olanlardan en yeni `WEEKLY_ANALYSIS_LIMIT` haftayı herkese açık JSON olarak döner.
 * Şema: docs/HAFTALIK_ANALIZ_FIREBASE.md.
 */
const WEEKLY_ANALYSIS_LIMIT = 5;
export const weeklyAnalyses = onRequest({ cors: true, maxInstances: 5 }, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'method' });
    return;
  }
  const snap = await db.collection('weeklyAnalyses').where('published', '==', true).get();
  const items = snap.docs
    .map((d) => {
      const { published: _published, ...data } = d.data();
      return { id: d.id, ...data };
    })
    .sort((a, b) => String((b as { weekStart?: string }).weekStart).localeCompare(String((a as { weekStart?: string }).weekStart)))
    .slice(0, WEEKLY_ANALYSIS_LIMIT);
  res.set('Cache-Control', 'public, max-age=300, s-maxage=300');
  res.json(items);
});

// --- Bağlı hesap (Google/Apple) ------------------------------------------------------------

/**
 * Hesaba yedeklenen yerel anahtarlar; uygulamadaki `ACCOUNT_SYNC_KEYS` ile aynı olmalı.
 * Listede olmayan anahtarlar yok sayılır.
 */
const ACCOUNT_KEYS = new Set([
  'altin_kasam_holdings_v1',
  'altin_kasam_goal_v2',
  'altin_kasam_onboarding_v1',
  'altin_kasam_alarms_v1',
  'altin_kasam_premium_v1',
  'altin_kasam_free_uses_v1',
  'altin_kasam_event_reminders_v1',
  'altin_kasam_followed_sources_v1',
  'altin_kasam_notified_news_v1',
  'altin_kasam_read_posts_v1',
  'altin_kasam_currency_v1',
  'altin_kasam_home_widget_v1',
]);
/** Firestore belge sınırı 1 MiB; alan adları ve zaman damgası için pay bırakılır. */
const MAX_ACCOUNT_BYTES = 900_000;

type AccountDoc = { data: Record<string, string>; updatedAt: string };

async function verifiedUid(header: string | undefined): Promise<string | null> {
  const match = /^Bearer (.+)$/.exec(header ?? '');
  if (!match) return null;
  try {
    return (await getAuth().verifyIdToken(match[1], true)).uid;
  } catch {
    return null;
  }
}

function parseAccountData(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  let size = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ACCOUNT_KEYS.has(key) || typeof value !== 'string') continue;
    try {
      JSON.parse(value);
    } catch {
      continue;
    }
    size += key.length + value.length;
    out[key] = value;
  }
  return size <= MAX_ACCOUNT_BYTES ? out : null;
}

/**
 * Bağlı hesabın verisi: `GET` yedeği döner, `PUT { data }` yedeği değiştirir, `DELETE` hesabı
 * (Firebase Auth kullanıcısı) ve yedeği kalıcı olarak siler. Her istek Firebase kimlik jetonu ister.
 */
export const account = onRequest({ cors: false, maxInstances: 10 }, async (req, res) => {
  const uid = await verifiedUid(req.get('authorization'));
  if (!uid) {
    res.status(401).json({ error: 'auth' });
    return;
  }
  const ref = db.collection('users').doc(uid);

  if (req.method === 'GET') {
    const snap = await ref.get();
    res.json({ snapshot: snap.exists ? (snap.data() as AccountDoc) : null });
    return;
  }

  if (req.method === 'PUT') {
    const data = parseAccountData((req.body as { data?: unknown } | undefined)?.data);
    if (!data) {
      res.status(400).json({ error: 'invalid' });
      return;
    }
    const doc: AccountDoc = { data, updatedAt: new Date().toISOString() };
    await ref.set(doc);
    res.json({ snapshot: doc });
    return;
  }

  if (req.method === 'DELETE') {
    await ref.delete();
    await getAuth()
      .deleteUser(uid)
      .catch((error: unknown) => logger.warn('account delete: auth user', { uid, error: String(error) }));
    res.json({ ok: true });
    return;
  }

  res.status(405).json({ error: 'method' });
});

/** Destek mesajlarının gönderildiği ve geldiği Gmail hesabı; şifre bu hesabın uygulama şifresidir. */
const SUPPORT_EMAIL = 'altinkasamapp@gmail.com';
const SUPPORT_SMTP_PASSWORD = defineSecret('SUPPORT_SMTP_PASSWORD');
const SUPPORT_MESSAGE_MAX = 2000;
/** Bir kurulumdan ve bir IP'den saatte kabul edilen en fazla mesaj. */
const SUPPORT_LIMIT_PER_HOUR = 5;

const SUPPORT_TOPICS: Record<string, string> = {
  problem: 'Sorun bildirimi',
  suggestion: 'Öneri / soru',
};

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function cleanLine(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : '';
}


/**
 * Uygulama içi destek formu. Gövde: `{ installId, topic, message, email?, meta? }`. Mesaj Firestore'a
 * (`supportMessages`) kaydedilir ve destek adresine e-postayla gönderilir; kullanıcı e-posta yazdıysa
 * "Yanıtla" ona gider. Mail gönderilemese de kayıt kalır.
 */
export const support = onRequest(
  { cors: false, maxInstances: 3, secrets: [SUPPORT_SMTP_PASSWORD] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const installId = body.installId;
    const topic = typeof body.topic === 'string' && body.topic in SUPPORT_TOPICS ? body.topic : null;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const email = cleanLine(body.email, 120);
    if (!isText(installId, 64) || !/^[\w-]{16,}$/.test(installId) || !topic) {
      res.status(400).json({ error: 'invalid' });
      return;
    }
    if (message.length < 5 || message.length > SUPPORT_MESSAGE_MAX) {
      res.status(400).json({ error: 'message' });
      return;
    }
    if (email && !EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'email' });
      return;
    }

    const [installOk, ipOk] = await Promise.all([
      takeQuota(`support_i_${installId}`, SUPPORT_LIMIT_PER_HOUR),
      takeQuota(`support_ip_${ipKey(req.ip)}`, SUPPORT_LIMIT_PER_HOUR),
    ]);
    if (!installOk || !ipOk) {
      res.status(429).json({ error: 'rate' });
      return;
    }

    const rawMeta = (body.meta ?? {}) as Record<string, unknown>;
    const meta = {
      appVersion: cleanLine(rawMeta.appVersion, 40),
      os: cleanLine(rawMeta.os, 60),
      model: cleanLine(rawMeta.model, 80),
      premium: rawMeta.premium === true,
    };
    const ref = await db.collection('supportMessages').add({
      installId,
      topic,
      message,
      email: email || null,
      meta,
      createdAt: new Date().toISOString(),
      mailed: false,
    });

    try {
      const transport = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: SUPPORT_EMAIL, pass: SUPPORT_SMTP_PASSWORD.value() },
      });
      await transport.sendMail({
        from: `"Altın Kasam Destek" <${SUPPORT_EMAIL}>`,
        to: SUPPORT_EMAIL,
        replyTo: email || undefined,
        subject: `[${SUPPORT_TOPICS[topic]}] ${message.replace(/\s+/g, ' ').slice(0, 60)}`,
        text: [
          message,
          '',
          '---',
          `Konu: ${SUPPORT_TOPICS[topic]}`,
          `Dönüş adresi: ${email || '(yazılmadı)'}`,
          `Uygulama: ${meta.appVersion || '?'}`,
          `Sistem: ${meta.os || '?'}`,
          `Cihaz: ${meta.model || '?'}`,
          `Pro: ${meta.premium ? 'evet' : 'hayır'}`,
          `Kurulum: ${installId}`,
          `Kayıt: supportMessages/${ref.id}`,
        ].join('\n'),
      });
      await ref.update({ mailed: true });
    } catch (error) {
      // Kayıt Firestore'da kaldığı için kullanıcıya başarılı dönülür; mail sorunu loglardan izlenir.
      logger.error('support: mail gönderilemedi', { id: ref.id, error: String(error) });
    }
    res.json({ ok: true });
  },
);

// --- Hediye kodu (redeem code) --------------------------------------------------------------

/**
 * RevenueCat gizli (secret) API anahtarı, v1. Promosyon Pro'su yalnızca sunucudan verilebilir.
 * Kurulum: `firebase functions:secrets:set REVENUECAT_SECRET_KEY` (RevenueCat → Project settings → API keys).
 */
const REVENUECAT_SECRET_KEY = defineSecret('REVENUECAT_SECRET_KEY');
/** Uygulamadaki `PREMIUM_ENTITLEMENT` ile aynı olmalı. */
const REVENUECAT_ENTITLEMENT = defineString('REVENUECAT_ENTITLEMENT', { default: 'premium' });
const REVENUECAT_API = 'https://api.revenuecat.com/v1';

const PROMO_COLLECTION = 'promoCodes';
/** Kaba kuvvetle kod denemeye karşı: kurulum ve IP başına saatlik deneme sınırı. */
const REDEEM_LIMIT_PER_INSTALL = 10;
const REDEEM_LIMIT_PER_IP = 30;
const PROMO_CODE_RE = /^[A-Z0-9-]{4,32}$/;
/** RevenueCat kimliği: anonim `$RCAnonymousID:…` ya da bağlı hesapta Firebase uid. */
const APP_USER_ID_RE = /^[\w$:.-]{1,128}$/;

/**
 * Firebase konsolunda elle oluşturulan kod belgesi: `promoCodes/{KOD}` (belge kimliği BÜYÜK harf).
 * - `months` (sayı): kaç aylık Pro verilir. Ya da `days` (sayı) ile gün cinsinden.
 * - `maxUses` (sayı): toplam kaç kullanıcı kullanabilir.
 * - `expiresAt` (timestamp ya da ISO metin): bu andan sonra kod kullanılamaz. Boşsa süresiz.
 * - `active` (boolean, isteğe bağlı): `false` ise kod kapalıdır.
 * - `usedCount` (sayı): sunucu tutar; oluştururken 0 yazılabilir ya da hiç yazılmaz.
 * - `note` (metin, isteğe bağlı): kendi notun (kime / hangi kampanya).
 */
type PromoCodeDoc = {
  months?: number;
  days?: number;
  maxUses?: number;
  usedCount?: number;
  expiresAt?: { toMillis(): number } | string | null;
  active?: boolean;
};

type RedeemError = 'invalid' | 'not_found' | 'inactive' | 'expired' | 'used_up' | 'already_used';

class RedeemFailure extends Error {
  constructor(readonly code: RedeemError) {
    super(code);
  }
}

function expiryMs(value: PromoCodeDoc['expiresAt']): number | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return typeof value.toMillis === 'function' ? value.toMillis() : null;
}

/** Ay eklemede takvim ayı kullanılır (31 Ocak + 1 ay → 28/29 Şubat değil, ayın son günü). */
function addPeriod(fromMs: number, months: number, days: number): number {
  const d = new Date(fromMs);
  if (months > 0) {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
  }
  return d.getTime() + days * DAY_MS;
}

async function revenueCat<T>(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<T> {
  const res = await fetch(`${REVENUECAT_API}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${REVENUECAT_SECRET_KEY.value()}`,
      'Content-Type': 'application/json',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`RevenueCat ${init.method} ${path}: HTTP ${res.status} ${await res.text().catch(() => '')}`);
  return (await res.json()) as T;
}

type RcSubscriber = {
  subscriber?: { entitlements?: Record<string, { expires_date?: string | null; product_identifier?: string }> };
};

/** Kullanıcının hâlâ süren promosyon Pro'su varsa bitişi; yeni süre onun üstüne eklenir. */
async function activePromoEndMs(appUserId: string, entitlement: string): Promise<number | null> {
  const data = await revenueCat<RcSubscriber>(`/subscribers/${encodeURIComponent(appUserId)}`, { method: 'GET' });
  const ent = data.subscriber?.entitlements?.[entitlement];
  if (!ent?.expires_date || !ent.product_identifier?.startsWith('rc_promo')) return null;
  const ms = Date.parse(ent.expires_date);
  return Number.isFinite(ms) && ms > Date.now() ? ms : null;
}

/**
 * Hediye kodunu kullanır. Gövde: `{ code, appUserId, installId }`. Kod geçerliyse kullanıcının RevenueCat
 * kaydına koddaki süre kadar promosyon Pro'su (entitlement) verilir; süre bitince RevenueCat kendisi kapatır.
 * Aynı kod aynı kullanıcı ya da aynı kurulum tarafından ikinci kez kullanılamaz.
 *
 * Yanıt: `{ ok: true, until, months, days }` ya da `{ ok: false, error }` (`RedeemError`, `rate`, `server`).
 */
export const redeemCode = onRequest(
  { cors: true, maxInstances: 5, secrets: [REVENUECAT_SECRET_KEY] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'method' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '').toUpperCase() : '';
    const appUserId = body.appUserId;
    const installId = body.installId;
    if (
      !PROMO_CODE_RE.test(code) ||
      typeof appUserId !== 'string' ||
      !APP_USER_ID_RE.test(appUserId) ||
      !isText(installId, 64) ||
      !/^[\w-]{16,}$/.test(installId)
    ) {
      res.status(400).json({ ok: false, error: 'invalid' });
      return;
    }

    const [installOk, ipOk] = await Promise.all([
      takeQuota(`redeem_i_${installId}`, REDEEM_LIMIT_PER_INSTALL),
      takeQuota(`redeem_ip_${ipKey(req.ip)}`, REDEEM_LIMIT_PER_IP),
    ]);
    if (!installOk || !ipOk) {
      res.status(429).json({ ok: false, error: 'rate' });
      return;
    }

    const codeRef = db.collection(PROMO_COLLECTION).doc(code);
    const redemptionRef = codeRef.collection('redemptions').doc(appUserId);
    const entitlement = REVENUECAT_ENTITLEMENT.value();

    // 1) Hakkı ayır: sayaç artar, kullanım kaydı "pending" yazılır (eşzamanlı isteklerde sınır aşılmaz).
    let months = 0;
    let days = 0;
    try {
      await db.runTransaction(async (tx) => {
        const [snap, mine, sameInstall] = await Promise.all([
          tx.get(codeRef),
          tx.get(redemptionRef),
          tx.get(codeRef.collection('redemptions').where('installId', '==', installId).limit(1)),
        ]);
        if (!snap.exists) throw new RedeemFailure('not_found');
        const promo = snap.data() as PromoCodeDoc;
        if (promo.active === false) throw new RedeemFailure('inactive');
        const expires = expiryMs(promo.expiresAt);
        if (expires !== null && Date.now() > expires) throw new RedeemFailure('expired');
        months = Math.max(0, Math.floor(Number(promo.months) || 0));
        days = Math.max(0, Math.floor(Number(promo.days) || 0));
        if (months === 0 && days === 0) throw new RedeemFailure('inactive');
        if (mine.exists || !sameInstall.empty) throw new RedeemFailure('already_used');
        const used = Number(promo.usedCount) || 0;
        const maxUses = Number(promo.maxUses);
        if (Number.isFinite(maxUses) && used >= maxUses) throw new RedeemFailure('used_up');
        tx.update(codeRef, { usedCount: FieldValue.increment(1) });
        tx.set(redemptionRef, {
          appUserId,
          installId,
          status: 'pending',
          redeemedAt: new Date().toISOString(),
        });
      });
    } catch (error) {
      if (error instanceof RedeemFailure) {
        res.status(error.code === 'not_found' ? 404 : 409).json({ ok: false, error: error.code });
        return;
      }
      logger.error('redeemCode: transaction', { code, error: String(error) });
      res.status(500).json({ ok: false, error: 'server' });
      return;
    }

    // 2) RevenueCat'te Pro'yu ver; olmazsa ayrılan hak geri bırakılır.
    try {
      const base = (await activePromoEndMs(appUserId, entitlement)) ?? Date.now();
      const until = addPeriod(base, months, days);
      await revenueCat(
        `/subscribers/${encodeURIComponent(appUserId)}/entitlements/${encodeURIComponent(entitlement)}/promotional`,
        { method: 'POST', body: { end_time_ms: until } },
      );
      await redemptionRef.update({ status: 'granted', grantedUntil: new Date(until).toISOString() });
      logger.info('redeemCode: verildi', { code, appUserId, until: new Date(until).toISOString() });
      res.json({ ok: true, until: new Date(until).toISOString(), months, days });
    } catch (error) {
      logger.error('redeemCode: RevenueCat', { code, appUserId, error: String(error) });
      await db
        .runTransaction(async (tx) => {
          tx.update(codeRef, { usedCount: FieldValue.increment(-1) });
          tx.delete(redemptionRef);
        })
        .catch((e: unknown) => logger.error('redeemCode: geri alma', { code, error: String(e) }));
      res.status(502).json({ ok: false, error: 'server' });
    }
  },
);

// --- Elle duyuru (ör. Fed faiz kararı) ------------------------------------------------------

/** `announce` ucunun beklediği gizli anahtar (`x-announce-secret`). */
const ANNOUNCE_SECRET = defineSecret('ANNOUNCE_SECRET');

/**
 * Bildirim alabilen tüm cihazlara tek seferlik duyuru: günlük bildirim aboneleri + alarm kuran cihazlar
 * (aynı token bir kez). Gövde: `{ id, title, body, path?, dryRun? }`. `dryRun` yalnızca alıcı sayısını
 * döndürür. Aynı `id` ikinci kez gönderilmez (`announcements/{id}`).
 */
export const announce = onRequest(
  { cors: false, maxInstances: 1, timeoutSeconds: 540, secrets: [ANNOUNCE_SECRET] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method' });
      return;
    }
    if (req.get('x-announce-secret') !== ANNOUNCE_SECRET.value()) {
      res.status(401).json({ error: 'auth' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const path = b.path === undefined ? '/' : b.path;
    if (!isText(b.id, 64) || !/^[\w-]+$/.test(b.id) || !isText(b.title, 80) || !isText(b.body, 300) || !isText(path, 100)) {
      res.status(400).json({ error: 'invalid' });
      return;
    }
    const sounds = new Map<string, SoundId | undefined>();
    const subs = await db.collection(SUBSCRIBERS).where('enabled', '==', true).get();
    for (const d of subs.docs) {
      const { pushToken, sound } = d.data() as SubscriberDoc;
      if (pushToken) sounds.set(pushToken, sound);
    }
    const alarms = await db.collection('alarms').select('pushToken', 'sound').get();
    for (const d of alarms.docs) {
      const { pushToken, sound } = d.data() as Pick<AlarmDoc, 'pushToken' | 'sound'>;
      if (pushToken && !sounds.has(pushToken)) sounds.set(pushToken, sound);
    }
    const tokens = [...sounds.keys()];
    if (b.dryRun === true) {
      res.json({ ok: true, dryRun: true, recipients: tokens.length, subscribers: subs.size, alarmDocs: alarms.size });
      return;
    }
    const ref = db.collection('announcements').doc(b.id);
    try {
      await ref.create({ title: b.title, body: b.body, path, recipients: tokens.length, startedAt: new Date().toISOString() });
    } catch {
      res.status(409).json({ error: 'already_sent' });
      return;
    }
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < tokens.length; i += 100) {
      const chunk = tokens.slice(i, i + 100);
      const messages = chunk.map((to) => ({ to, title: b.title, body: b.body, ...pushStyle('brief', sounds.get(to)), data: { path } }));
      try {
        const r = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(messages),
        });
        if (!r.ok) {
          failed += chunk.length;
          logger.warn('announce: Expo push hatası', { status: r.status });
          continue;
        }
        const { data } = (await r.json()) as { data?: { status: string }[] };
        const ok = (data ?? []).filter((t) => t.status === 'ok').length;
        sent += ok;
        failed += chunk.length - ok;
      } catch (error) {
        failed += chunk.length;
        logger.warn('announce: gönderilemedi', { error: String(error) });
      }
    }
    await ref.set({ sent, failed, finishedAt: new Date().toISOString() }, { merge: true });
    logger.info('announce', { id: b.id, recipients: tokens.length, sent, failed });
    res.json({ ok: true, recipients: tokens.length, sent, failed });
  },
);
