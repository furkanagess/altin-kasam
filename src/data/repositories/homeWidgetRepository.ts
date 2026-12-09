import type { Currency } from '@/src/core/constants/app';
import {
  DEFAULT_HOME_WIDGET_OPTION_ID,
  getHomeWidgetOption,
  SILVER_WIDGET_OPTION_ID,
} from '@/src/core/constants/homeWidget';
import { getGoldAsset } from '@/src/core/constants/goldAssets';
import { storageGet, storageSet } from '@/src/core/storage/storage';
import { homeWidgetDatasource } from '@/src/data/datasources/homeWidgetDatasource';
import { portfolioRepository } from '@/src/data/repositories/portfolioRepository';
import { MetalSymbol } from '@/src/domain/enums';
import type {
  GoldRate,
  HomeWidgetProps,
  MetalQuote,
  PortfolioSnapshot,
  VaultWidgetGroup,
  VaultWidgetProps,
} from '@/src/domain/models';
import { formatMoney, formatMoneyWhole, formatPercent } from '@/src/utils/format';

const SELECTION_KEY = 'altin_kasam_home_widget_v1';
const VAULT_HIDDEN_KEY = 'altin_kasam_vault_widget_hidden_v1';

/** Kasa widget'ında gizlenen tutarların yerine geçen metin. */
export const HIDDEN_AMOUNT = '••••';
/** Orta boy kasa widget'ında gösterilen en fazla dağılım satırı (fazlası "Diğer"de toplanır). */
const VAULT_GROUP_LIMIT = 4;
/** Widget'ta dar alana sığan kısa tür adları. */
const VAULT_GROUP_LABELS: Record<string, string> = {
  gram: 'Gram',
  ziynet: 'Ziynet',
  bilezik: 'Bilezik',
  metal: 'Metal',
  cash: 'Nakit',
};

const timeFormatter = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });

type MarketView = { quotes: MetalQuote[]; goldRates: GoldRate[]; currency: Currency };

/** "Gram Altın (24 ayar)" → "GRAM ALTIN" + "24 ayar · Alış"; parantezsiz ziynette ayar varlıktan gelir. */
function widgetTitle(optionId: string, label: string): { title: string; subtitle: string } {
  const match = /^(.*?)\s*\((.+)\)$/.exec(label);
  const karat = getGoldAsset(optionId)?.karat;
  const detail = match?.[2] ?? (karat ? `${karat} ayar` : '');
  // Widget çalışma ortamında Türkçe büyük harf kuralı garanti değil ("i" → "İ"); burada çevrilir.
  const title = (match?.[1] ?? label).toLocaleUpperCase('tr-TR');
  return { title, subtitle: [detail, 'Alış'].filter(Boolean).join(' · ') };
}

function percentText(value: number): string {
  return formatPercent(Math.abs(value)).replace('+', '');
}

function changeText(changePercent: number): string {
  return `${changePercent >= 0 ? '▲' : '▼'} ${percentText(changePercent)}`;
}

function shareText(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Değere göre sıralı dağılım; sınırı aşan küçük türler "Diğer" satırında birleşir. */
function vaultGroups(snapshot: PortfolioSnapshot): VaultWidgetGroup[] {
  const groups = portfolioRepository
    .breakdown(snapshot)
    .groups.filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value);
  const shown = groups.length > VAULT_GROUP_LIMIT ? groups.slice(0, VAULT_GROUP_LIMIT - 1) : groups;
  const rows = shown.map((g) => ({
    label: VAULT_GROUP_LABELS[g.id] ?? g.label,
    share: g.share,
    shareText: shareText(g.share),
  }));
  if (shown.length < groups.length) {
    const rest = groups.slice(shown.length).reduce((sum, g) => sum + g.share, 0);
    rows.push({ label: 'Diğer', share: rest, shareText: shareText(rest) });
  }
  return rows;
}

const TREND_POINTS = 16;
/** Bu yüzdelik değişimde grafik tam eğime ulaşır; daha büyük hareketler aynı eğimde kalır. */
const TREND_FULL_SLOPE_PERCENT = 2;

/**
 * Widget arka planındaki soluk grafik: yüzdelik değişime göre yükselen ya da düşen, hafif dalgalı
 * bir çizgi; widget'ı köşeden köşeye çaprazlama kaplar. Aynı yüzde her zaman aynı şekli verir; widget gereksiz yere yenilenmez.
 */
export function trendShape(changePercent: number): number[] {
  const raw = Number.isFinite(changePercent) ? changePercent / TREND_FULL_SLOPE_PERCENT : 0;
  const magnitude = Math.min(1, Math.max(0.65, Math.abs(raw)));
  const slope = (raw < 0 ? -1 : 1) * magnitude;
  return Array.from({ length: TREND_POINTS }, (_, i) => {
    const t = i / (TREND_POINTS - 1);
    const wave = Math.sin(t * Math.PI * 3.2) * 0.045 + Math.sin(t * Math.PI * 7.4 + 1) * 0.025;
    const y = 0.5 + slope * 0.42 * (t * 2 - 1) + wave;
    return Math.round(Math.min(0.97, Math.max(0.03, y)) * 1000) / 1000;
  });
}

export class HomeWidgetRepository {
  private lastSent: string | null = null;
  private lastVaultSent: string | null = null;

  isAvailable(): boolean {
    return homeWidgetDatasource.isAvailable();
  }

  async getSelectedOptionId(): Promise<string> {
    const id = await storageGet<string>(SELECTION_KEY);
    return id && getHomeWidgetOption(id) ? id : DEFAULT_HOME_WIDGET_OPTION_ID;
  }

  async setSelectedOptionId(id: string): Promise<void> {
    await storageSet(SELECTION_KEY, id);
  }

  /** Ücretsiz planda widget her zaman varsayılan birimi (gram altın) gösterir; seçim Pro'dur. */
  effectiveOptionId(optionId: string, isPremium: boolean): string {
    return isPremium ? optionId : DEFAULT_HOME_WIDGET_OPTION_ID;
  }

  /** Fiyat yoksa (ilk yükleme) `null`; widget eski verisini korur. */
  buildProps(optionId: string, market: MarketView, isPremium: boolean, now = new Date()): HomeWidgetProps | null {
    const id = this.effectiveOptionId(optionId, isPremium);
    const option = getHomeWidgetOption(id) ?? getHomeWidgetOption(DEFAULT_HOME_WIDGET_OPTION_ID)!;
    const metal = option.metal === MetalSymbol.XAG ? 'silver' : 'gold';
    const { title, subtitle } = widgetTitle(option.id, option.label);

    const price =
      option.id === SILVER_WIDGET_OPTION_ID
        ? market.quotes.find((q) => q.symbol === MetalSymbol.XAG)
        : market.goldRates.find((r) => r.assetId === option.id);
    if (!price) return null;

    return {
      locked: false,
      free: !isPremium,
      metal,
      title,
      subtitle,
      price: formatMoney(price.bid, market.currency),
      change: changeText(price.changePercent),
      up: price.changePercent >= 0,
      trend: trendShape(price.changePercent),
      updatedAt: timeFormatter.format(now),
      url: 'altinkasam:///',
    };
  }

  /** Aynı içerik tekrar gönderilmez; widget güncellemeleri sistem bütçesinden yer. */
  push(props: HomeWidgetProps): void {
    const { updatedAt: _updatedAt, ...content } = props;
    const key = JSON.stringify(content);
    if (key === this.lastSent) return;
    this.lastSent = key;
    homeWidgetDatasource.update(props);
  }

  async getVaultHidden(): Promise<boolean> {
    return (await storageGet<boolean>(VAULT_HIDDEN_KEY)) === true;
  }

  async setVaultHidden(hidden: boolean): Promise<void> {
    await storageSet(VAULT_HIDDEN_KEY, hidden);
  }

  /**
   * Kasa widget'ının görüntüsü. Kasa henüz yüklenmediyse `null` (widget eski verisini korur);
   * varlık yoksa boş durum. Gizli modda TL tutarları yerine "••••" gider, yüzdeler kalır.
   */
  buildVaultProps(
    snapshot: PortfolioSnapshot | null,
    hidden: boolean,
    isPremium: boolean,
    now = new Date(),
  ): VaultWidgetProps | null {
    if (!snapshot) return null;
    const base = {
      free: !isPremium,
      hidden,
      updatedAt: timeFormatter.format(now),
      url: 'altinkasam:///portfolio',
    };
    if (!snapshot.holdings.length || snapshot.totalValue <= 0) {
      return {
        ...base,
        state: 'empty',
        total: '',
        day: '',
        dayUp: true,
        pnl: '',
        pnlUp: true,
        groups: [],
      };
    }
    // Widget dar: tutarlar kuruşsuz gösterilir.
    const money = (value: number) => formatMoneyWhole(Math.abs(value), snapshot.currency);
    const dayUp = snapshot.dayPnl >= 0;
    const pnlUp = snapshot.pnl >= 0;
    const dayPercent = percentText(snapshot.dayPnlPercent);
    const pnlPercent = percentText(snapshot.pnlPercent);
    const pnlLabel = pnlUp ? 'Kâr' : 'Zarar';
    return {
      ...base,
      state: 'ready',
      total: hidden ? HIDDEN_AMOUNT : money(snapshot.totalValue),
      day: `${dayUp ? '▲' : '▼'} ${hidden ? dayPercent : `${money(snapshot.dayPnl)} · ${dayPercent}`}`,
      dayUp,
      pnl: hidden ? `${pnlLabel} ${pnlPercent}` : `${pnlLabel} ${money(snapshot.pnl)} · ${pnlPercent}`,
      pnlUp,
      groups: vaultGroups(snapshot),
    };
  }

  /** Aynı içerik tekrar gönderilmez. */
  pushVault(props: VaultWidgetProps): void {
    const { updatedAt: _updatedAt, ...content } = props;
    const key = JSON.stringify(content);
    if (key === this.lastVaultSent) return;
    this.lastVaultSent = key;
    homeWidgetDatasource.updateVault(props);
  }
}

export const homeWidgetRepository = new HomeWidgetRepository();
