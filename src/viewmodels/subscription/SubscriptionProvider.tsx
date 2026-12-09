import { analyticsDatasource } from '@/src/data/datasources/analyticsDatasource';
import type { PaywallReason } from '@/src/core/constants/premium';
import { storageGet, storageRemove, storageSet } from '@/src/core/storage/storage';
import { subscriptionRepository } from '@/src/data/repositories/subscriptionRepository';
import { promoCodeRepository } from '@/src/data/repositories/promoCodeRepository';
import type { RedeemResult } from '@/src/data/datasources/promoCodeDatasource';
import { syncTrialReminder } from '@/src/data/repositories/trialReminderRepository';
import type { SubscriptionPackage } from '@/src/domain/models';
import { router } from 'expo-router';
import { AppState } from 'react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

type SubscriptionContextValue = {
  isPremium: boolean;
  /** RevenueCat anahtarı tanımlı mı; değilse satın alma yapılamaz. */
  configured: boolean;
  canSimulate: boolean;
  packages: SubscriptionPackage[];
  packagesLoading: boolean;
  loadPackages: () => Promise<void>;
  purchase: (packageId: string) => Promise<boolean>;
  restore: () => Promise<boolean>;
  managementUrl: () => Promise<string | null>;
  openPaywall: (reason?: PaywallReason) => void;
  simulatePremium: (premium: boolean) => void;
  /** Hediye kodunu kullanır; başarılıysa Pro durumu RevenueCat'ten yenilenir. */
  redeemCode: (code: string) => Promise<RedeemResult>;
};

/** Son bilinen premium durumu; çevrimdışı ya da yavaş açılışta ücretsiz moda düşmemek için. */
const PREMIUM_CACHE_KEY = 'altin_kasam_premium_v1';
/**
 * Pro yenilenmeyecek bir haktan (hediye kodu, iptal edilmiş abonelik) geliyorsa bitiş anı (ms). Cihaza
 * özgüdür, hesapla eşitlenmez: önbellekteki Pro bu andan sonra çevrimdışıyken de kullanılmaz.
 */
const PREMIUM_UNTIL_KEY = 'altin_kasam_premium_until_v1';
/** setTimeout üst sınırı (~24,8 gün); daha uzak bitişlerde zamanlayıcı yeniden kurulur. */
const MAX_TIMEOUT_MS = 2_147_483_647;
/** Bitişten biraz sonra sorulur; RevenueCat'in sunucu saati de bitişi geçmiş olsun. */
const EXPIRY_MARGIN_MS = 3_000;

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const [realPremium, setIsPremium] = useState(false);
  const [premiumEndsAt, setPremiumEndsAt] = useState<number | null>(null);
  const [packages, setPackages] = useState<SubscriptionPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);

  const isPremium = realPremium;

  // RevenueCat hesap gerçeğidir; yanıt gelene kadar (ya da çevrimdışıyken) önbellekteki değer kullanılır.
  // Anahtarsız önizleme modunda simüle edilen Pro kalıcılaştırılmaz.
  const setPremium = useCallback((premium: boolean) => {
    setIsPremium(premium);
    if (!subscriptionRepository.configured) return;
    void storageSet(PREMIUM_CACHE_KEY, premium).catch(() => {});
    if (!premium) {
      setPremiumEndsAt(null);
      void storageRemove(PREMIUM_UNTIL_KEY).catch(() => {});
      return;
    }
    subscriptionRepository
      .premiumEndsAt()
      .then((end) => {
        setPremiumEndsAt(end);
        void (end === null ? storageRemove(PREMIUM_UNTIL_KEY) : storageSet(PREMIUM_UNTIL_KEY, end)).catch(() => {});
      })
      .catch(() => {});
  }, []);

  // Süreli Pro (hediye kodu): bitiş anında ve uygulama öne geldiğinde RevenueCat'e yeniden sorulur.
  // Uygulama o sırada açık kalsa bile Pro kapanır; ağ yoksa bitişi bilinen hak cihaz saatiyle kapanır.
  useEffect(() => {
    if (!realPremium || premiumEndsAt === null) return;
    const end = premiumEndsAt;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      subscriptionRepository
        .refresh()
        .then(setPremium)
        .catch(() => {
          if (Date.now() >= end) setPremium(false);
        });
    };
    const arm = () => {
      const delay = end - Date.now() + EXPIRY_MARGIN_MS;
      if (delay <= 0) check();
      else timer = setTimeout(arm, Math.min(delay, MAX_TIMEOUT_MS));
    };
    arm();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() >= end) check();
    });
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [realPremium, premiumEndsAt, setPremium]);

  // Deneme bitmeden önceki gün hatırlatması: açılışta ve Pro durumu her değiştiğinde yeniden kurulur
  // (iptal edilen ya da ücretliye dönen denemede kaldırılır).
  useEffect(() => {
    if (subscriptionRepository.configured) void syncTrialReminder(isPremium);
  }, [isPremium]);

  useEffect(() => {
    let alive = true;
    // RevenueCat önbellekten önce yanıt verirse önbellekteki eski değer onun üstüne yazılmaz.
    let answered = false;
    if (subscriptionRepository.configured) {
      Promise.all([storageGet<boolean>(PREMIUM_CACHE_KEY), storageGet<number>(PREMIUM_UNTIL_KEY)])
        .then(([cached, until]) => {
          if (!alive || answered || cached !== true) return;
          const ended = typeof until === 'number' && until <= Date.now();
          if (ended) return;
          setIsPremium(true);
          if (typeof until === 'number') setPremiumEndsAt(until);
        })
        .catch(() => {});
    }
    subscriptionRepository
      .isPremium()
      .then((premium) => {
        answered = true;
        if (alive) setPremium(premium);
      })
      .catch(() => {
        // Durum okunamazsa ücretsiz modda kalınır; değişiklik dinleyicisi sonra düzeltir.
      });
    const unsubscribe = subscriptionRepository.onPremiumChange(setPremium);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [setPremium]);

  const loadPackages = useCallback(async () => {
    setPackagesLoading(true);
    try {
      setPackages(await subscriptionRepository.getPackages());
    } finally {
      setPackagesLoading(false);
    }
  }, []);

  const purchase = useCallback(async (packageId: string) => {
    const premium = await subscriptionRepository.purchase(packageId);
    setPremium(premium);
    if (premium) {
      // Paket, deneme ve offering ile: fiyat / deneme deneylerini RevenueCat dışında da okuyabilmek için.
      const pkg = packages.find((p) => p.id === packageId);
      const props = { period: pkg?.period ?? 'unknown', offering: pkg?.offeringId ?? 'unknown' };
      analyticsDatasource.track({ name: 'pro_purchased', ...props, trial: Boolean(pkg?.trial) });
      if (pkg?.trial) analyticsDatasource.track({ name: 'trial_started', ...props });
    }
    return premium;
  }, [setPremium, packages]);

  const restore = useCallback(async () => {
    const premium = await subscriptionRepository.restore();
    setPremium(premium);
    if (premium) analyticsDatasource.track({ name: 'pro_restored' });
    return premium;
  }, [setPremium]);

  const managementUrl = useCallback(() => subscriptionRepository.managementUrl(), []);

  const openPaywall = useCallback((reason?: PaywallReason) => {
    analyticsDatasource.track({ name: 'paywall_viewed', reason: reason ?? 'direct' });
    router.push({ pathname: '/paywall', params: reason ? { reason } : {} });
  }, []);

  const simulatePremium = useCallback((premium: boolean) => {
    subscriptionRepository.simulatePremium(premium);
  }, []);

  const redeemCode = useCallback(async (code: string) => {
    const result = await promoCodeRepository.redeem(code);
    if (result.ok) {
      analyticsDatasource.track({ name: 'promo_redeemed', months: result.months, days: result.days });
      // Sunucu Pro'yu verdi; önbellek eski kalsa bile kullanıcı hemen Pro görür, sonra gerçek değer okunur.
      setPremium(true);
      void subscriptionRepository
        .refresh()
        .then((premium) => {
          if (premium) setPremium(true);
        })
        .catch(() => {});
    }
    return result;
  }, [setPremium]);

  const value = useMemo(
    () => ({
      isPremium,
      configured: subscriptionRepository.configured,
      canSimulate: subscriptionRepository.canSimulate,
      packages,
      packagesLoading,
      loadPackages,
      purchase,
      restore,
      managementUrl,
      openPaywall,
      simulatePremium,
      redeemCode,
    }),
    [
      isPremium,
      packages,
      packagesLoading,
      loadPackages,
      purchase,
      restore,
      managementUrl,
      openPaywall,
      simulatePremium,
      redeemCode,
    ],
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error('useSubscription must be used within SubscriptionProvider');
  }
  return ctx;
}
