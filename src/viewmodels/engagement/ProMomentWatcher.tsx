import { engagementDatasource, type EngagementState } from '@/src/data/datasources/engagementDatasource';
import {
  BIG_MOVE_PERCENT,
  GOAL_MILESTONES,
  PROFIT_MILESTONES,
  type ValueMoment,
} from '@/src/data/datasources/promptsDatasource';
import { MetalSymbol } from '@/src/domain/enums';
import { useValueMoments } from '@/src/viewmodels/engagement/useValueMoments';
import { useGoalProgress } from '@/src/viewmodels/goal/useGoalProgress';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { usePortfolioViewModel } from '@/src/viewmodels/portfolio/PortfolioProvider';
import { useTour } from '@/src/viewmodels/tour/TourProvider';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

/** Yalnızca sekme ekranlarındayken araya girilir; bir akışın (ekleme, alarm, satın alma) ortası bölünmez. */
const CALM_ROUTES = ['/', '/portfolio', '/analytics', '/community'];
/** Fiyatlar oturduktan sonra bakılır; anlık sıçrama ya da yükleme ara değeri kutlanmaz. */
const SETTLE_MS = 4000;

const today = () => new Date().toISOString().slice(0, 10);

/** Eşik listesinde `value` değerine kadar geçilmiş en büyük eşik; hiçbiri geçilmediyse 0. */
const crossed = (list: readonly number[], value: number) => list.filter((m) => value >= m).pop() ?? 0;

/**
 * Kullanıcının kendini "kazanan" hissettiği anları izler: kasa kârı yeni bir eşiği geçer, birikim
 * hedefi yarıya gelir ya da tamamlanır, gram altında sert günlük hareket olur. Her eşik bir kez
 * kutlanır; paywall'un gösterilip gösterilmeyeceğine `decideAtMoment` kuralları karar verir.
 * Görsel çizmez; kök düzende bir kez bulunur.
 */
export function ProMomentWatcher() {
  const pathname = usePathname();
  const { active: touring } = useTour();
  const { snapshot, state } = usePortfolioViewModel();
  const { goldRates, quotes, currency } = useMarketViewModel();
  const goal = useGoalProgress();
  const { reach } = useValueMoments();
  const busy = useRef(false);

  const calm = CALM_ROUTES.includes(pathname) && !touring;
  // TRY dışındaki görünümlerde kâr yüzdesi kura göre oynar; kutlama TL kasaya göre yapılır.
  // Ham değerler her fiyat güncellemesinde değişir; efekt yalnızca geçilen eşik değişince yeniden kurulur.
  const profitLevel =
    state === 'ready' && snapshot && currency === 'TRY' && snapshot.totalCost > 0 && snapshot.holdings.length
      ? crossed(PROFIT_MILESTONES, snapshot.pnlPercent)
      : 0;
  const goalLevel = goal ? crossed(GOAL_MILESTONES, goal.ratio) : 0;
  const goalKey = goal ? `${goal.goal.createdAt}|${goal.periodStart}` : '';
  const gramChange =
    goldRates.find((r) => r.assetId === 'gram-24')?.changePercent ??
    quotes.find((q) => q.symbol === MetalSymbol.XAU)?.changePercent ??
    null;
  const bigMove = gramChange !== null && Math.abs(gramChange) >= BIG_MOVE_PERCENT;

  useEffect(() => {
    if (!calm) return;
    const timer = setTimeout(() => {
      if (busy.current) return;
      busy.current = true;
      void (async () => {
        try {
          const s = await engagementDatasource.get();
          let moment: ValueMoment | null = null;
          const patch: Partial<EngagementState> = {};

          if (profitLevel > s.profitMilestone) {
            patch.profitMilestone = profitLevel;
            moment = 'vault_profit';
          }

          if (goalKey) {
            const prev = s.goalMilestoneKey === goalKey ? s.goalMilestone : 0;
            if (s.goalMilestoneKey !== goalKey) {
              patch.goalMilestoneKey = goalKey;
              patch.goalMilestone = 0;
            }
            if (goalLevel > prev) {
              patch.goalMilestone = goalLevel;
              moment ??= 'goal_milestone';
            }
          }

          // Sert hareket yalnızca piyasa ekranında anlamlı: kullanıcı o an fiyata bakıyor.
          const day = today();
          if (pathname === '/' && bigMove && s.bigMoveDay !== day) {
            patch.bigMoveDay = day;
            moment ??= 'big_move';
          }

          if (Object.keys(patch).length) await engagementDatasource.update(() => patch);
          // Aynı anda birden çok eşik geçilse de tek bir an kutlanır; diğerleri kaydedilip sessiz kalır.
          if (moment) await reach(moment);
        } finally {
          busy.current = false;
        }
      })();
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [calm, pathname, profitLevel, goalLevel, goalKey, bigMove, reach]);

  return null;
}
