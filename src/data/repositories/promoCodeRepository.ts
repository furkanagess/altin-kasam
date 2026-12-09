import { promoCodeDatasource, type RedeemResult } from '@/src/data/datasources/promoCodeDatasource';
import { subscriptionRepository } from '@/src/data/repositories/subscriptionRepository';

/** Kod girişte boşluk/küçük harfle yazılabilir; sunucu da aynı biçime çevirir. */
export function normalizePromoCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export const PROMO_CODE_RE = /^[A-Z0-9-]{4,32}$/;

export const promoCodeRepository = {
  /** Satın alma (RevenueCat) yapılandırılmadıysa kod kullanılamaz; Pro RevenueCat üzerinden verilir. */
  get available(): boolean {
    return subscriptionRepository.configured;
  },

  async redeem(raw: string): Promise<RedeemResult> {
    const code = normalizePromoCode(raw);
    if (!PROMO_CODE_RE.test(code)) return { ok: false, reason: 'invalid' };
    const appUserId = await subscriptionRepository.appUserId().catch(() => null);
    if (!appUserId) return { ok: false, reason: 'unavailable' };
    return promoCodeDatasource.redeem(code, appUserId);
  },
};
