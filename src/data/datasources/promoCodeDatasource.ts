import { getInstallId } from '@/src/core/storage/installId';

/** Firebase `redeemCode` ucu; gizli değildir, kodları sunucu doğrular ve sınırlar. */
const REDEEM_URL =
  process.env.EXPO_PUBLIC_REDEEM_API_URL || 'https://us-central1-altin-kasam-628d2.cloudfunctions.net/redeemCode';
const TIMEOUT_MS = 20_000;

export type RedeemErrorReason =
  | 'invalid'
  | 'not_found'
  | 'inactive'
  | 'expired'
  | 'used_up'
  | 'already_used'
  | 'rate'
  | 'unavailable'
  | 'network'
  | 'server';

export type RedeemResult =
  | { ok: true; until: string; months: number; days: number }
  | { ok: false; reason: RedeemErrorReason };

const KNOWN: ReadonlySet<string> = new Set([
  'invalid',
  'not_found',
  'inactive',
  'expired',
  'used_up',
  'already_used',
  'rate',
  'server',
]);

export const promoCodeDatasource = {
  async redeem(code: string, appUserId: string): Promise<RedeemResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(REDEEM_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, appUserId, installId: await getInstallId() }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        until?: string;
        months?: number;
        days?: number;
      };
      if (res.ok && json.ok && typeof json.until === 'string') {
        return { ok: true, until: json.until, months: json.months ?? 0, days: json.days ?? 0 };
      }
      const reason = json.error && KNOWN.has(json.error) ? (json.error as RedeemErrorReason) : 'server';
      return { ok: false, reason };
    } catch {
      return { ok: false, reason: 'network' };
    } finally {
      clearTimeout(timeout);
    }
  },
};
