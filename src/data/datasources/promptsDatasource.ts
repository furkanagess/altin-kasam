import { engagementDatasource } from '@/src/data/datasources/engagementDatasource';

/** Kullanıcının değer gördüğü anlar. Yalnızca bu anlarda paywall ya da puan isteği düşünülür. */
export type ValueMoment =
  | 'holding_added'
  | 'alarm_created'
  | 'alarm_triggered'
  /** Kasa kârı yeni bir eşiği (`PROFIT_MILESTONES`) geçti. */
  | 'vault_profit'
  /** Birikim hedefi yarıya geldi ya da tamamlandı. */
  | 'goal_milestone'
  /** Kasa görseli (tutarsız) paylaşıldı: kullanıcı kasasıyla gurur duyuyor. */
  | 'vault_shared'
  /** Gram altında günlük sert hareket; kullanıcı "şimdi ne olacak?" diye bakıyor. */
  | 'big_move';

/** Kutlanan kasa kârı eşikleri (%). */
export const PROFIT_MILESTONES = [5, 10, 20, 35, 50, 75, 100] as const;
/** Kutlanan hedef ilerleme eşikleri (0…1). */
export const GOAL_MILESTONES = [0.5, 1] as const;
/** Gram altında bu kadar (%) ve üzeri günlük değişim sert hareket sayılır. */
export const BIG_MOVE_PERCENT = 2;
export type PromptDecision = 'paywall' | 'review' | null;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Kurallar tek yerde: ayar değiştirmek için yalnızca bu sabitleri değiştir. */
export const PROMPT_RULES = {
  /** İlk oturumlarda hiçbir şey istenmez: önce değer görülsün. */
  minSessions: 3,
  minInstallAgeDays: 2,
  /** Pro tanıtımı: en çok bu kadar kez ve iki gösterim arasında en az bu kadar gün. */
  maxSoftPaywalls: 5,
  paywallCooldownDays: 7,
  /** Puan isteği, son paywall'dan bu kadar gün sonra. */
  reviewAfterPaywallDays: 1,
  /** Puan için "değer" eşiği: bu kadar varlık eklenmiş olmalı (alarm tetiklenince eşik aranmaz). */
  reviewMinHoldings: 3,
  /** Pro tanıtımı için ilk değer işareti. */
  paywallMinHoldings: 2,
} as const;

/**
 * Bir değer anı gerçekleşince ne yapılacağını söyler. Aynı anda hem paywall hem puan istenmez;
 * puan (olumlu an) önceliklidir. Premium kullanıcıya paywall gösterilmez.
 */
export async function decideAtMoment(moment: ValueMoment, isPremium: boolean): Promise<PromptDecision> {
  const now = Date.now();
  const state = await engagementDatasource.update((s) => ({
    holdingsAdded: s.holdingsAdded + (moment === 'holding_added' ? 1 : 0),
    alarmsCreated: s.alarmsCreated + (moment === 'alarm_created' ? 1 : 0),
    alarmsTriggered: s.alarmsTriggered + (moment === 'alarm_triggered' ? 1 : 0),
  }));

  const ageDays = (now - state.installAt) / DAY_MS;
  const settled = state.sessions >= PROMPT_RULES.minSessions && ageDays >= PROMPT_RULES.minInstallAgeDays;
  if (!settled) return null;

  const sinceLastPaywallDays = (now - state.lastPaywallAt) / DAY_MS;

  const reviewMoment =
    moment === 'alarm_triggered' ||
    moment === 'vault_profit' ||
    moment === 'goal_milestone' ||
    (moment === 'holding_added' && state.holdingsAdded >= PROMPT_RULES.reviewMinHoldings);
  if (!state.reviewAsked && reviewMoment && sinceLastPaywallDays >= PROMPT_RULES.reviewAfterPaywallDays) {
    return 'review';
  }

  // Alarmın çaldığı, kasanın kâra geçtiği, hedefin yaklaştığı anlar en yüksek niyet anlarıdır:
  // kullanıcı uygulamanın işe yaradığını o an hisseder.
  const paywallMoment =
    moment === 'alarm_created' ||
    moment === 'alarm_triggered' ||
    moment === 'vault_profit' ||
    moment === 'goal_milestone' ||
    moment === 'vault_shared' ||
    moment === 'big_move' ||
    (moment === 'holding_added' && state.holdingsAdded >= PROMPT_RULES.paywallMinHoldings);
  if (
    !isPremium &&
    paywallMoment &&
    state.softPaywalls < PROMPT_RULES.maxSoftPaywalls &&
    sinceLastPaywallDays >= PROMPT_RULES.paywallCooldownDays
  ) {
    await engagementDatasource.update((s) => ({ softPaywalls: s.softPaywalls + 1, lastPaywallAt: now }));
    return 'paywall';
  }
  return null;
}
