import type { EconomicEvent, EconomicEventKind } from '@/src/domain/models';

/**
 * Ekonomik takvimdeki her veri türü için kısa "neden önemli" özeti. Olaylar `country` + `kind`
 * ile buraya bağlanır (`eventGuideKey`); özet `app/event-guide.tsx` alt sayfasında gösterilir.
 */
export type EventGuideKey = `${EconomicEvent['country']}-${EconomicEventKind}`;

export type EventGuide = {
  key: EventGuideKey;
  country: EconomicEvent['country'];
  title: string;
  /** Kurum, sıklık ve saat tek satırda. */
  source: string;
  /** Altın/gümüş için önem derecesi; 3 = en yüksek. */
  importance: 1 | 2 | 3;
  /** Neden önemli; bir-iki kısa cümle. */
  why: string;
  /** Doğrudan etkilediği piyasalar (çip olarak). */
  affects: string[];
  /** Tek cümle. */
  gold: string;
  /** Tek cümle. */
  silver: string;
  /** Dolar endeksine (DXY) etkisi; tek cümle. */
  dxy: string;
  /** Dolar/TL'ye etkisi; tek cümle. */
  usdtry: string;
};

export function eventGuideKey(event: Pick<EconomicEvent, 'country' | 'kind'>): EventGuideKey {
  return `${event.country}-${event.kind}`;
}

export const EVENT_GUIDES: Record<EventGuideKey, EventGuide> = {
  'US-rate': {
    key: 'US-rate',
    country: 'US',
    title: 'Fed faiz kararı',
    source: 'Fed · Yılda 8 kez · TSİ 21:00/22:00',
    importance: 3,
    why: 'Altın faiz getirmez; faiz yükseldikçe altın tutmanın maliyeti artar. Ons altın için takvimin en önemli olayıdır.',
    affects: ['Ons altın', 'Dolar', 'ABD faizleri'],
    gold: 'İndirim ya da güvercin mesaj destekler; şahin mesaj baskı yapar.',
    silver: 'Altınla aynı yönde, genelde daha sert hareket eder.',
    dxy: 'Şahin karar doları güçlendirir; indirim ya da güvercin mesaj zayıflatır.',
    usdtry: 'Dolaylı; küresel dolar güçlenirse kur üzerindeki yukarı baskı artabilir.',
  },
  'US-inflation': {
    key: 'US-inflation',
    country: 'US',
    title: 'ABD enflasyonu (TÜFE)',
    source: 'BLS · Her ay · TSİ 15:30/16:30',
    importance: 3,
    why: 'Fed faiz kararını büyük ölçüde enflasyona göre verir; veri, faiz indirimi beklentisini anında değiştirir.',
    affects: ['Ons altın', 'Dolar', 'Fed beklentisi'],
    gold: 'Beklenti üstü veri baskı yapar; beklenti altı veri destekler.',
    silver: 'Altınla aynı yönde, daha geniş aralıkta hareket eder.',
    dxy: 'Beklenti üstü veri doları güçlendirir; beklenti altı veri zayıflatır.',
    usdtry: 'Dolaylı; küresel dolar güçlenirse kur üzerindeki yukarı baskı artabilir.',
  },
  'US-jobs': {
    key: 'US-jobs',
    country: 'US',
    title: 'Tarım dışı istihdam',
    source: 'BLS · Ayın ilk cuması · TSİ 15:30/16:30',
    importance: 3,
    why: 'İstihdam Fed’in iki ana hedefinden biridir; en çok oynaklık yaratan aylık verilerdendir.',
    affects: ['Ons altın', 'Dolar', 'Fed beklentisi'],
    gold: 'Güçlü istihdam baskı yapar; zayıf istihdam destekler.',
    silver: 'Altınla aynı yönde; çok zayıf veride sanayi talebi endişesiyle geride kalabilir.',
    dxy: 'Güçlü istihdam doları destekler; zayıf istihdam zayıflatır.',
    usdtry: 'Dolaylı; küresel dolar güçlenirse kur üzerindeki yukarı baskı artabilir.',
  },
  'TR-rate': {
    key: 'TR-rate',
    country: 'TR',
    title: 'TCMB faiz kararı',
    source: 'TCMB · Yılda 8 kez · TSİ 14:00',
    importance: 2,
    why: 'Gram altın = ons × dolar/TL. Karar onsu değil TL’yi etkiler; gram altına kur üzerinden yansır.',
    affects: ['Gram altın', 'Dolar/TL', 'Mevduat faizi'],
    gold: 'Sert indirim TL’yi zayıflatırsa gram altın yükselebilir; sıkı duruş yükselişi sınırlar.',
    silver: 'Gram gümüş aynı kur kanalından etkilenir.',
    dxy: 'Etkilemez; küresel dolar TCMB kararından bağımsızdır.',
    usdtry: 'Sert indirim TL’yi zayıflatıp kuru yukarı itebilir; sıkı duruş TL’yi destekler.',
  },
  'TR-inflation': {
    key: 'TR-inflation',
    country: 'TR',
    title: 'Türkiye enflasyonu (TÜFE)',
    source: 'TÜİK · Her ayın 3’ü · TSİ 10:00',
    importance: 2,
    why: 'Yüksek enflasyon değer koruma amaçlı altın talebini artırır ve TCMB’nin faiz beklentisini değiştirir.',
    affects: ['Gram altın', 'Dolar/TL', 'TCMB beklentisi'],
    gold: 'Beklenti üstü veri gram altın talebini artırabilir; onsu etkilemez.',
    silver: 'Gram gümüşe etkisi kur üzerinden ve daha sınırlıdır.',
    dxy: 'Etkilemez.',
    usdtry: 'Beklenti üstü veri faiz indirimini geciktirip TL’yi kısa vadede destekleyebilir; kalıcı yüksek enflasyon TL’yi zayıflatır.',
  },
  'TR-jobs': {
    key: 'TR-jobs',
    country: 'TR',
    title: 'Türkiye işgücü',
    source: 'TÜİK · Her ay · TSİ 10:00',
    importance: 1,
    why: 'Büyüme ve iç talep hakkında fikir verir; piyasaya etkisi sınırlıdır.',
    affects: ['Dolar/TL', 'TCMB beklentisi'],
    gold: 'Gram altına etkisi dolaylı ve sınırlıdır.',
    silver: 'Gram gümüşe etkisi dolaylı ve sınırlıdır.',
    dxy: 'Etkilemez.',
    usdtry: 'Etkisi sınırlıdır.',
  },
};

export function isEventGuideKey(value: unknown): value is EventGuideKey {
  return typeof value === 'string' && value in EVENT_GUIDES;
}

export const EVENT_IMPORTANCE_LABELS: Record<EventGuide['importance'], string> = {
  1: 'Düşük etki',
  2: 'Orta etki',
  3: 'Yüksek etki',
};
