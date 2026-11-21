import { storageGet, storageSet } from '@/src/core/storage/storage';

const KEY = 'altin_kasam_engagement_v1';

/** Kullanıcının uygulamayla etkileşimi; paywall ve puan isteme zamanlaması buna bakar. Cihazda kalır. */
export type EngagementState = {
  installAt: number;
  sessions: number;
  holdingsAdded: number;
  alarmsCreated: number;
  alarmsTriggered: number;
  softPaywalls: number;
  lastPaywallAt: number;
  reviewAsked: boolean;
  /** Kutlanmış en yüksek kasa kârı eşiği (%); aynı eşik iki kez kutlanmaz. */
  profitMilestone: number;
  /** Kutlanmış en yüksek hedef ilerleme eşiği (0…1) ve hangi hedef dönemine ait olduğu. */
  goalMilestone: number;
  goalMilestoneKey: string;
  /** Sert piyasa hareketinin son bildirildiği gün (YYYY-AA-GG); günde en çok bir kez. */
  bigMoveDay: string;
};

const fresh = (): EngagementState => ({
  installAt: Date.now(),
  sessions: 0,
  holdingsAdded: 0,
  alarmsCreated: 0,
  alarmsTriggered: 0,
  softPaywalls: 0,
  lastPaywallAt: 0,
  reviewAsked: false,
  profitMilestone: 0,
  goalMilestone: 0,
  goalMilestoneKey: '',
  bigMoveDay: '',
});

let cache: EngagementState | null = null;
let loading: Promise<EngagementState> | null = null;

async function load(): Promise<EngagementState> {
  if (cache) return cache;
  loading ??= storageGet<EngagementState>(KEY)
    .catch(() => null)
    .then((saved) => {
      cache = { ...fresh(), ...(saved ?? {}) };
      return cache;
    });
  return loading;
}

export const engagementDatasource = {
  get: load,
  async update(patch: (state: EngagementState) => Partial<EngagementState>): Promise<EngagementState> {
    const current = await load();
    cache = { ...current, ...patch(current) };
    void storageSet(KEY, cache).catch(() => {});
    return cache;
  },
};
