import { getGoldAsset, goldAssetGroup, gramGoldEquivalent } from '@/src/core/constants/goldAssets';
import { getOtherAsset } from '@/src/core/constants/portfolioAssets';
import { storageGet, storageSet } from '@/src/core/storage/storage';
import { notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';
import { portfolioRepository } from '@/src/data/repositories/portfolioRepository';
import { MetalSymbol } from '@/src/domain/enums';
import type {
  FxRates,
  GoldRate,
  Holding,
  MetalQuote,
  ZakatLine,
  ZakatPayment,
  ZakatSettings,
  ZakatSummary,
} from '@/src/domain/models';
import { formatGrams } from '@/src/utils/format';
import { createId } from '@/src/utils/id';
import { zakatYear } from '@/src/utils/hijri';

const STORAGE_KEY = 'altin_kasam_zakat_v1';
/** Diyanet İşleri Başkanlığı: altında nisap 80,18 gram (24 ayar). */
export const ZAKAT_NISAB_GRAMS = 80.18;
/** Kırkta bir. */
export const ZAKAT_RATE = 0.025;
const REMINDER_ID = 'zakat-reminder';
const REMINDER_WEEK_ID = 'zakat-reminder-week';
const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_ZAKAT_SETTINGS: ZakatSettings = {
  extras: { cashTry: 0, usd: 0, eur: 0, silverGrams: 0, debtsTry: 0 },
  includeJewelry: true,
  nisabSince: null,
  reminder: false,
  payments: [],
};

const positive = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

/** Bildirim saatini sabah 10'a çeker; gün aynı kalır. */
function atMorning(time: number): Date {
  const d = new Date(time);
  d.setHours(10, 0, 0, 0);
  return d;
}

export class ZakatRepository {
  async getSettings(): Promise<ZakatSettings> {
    const saved = await storageGet<Partial<ZakatSettings>>(STORAGE_KEY);
    if (!saved) return DEFAULT_ZAKAT_SETTINGS;
    const extras = saved.extras ?? DEFAULT_ZAKAT_SETTINGS.extras;
    return {
      extras: {
        cashTry: positive(extras.cashTry),
        usd: positive(extras.usd),
        eur: positive(extras.eur),
        silverGrams: positive(extras.silverGrams),
        debtsTry: positive(extras.debtsTry),
      },
      includeJewelry: saved.includeJewelry !== false,
      nisabSince: typeof saved.nisabSince === 'string' ? saved.nisabSince : null,
      reminder: saved.reminder === true,
      payments: Array.isArray(saved.payments) ? saved.payments.filter((p) => positive(p?.amountTry) > 0) : [],
    };
  }

  async saveSettings(settings: ZakatSettings): Promise<void> {
    await storageSet(STORAGE_KEY, settings);
  }

  newPayment(amountTry: number, paidAt = new Date()): ZakatPayment {
    return { id: createId('z'), paidAt: paidAt.toISOString(), amountTry };
  }

  /**
   * Kasa ve kasa dışı varlıkların zekâta tabi toplamı. Altın 24 ayar gram karşılığıyla, gümüş gramla,
   * nakit güncel kurla değerlenir. Platin ve paladyum (ticari mal değilse) sayılmaz.
   */
  compute(
    holdings: Holding[],
    quotes: MetalQuote[],
    goldRates: GoldRate[],
    fxRates: FxRates,
    settings: ZakatSettings,
  ): ZakatSummary {
    const gramPrice = quotes.find((q) => q.symbol === MetalSymbol.XAU)?.bid ?? 0;
    const silverPrice = quotes.find((q) => q.symbol === MetalSymbol.XAG)?.bid ?? 0;
    const valued = portfolioRepository.valuePortfolio(holdings, quotes, goldRates, 'TRY', fxRates).holdings;

    let goldValue = 0;
    let goldGrams = 0;
    let jewelryGrams = 0;
    let silverValue = 0;
    let silverGrams = 0;
    let cashValue = 0;
    const excluded = new Set<string>();
    for (const h of valued) {
      const gold = getGoldAsset(h.assetId);
      if (gold) {
        if (goldAssetGroup(gold) === 'bilezik' && !settings.includeJewelry) {
          jewelryGrams += gramGoldEquivalent(h.assetId) * h.quantity;
          continue;
        }
        goldValue += h.marketValue;
        goldGrams += gramGoldEquivalent(h.assetId) * h.quantity;
        continue;
      }
      const other = getOtherAsset(h.assetId);
      if (other?.kind === 'cash') cashValue += h.marketValue;
      else if (other?.kind === 'metal' && other.metal === MetalSymbol.XAG) {
        silverValue += h.marketValue;
        silverGrams += h.quantity;
      } else if (other) excluded.add(other.shortName);
    }
    if (jewelryGrams > 0) excluded.add(`Bilezik (${formatGrams(jewelryGrams)})`);

    const { extras } = settings;
    const lines: ZakatLine[] = [];
    if (goldValue > 0) lines.push({ id: 'gold', label: 'Altın', detail: `Kasadan · ${formatGrams(goldGrams)} (24 ayar)`, value: goldValue });
    if (silverValue > 0) lines.push({ id: 'silver', label: 'Gümüş', detail: `Kasadan · ${formatGrams(silverGrams)}`, value: silverValue });
    if (cashValue > 0) lines.push({ id: 'cash', label: 'Nakit ve döviz', detail: 'Kasadan', value: cashValue });
    const extraCash = extras.cashTry + extras.usd * (fxRates.USD ?? 0) + extras.eur * (fxRates.EUR ?? 0);
    if (extraCash > 0) lines.push({ id: 'extraCash', label: 'Nakit ve döviz', detail: 'Kasa dışı', value: extraCash });
    const extraSilver = extras.silverGrams * silverPrice;
    if (extraSilver > 0) {
      lines.push({ id: 'extraSilver', label: 'Gümüş', detail: `Kasa dışı · ${formatGrams(extras.silverGrams)}`, value: extraSilver });
    }

    const gross = lines.reduce((s, l) => s + l.value, 0);
    const debts = extras.debtsTry;
    const net = Math.max(gross - debts, 0);
    const nisabValue = ZAKAT_NISAB_GRAMS * gramPrice;
    const aboveNisab = gramPrice > 0 && net >= nisabValue;
    const dueTry = aboveNisab ? net * ZAKAT_RATE : 0;
    return {
      gramPrice,
      nisabGrams: ZAKAT_NISAB_GRAMS,
      nisabValue,
      lines,
      gross,
      debts,
      net,
      aboveNisab,
      dueTry,
      dueGrams: gramPrice > 0 ? dueTry / gramPrice : 0,
      excluded: [...excluded],
    };
  }

  /**
   * Bir sonraki zekât gününe iki hatırlatma kurar (7 gün önce ve o gün, sabah 10). Geçmiş anlar
   * kurulmaz. İzin yoksa false.
   */
  async scheduleReminders(nisabSince: string, now = Date.now()): Promise<boolean> {
    const { next } = zakatYear(Date.parse(nisabSince), now);
    const day = atMorning(next);
    const weekBefore = atMorning(next - 7 * DAY_MS);
    const path = '/zakat';
    const onDay = await notificationsDatasource.scheduleAt(
      REMINDER_ID,
      day,
      'Zekât günün geldi',
      'Nisaba ulaştığın günden bu yana bir hicri yıl doldu. Güncel tutarı Altın Kasam’da gör.',
      path,
    );
    const early = await notificationsDatasource.scheduleAt(
      REMINDER_WEEK_ID,
      weekBefore,
      'Zekât gününe 7 gün kaldı',
      'Kasandaki altına göre zekât tutarını şimdiden kontrol et.',
      path,
    );
    return onDay || early;
  }

  async cancelReminders(): Promise<void> {
    await notificationsDatasource.cancel(REMINDER_ID);
    await notificationsDatasource.cancel(REMINDER_WEEK_ID);
  }
}

export const zakatRepository = new ZakatRepository();
