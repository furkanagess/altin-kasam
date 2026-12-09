import { TIMEFRAMES, type Currency, type Timeframe } from '@/src/core/constants/app';

/** RevenueCat panelindeki entitlement kimliği ile aynı olmalı. */
export const PREMIUM_ENTITLEMENT = 'premium';

/**
 * Paywall'da gösterilen RevenueCat offering'i (iOS ve Android). Panelde bulunamazsa "current"
 * olarak işaretli offering'e düşülür.
 */
export const PREMIUM_OFFERING = 'pro-altinkasam';

/** Ücretsiz / Pro ayrımı tek yerden yönetilir. */
/** Grafik periyotları Pro kısıtı olmadan herkese açıktır. */
export const FREE_TIMEFRAMES: readonly Timeframe[] = TIMEFRAMES;
export const FREE_CURRENCIES: readonly Currency[] = ['TRY'];
export const FREE_ALARM_LIMIT = 1;
/** Yalnızca bu haftanın analizi Pro'ya özeldir; önceki haftalar ücretsiz okunur. */
export const PRO_WEEKLY_ANALYSIS_COUNT = 1;
/** `index`: 0 en güncel analiz. */
export const isWeeklyAnalysisLocked = (index: number, isPremium: boolean) => !isPremium && index < PRO_WEEKLY_ANALYSIS_COUNT;
/** Kasayı CSV'ye aktarma: ücretsiz planda bu kadar kez kullanılabilir. Paylaşım görseli herkese açıktır. */
export const FREE_EXPORT_USES = 1;

export type PaywallReason =
  | 'welcome'
  | 'value'
  | 'alarmTriggered'
  | 'vaultProfit'
  | 'goalMilestone'
  | 'vaultShared'
  | 'bigMove'
  | 'timeframe' | 'currency' | 'insight' | 'widget' | 'alarm' | 'calendar' | 'weekly' | 'export' | 'shareImage' | 'zakat';

export const PAYWALL_REASON_TEXT: Record<PaywallReason, string> = {
  welcome: 'Hoş geldin! Pro ile alarm sınırı kalkar; güncel haftalık analiz, ekonomik takvim hatırlatmaları ve daha fazlası açılır. İstersen şimdilik ücretsiz devam edebilirsin.',
  value: 'Kasan büyüyor. Pro ile alarm sınırı kalkar, güncel haftalık analiz ve ekonomik takvim açılır.',
  vaultProfit: 'Kasan kârda, tebrikler! Pro ile kasanı dolar ve euro ile izle, tutarlarıyla paylaş, CSV olarak sakla.',
  goalMilestone: 'Hedefine bir adım daha yaklaştın! Pro ile hedef fiyatlara alarm kur, alım için doğru anı kaçırma.',
  vaultShared: 'Kasan paylaşıldı! Pro ile görselde kasa değerini ve kâr tutarını da göster.',
  bigMove: 'Altında bugün sert hareket var. Pro ile haberlerden günün yönünü gör, hedef fiyatına alarm kur.',
  alarmTriggered: 'Alarmın çaldı! Pro ile gram, çeyrek, gümüş… istediğin kadar alarm kur, hiçbir hareketi kaçırma.',
  timeframe: '1 ay, 3 ay ve 1 yıllık grafikler Pro’ya dahildir.',
  currency: 'Fiyatları dolar ve euro ile görmek Pro’ya dahildir.',
  insight: 'Topluluk beklentisi (yükseliş/düşüş yönü) ve haber özeti Pro’ya dahildir.',
  widget: 'Gram altın widget’ı ücretsiz. Widget’ta istediğin altın türünü ya da gümüşü göstermek ve orta boy widget Pro’ya dahildir.',
  alarm: `Ücretsiz planda ${FREE_ALARM_LIMIT} fiyat alarmı kurabilirsin. Pro ile her altın türü ve gümüş için istediğin kadar alarm kur; hedef fiyata gelince haber verelim.`,
  weekly: 'Bu haftanın analizi, tüm haftaların detaylı açıklamaları, seviyelere tek dokunuşla alarm, seviyelerin canlı takibi ve yeni analiz bildirimi Pro’ya dahildir.',
  export: `Kasanı CSV olarak dışa aktarmak Pro’ya dahildir; ücretsiz planda ${FREE_EXPORT_USES} kez deneyebilirsin.`,
  shareImage: 'Paylaşım görselinde kasa değerini ve kâr/zarar tutarını göstermek Pro’ya dahildir. Yüzdeli görseli ücretsiz paylaşabilirsin.',
  zakat: 'Zekât hesabı ücretsiz. Zekât gününden önce hatırlatma ve verdiğin zekâtların yıllık kaydı Pro’ya dahildir.',
  calendar: 'Yaklaşan Fed, TCMB ve enflasyon açıklamaları, hatırlatmalar ve açıklanan kararların analizli raporları Pro’ya dahildir.',
};

export type PremiumFeatureId = 'insight' | 'calendar' | 'widget' | 'currencies' | 'alarms' | 'weekly' | 'vaultExport' | 'zakat';

/** Yalnızca uygulamada gerçekten bulunan özellikler listelenir (mağaza kuralı). */
export const PREMIUM_FEATURES: readonly {
  id: PremiumFeatureId;
  title: string;
  short: string;
  detail: string;
  /** Paywall listesindeki başlık: kısa, fayda odaklı. */
  headline: string;
  /** Paywall listesindeki açıklama: tek satıra sığacak kadar kısa. */
  pitch: string;
}[] = [
  {
    id: 'insight',
    headline: 'Günlük piyasa yönü',
    pitch: 'Haberlerden günün altın ve gümüş yönü',
    short: 'Topluluk beklentisi',
    title: 'Topluluk beklentisi',
    detail: 'Altın ve gümüş haberlerinin tonundan günlük yükseliş/düşüş yönü ve özet',
  },
  {
    id: 'calendar',
    headline: 'Kritik kararları kaçırma',
    pitch: 'Fed, TCMB ve enflasyon kararları önceden',
    short: 'Takvim ve karar raporları',
    title: 'Ekonomik takvim ve karar raporları',
    detail: 'Yaklaşan Fed, TCMB ve enflasyon açıklamaları, hatırlatmalar; açıklanan kararların analizi ve piyasa tepkisi',
  },
  {
    id: 'widget',
    headline: 'Ana ekranda istediğin fiyat',
    pitch: 'Widget’ta dilediğin altın ya da gümüş',
    short: 'Widget’ta tür seçimi',
    title: 'Widget’ta istediğin tür',
    detail: 'Ana ekran widget’ında istediğin altın çeşidi ya da gümüş; orta boy widget. Gram altın widget’ı ücretsiz',
  },
  {
    id: 'weekly',
    headline: 'Haftanın analizi elinde',
    pitch: 'Altın ve gümüşün haftalık yol haritası',
    short: 'Güncel haftalık analiz',
    title: 'Güncel haftalık analizler',
    detail: 'Bu haftanın analizi, tüm haftaların detaylı açıklamaları, seviyelere tek dokunuşla alarm, canlı seviye takibi ve yeni analiz bildirimi',
  },
  {
    id: 'vaultExport',
    headline: 'Kasanı dışa aktar',
    pitch: 'Tüm varlıklarını CSV olarak indir',
    short: 'Dışa aktar',
    title: 'Kasa dışa aktarma',
    detail: `Kasanı CSV olarak aktar · ücretsiz planda ${FREE_EXPORT_USES} kez`,
  },
  {
    id: 'currencies',
    title: 'Dolar ve euro görünümü',
    short: 'Dolar ve euro',
    detail: 'Tüm fiyatlar, grafikler ve kasan USD/EUR',
    headline: 'Dolar ve euro ile bak',
    pitch: 'Fiyatlar ve kasan USD ya da EUR olarak',
  },
  {
    id: 'alarms',
    title: 'Sınırsız fiyat alarmı',
    short: 'Sınırsız alarm',
    detail: `Ücretsiz plandaki ${FREE_ALARM_LIMIT} alarm sınırı kalkar`,
    headline: 'Sınırsız fiyat alarmı',
    pitch: 'Hedef fiyata gelince bildirim al',
  },
  {
    id: 'zakat',
    title: 'Zekât hatırlatma ve kaydı',
    short: 'Zekât takibi',
    detail: 'Hicri yıla göre zekât günü hatırlatması ve verilen zekâtların yıllık kaydı. Zekât hesabı ücretsiz',
    headline: 'Zekât gününü kaçırma',
    pitch: 'Hicri yıl hatırlatması ve ödeme kaydı',
  },
];

/**
 * Paywall'da öne çıkan özellikler, sırasıyla. Satın almayı en çok tetikleyenler: alarm sınırı en sık
 * çarpılan kısıt; haftalık analiz ve ekonomik takvim her hafta geri getiren içerik; günlük piyasa yönü
 * her gün açılan özet. Geri kalanlar "+ X özellik daha" ile tüm özellikler ekranında anlatılır.
 */
export const PAYWALL_FEATURED_IDS: readonly PremiumFeatureId[] = ['alarms', 'weekly', 'calendar', 'insight'];

/** Pro özelliklerinin 24×24 çizgi ikonları (SVG path); paywall ve avantajlar ekranı ortak kullanır. */
export const PREMIUM_FEATURE_ICONS: Record<PremiumFeatureId, string> = {
  insight: 'M3 12h4l3-8 4 16 3-8h4',
  vaultExport: 'M12 3v12M7 10l5 5 5-5M5 20h14',
  weekly: 'M6 3h9l4 4v14H6zM9 12h7M9 16h5M9 8h3',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3M8 17h6',
  widget: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  currencies:
    'M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3 2 2.6 4.5 3 4.5 1.3 4.5 3-2 3-4.5 3-4.5-1.3-4.5-3',
  zakat: 'M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7zM9 12l2 2 4-4',
  alarms: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
};

/**
 * Mağaza incelemesi için zorunlu (App Store 3.1.2): paywall'da her zaman görünmeli. Sayfalar
 * `firebase/landing/kosullar` ve `firebase/landing/gizlilik` altında yayımlanır (kaynak: `docs/legal/`).
 * Env ile farklı adres verilebilir; boş bırakılırsa varsayılan adres kullanılır.
 */
export const LEGAL_LINKS = {
  terms: process.env.EXPO_PUBLIC_TERMS_URL || 'https://altin-kasam.web.app/kosullar',
  privacy: process.env.EXPO_PUBLIC_PRIVACY_URL || 'https://altin-kasam.web.app/gizlilik',
  /** Apple'ın standart lisans sözleşmesi (EULA); kullanım koşulları da buna atıf yapar. */
  appleEula: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
};
