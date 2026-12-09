import { Platform } from 'react-native';

import { PREMIUM_ENTITLEMENT, PREMIUM_OFFERING } from '@/src/core/constants/premium';
import type { IPurchasesDatasource } from '@/src/data/datasources/purchasesDatasource';
import type { SubscriptionPackage, SubscriptionPeriod } from '@/src/domain/models';
import Purchases, {
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesPackage,
} from 'react-native-purchases';

/**
 * RevenueCat SDK'sına bağlı kısım ayrı dosyadadır: web'de SDK büyük (web ödeme eşlemeleri) ve
 * yalnızca gerektiğinde, ayrı bir parça olarak yüklenir (`revenueCatFactory.web.ts`).
 */

const PERIODS: Partial<Record<PACKAGE_TYPE, SubscriptionPeriod>> = {
  [PACKAGE_TYPE.MONTHLY]: 'monthly',
  [PACKAGE_TYPE.ANNUAL]: 'annual',
  [PACKAGE_TYPE.LIFETIME]: 'lifetime',
};

const TRIAL_UNITS: Record<string, string> = {
  DAY: 'gün',
  WEEK: 'hafta',
  MONTH: 'ay',
  YEAR: 'yıl',
};

/**
 * Uygulamada tek ücretli seviye (Pro) vardır. Entitlement adı panelde farklı yazılmışsa ya da ürün
 * entitlement'a bağlanmamışsa bile aktif bir abonelik Pro sayılır (App Review'da satın alma sonrası
 * Pro'nun açılmaması bu yüzden reddedilmişti).
 */
function hasPremium(info: CustomerInfo, now = Date.now()): boolean {
  return (
    liveEntitlements(info, now).length > 0 ||
    info.activeSubscriptions.some((id) => !id.startsWith('rc_promo') || isLive(info.allExpirationDates[id], now))
  );
}

function isLive(expiration: string | null | undefined, now: number): boolean {
  if (!expiration) return true;
  const ms = Date.parse(expiration);
  return !Number.isFinite(ms) || ms > now;
}

/**
 * SDK "aktif" kararını son sunucu yanıtının saatine göre verir ve 3 güne kadar bu saati kullanır;
 * çevrimdışı ya da önbellek tazelenmeden kalan kullanıcıda süresi dolan hediye Pro'su günlerce açık
 * kalırdı. Yenilenmeyecek (hediye kodu, iptal edilmiş abonelik) haklar cihaz saatiyle de kesilir;
 * yenilenen aboneliklere dokunulmaz (çevrimdışı yenilemede Pro düşmesin).
 */
function liveEntitlements(info: CustomerInfo, now: number) {
  return Object.values(info.entitlements.active).filter((e) => e.willRenew || isLive(e.expirationDate, now));
}

/** Pro yalnızca yenilenmeyecek haklardan geliyorsa en geç bitişleri; yenilenen ya da süresiz varsa null. */
function fixedPremiumEnd(info: CustomerInfo, now = Date.now()): number | null {
  const live = liveEntitlements(info, now);
  if (!live.length || live.some((e) => e.willRenew || !e.expirationDate)) return null;
  if (info.activeSubscriptions.some((id) => !id.startsWith('rc_promo'))) return null;
  const ends = live.map((e) => Date.parse(e.expirationDate as string)).filter(Number.isFinite);
  return ends.length ? Math.max(...ends) : null;
}

const ACTIVATION_RETRIES = 3;
const ACTIVATION_DELAY_MS = 1500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Mağazanın bildirdiği ISO 8601 faturalandırma dönemi; ömür boyu üründe yoktur. */
function billingPeriodOf(pkg: PurchasesPackage): SubscriptionPeriod | undefined {
  const iso = pkg.product.subscriptionPeriod;
  if (iso === 'P1Y' || iso === 'P12M') return 'annual';
  if (iso === 'P1M' || iso === 'P4W') return 'monthly';
  return undefined;
}

/** Kart başlığı RevenueCat paketinden gelir; paket türü özel tanımlıysa mağaza dönemine bakılır. */
function periodOf(pkg: PurchasesPackage): SubscriptionPeriod {
  return PERIODS[pkg.packageType] ?? billingPeriodOf(pkg) ?? 'other';
}

/** Play deneme süresini çoğunlukla "P1W" olarak verir; iOS ile aynı görünsün diye gün cinsine çevrilir. */
function trialLabel(count: number, unit: string): string | undefined {
  if (unit === 'WEEK') return `${count * 7} gün ücretsiz`;
  const label = TRIAL_UNITS[unit];
  return label ? `${count} ${label} ücretsiz` : undefined;
}

function trialOf(pkg: PurchasesPackage): string | undefined {
  // Google Play: deneme, varsayılan teklifin ücretsiz aşamasıdır. Kullanıcı uygun değilse Play teklifi
  // döndürmez ve deneme gösterilmez.
  const free = pkg.product.defaultOption?.freePhase?.billingPeriod;
  if (free) return trialLabel(free.value, free.unit);
  const intro = pkg.product.introPrice;
  return intro && intro.price === 0 ? trialLabel(intro.periodNumberOfUnits, intro.periodUnit) : undefined;
}

function toPackage(pkg: PurchasesPackage, offeringId?: string): SubscriptionPackage {
  return {
    id: pkg.identifier,
    title: pkg.product.title,
    priceString: pkg.product.priceString,
    price: pkg.product.price,
    period: periodOf(pkg),
    billingPeriod: billingPeriodOf(pkg),
    trial: trialOf(pkg),
    offeringId,
  };
}

function isCancellation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR
  );
}

export class RevenueCatPurchasesDatasource implements IPurchasesDatasource {
  readonly configured = true;
  /** Satın alma için SDK paketi gerekir; domain'e yalnızca kimlik çıkar. */
  private readonly packages = new Map<string, PurchasesPackage>();

  constructor(apiKey: string) {
    Purchases.configure({ apiKey });
    // Apple Ads atfı: kurulumu getiren kampanya, reklam grubu ve kelime RevenueCat'te aboneye
    // bağlanır (AdServices; ATT izni gerekmez). Yalnızca iOS; hata satın almayı etkilemez.
    if (Platform.OS === 'ios') {
      Purchases.enableAdServicesAttributionTokenCollection().catch(() => undefined);
    }
  }

  async isPremium(): Promise<boolean> {
    return hasPremium(await Purchases.getCustomerInfo());
  }

  async getPackages(): Promise<SubscriptionPackage[]> {
    const offerings = await Purchases.getOfferings();
    const offering = offerings.all[PREMIUM_OFFERING] ?? offerings.current;
    const available = offering?.availablePackages ?? [];
    this.packages.clear();
    for (const pkg of available) this.packages.set(pkg.identifier, pkg);
    return available.map((pkg) => toPackage(pkg, offering?.identifier));
  }

  async purchase(packageId: string): Promise<boolean> {
    const pkg = this.packages.get(packageId);
    if (!pkg) throw new Error('Paket bulunamadı; ödeme ekranını yeniden açın.');
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      if (hasPremium(customerInfo)) return true;
      // Sandbox'ta makbuz doğrulaması birkaç saniye gecikebilir: önbelleği atlayıp yeniden sorulur,
      // olmazsa mağaza makbuzu RevenueCat'e yeniden gönderilir.
      for (let i = 0; i < ACTIVATION_RETRIES; i++) {
        await wait(ACTIVATION_DELAY_MS);
        await Purchases.invalidateCustomerInfoCache();
        if (hasPremium(await Purchases.getCustomerInfo())) return true;
      }
      if (hasPremium(await Purchases.restorePurchases())) return true;
      throw new Error(
        'Ödemen alındı ancak Pro henüz etkinleşmedi. Birkaç saniye sonra "Satın alımları geri yükle"ye dokun.',
      );
    } catch (error) {
      // Vazgeçilince durum sorulur; ağ hatası olursa kullanıcıya hata değil "satın alınmadı" döner.
      if (isCancellation(error)) return this.isPremium().catch(() => false);
      throw error;
    }
  }

  async restore(): Promise<boolean> {
    return hasPremium(await Purchases.restorePurchases());
  }

  async managementUrl(): Promise<string | null> {
    return (await Purchases.getCustomerInfo()).managementURL;
  }

  async trialEndsAt(): Promise<Date | null> {
    const entitlement = (await Purchases.getCustomerInfo()).entitlements.active[PREMIUM_ENTITLEMENT];
    if (!entitlement || entitlement.periodType !== 'TRIAL' || !entitlement.willRenew) return null;
    const endsAt = entitlement.expirationDate ? new Date(entitlement.expirationDate) : null;
    // Tarih okunamazsa hatırlatma kurulmaz (geçersiz tarih biçimlenirken RangeError fırlatır).
    return endsAt && Number.isFinite(endsAt.getTime()) ? endsAt : null;
  }

  onPremiumChange(listener: (premium: boolean) => void): () => void {
    const handler = (info: CustomerInfo) => listener(hasPremium(info));
    Purchases.addCustomerInfoUpdateListener(handler);
    return () => {
      Purchases.removeCustomerInfoUpdateListener(handler);
    };
  }

  async identify(userId: string): Promise<boolean> {
    const { customerInfo } = await Purchases.logIn(userId);
    return hasPremium(customerInfo);
  }

  async reset(): Promise<void> {
    if (await Purchases.isAnonymous()) return;
    await Purchases.logOut();
  }

  async appUserId(): Promise<string | null> {
    return (await Purchases.getAppUserID()) || null;
  }

  async refresh(): Promise<boolean> {
    await Purchases.invalidateCustomerInfoCache();
    return hasPremium(await Purchases.getCustomerInfo());
  }

  async premiumEndsAt(): Promise<number | null> {
    return fixedPremiumEnd(await Purchases.getCustomerInfo());
  }
}

