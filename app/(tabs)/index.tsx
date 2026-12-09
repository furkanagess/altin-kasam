import { useAdColumn, useBreakpoint } from '@/src/core/theme/web';
import { WebAdSlot } from '@/src/widgets/organisms/WebAdSlot';
import { pageMetadata } from '@/src/core/web/seo';
import type { GenerateMetadataFunction } from 'expo-router/server';
import { useWebElementWidth } from '@/src/core/hooks/useWebElementWidth';
import {
  type ChartUnit,
  type Currency,
  type Timeframe,
} from '@/src/core/constants/app';
import { GOLD_ASSETS, goldAssetRowText } from '@/src/core/constants/goldAssets';
import { makeStyles, paddings } from '@/src/core/theme';
import { BRENT, MetalSymbol } from '@/src/domain/enums';
import type { CandlePoint } from '@/src/domain/models';
import {
  CHART_SYMBOLS,
  useMarketChart,
  useMarketViewModel,
  type ChartSymbol,
} from '@/src/viewmodels/market/MarketProvider';
import { useBrentCurrencySwitcher, useChartCurrencySwitcher } from '@/src/viewmodels/market/useCurrencySwitcher';
import { useMarketTicker } from '@/src/viewmodels/market/useMarketTicker';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { GoldAssetIcon } from '@/src/widgets/atoms/GoldAssetIcon';
import { DollarIcon, DxyIcon, GoldSilverRatioIcon, MetalIcon, OilIcon } from '@/src/widgets/atoms/MetalIcon';
import { AlarmButton } from '@/src/widgets/molecules/AlarmButton';
import { FullscreenButton } from '@/src/widgets/molecules/FullscreenButton';
import { MARKET_ALARM_ASSET, METAL_ALARM_ASSET, OUNCE_ALARM_ASSET, RATIO_ALARM_ID } from '@/src/core/constants/alarmAssets';
import { formatMoney, formatNumber } from '@/src/utils/format';
import { useGoldSilverRatioChart } from '@/src/viewmodels/market/useGoldSilverRatioChart';
import { useDollarChart } from '@/src/viewmodels/market/useDollarChart';
import type { DollarChartId } from '@/src/data/datasources/dollarHistoryDatasource';
import { GoldSilverRatioCard } from '@/src/widgets/organisms/GoldSilverRatioCard';
import { Screen } from '@/src/widgets/atoms/Screen';
import { TourTarget } from '@/src/widgets/atoms/TourTarget';
import { CurrencySwitcher } from '@/src/widgets/molecules/CurrencySwitcher';
import { EmptyState } from '@/src/widgets/molecules/EmptyState';
import { ExpandablePriceRow } from '@/src/widgets/molecules/ExpandablePriceRow';
import { WideColumns } from '@/src/widgets/molecules/WideColumns';
import { SectionHeader } from '@/src/widgets/molecules/SectionHeader';
import { AssetSwitcher, type AssetSwitcherItem } from '@/src/widgets/molecules/AssetSwitcher';
import { UnitSwitcher } from '@/src/widgets/molecules/UnitSwitcher';
import { MarketTicker } from '@/src/widgets/organisms/MarketTicker';
import { InfoSheet } from '@/src/widgets/organisms/InfoSheet';
import { InfoButton } from '@/src/widgets/molecules/InfoButton';
import { MARKET_INFO, type MarketInfoId } from '@/src/core/constants/marketInfo';
import { PriceChart } from '@/src/widgets/organisms/PriceChart';
import { useNetworkStatus } from '@/src/viewmodels/network/useNetworkStatus';
import { router, useLocalSearchParams } from 'expo-router';
import React, {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  ScrollView as RNScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

const EMPTY_POINTS: CandlePoint[] = [];
/** `ExpandablePriceRow` ikon alanının genişliği. */
const ROW_ICON_WIDTH = 40;
/** Satırlar memo'lu; sabit ikon öğeleri fiyat tiklerinde değişmeyen satırların çizimini atlatır. */
const GOLD_ICONS: Record<string, ReactNode> = Object.fromEntries(
  GOLD_ASSETS.map((asset) => [
    asset.id,
    <GoldAssetIcon key={asset.id} asset={asset} size={27} maxWidth={ROW_ICON_WIDTH} />,
  ]),
);

const GOLD_ROW_TEXT = Object.fromEntries(GOLD_ASSETS.map((asset) => [asset.id, goldAssetRowText(asset)]));

type ChartPageProps = {
  symbol: ChartSymbol;
  width: number;
  points: CandlePoint[] | undefined;
  loading: boolean;
  livePrice: number | undefined;
  /** Gösterilen fiyatın (gram ya da ons) en son değiştiği an; fiyatın altında saat olarak. */
  updatedAt: number | undefined;
  currency: Currency;
  unit: ChartUnit;
  onUnitChange: (unit: ChartUnit) => void;
  timeframe: Timeframe;
  timeframes: readonly Timeframe[];
  lockedTimeframes: readonly Timeframe[];
  onTimeframeChange: (tf: Timeframe) => void;
  onLockedTimeframe: () => void;
  currencySwitcher: ReturnType<typeof useChartCurrencySwitcher>;
  /** Grafik çizim yüksekliği; masaüstünde daha büyük. */
  chartHeight?: number;
};

/** Yalnızca kendi metalinin verisi değişince çizilir; diğer sayfanın yüklemesi ve kaydırma etkilemez. */
const ChartPage = memo(function ChartPage({
  symbol,
  width,
  points,
  loading,
  livePrice,
  updatedAt,
  currency,
  unit,
  onUnitChange,
  timeframe,
  timeframes,
  lockedTimeframes,
  onTimeframeChange,
  onLockedTimeframe,
  currencySwitcher,
  chartHeight,
}: ChartPageProps) {
  const styles = useStyles();
  const isBrent = symbol === BRENT;
  // Brent'te ons ve metal detayı yoktur; fiyat son grafik noktasıdır, alarmı varil fiyatına (USD) kurulur.
  const alarmAssetId = isBrent ? MARKET_ALARM_ASSET.brent : (unit === 'ounce' ? OUNCE_ALARM_ASSET : METAL_ALARM_ASSET)[symbol];
  return (
    <View style={[styles.page, { width }]}>
      <PriceChart
        // Brent'in canlı kalem saati yok; metallerde birimin kendi son güncelleme saati gösterilir.
        hideTimestamp={isBrent || !updatedAt}
        timestamp={updatedAt}
        // Grafik alanı sayfanın tam genişliğidir (`plotBare` kenar boşluğunu geri alır).
        plotWidth={width}
        height={chartHeight}
        points={points ?? EMPTY_POINTS}
        currency={currency}
        livePrice={livePrice}
        timeframe={timeframe}
        timeframes={timeframes}
        onTimeframeChange={onTimeframeChange}
        lockedTimeframes={lockedTimeframes}
        onLockedTimeframe={onLockedTimeframe}
        loading={loading}
        headerLeft={symbol === BRENT ? <OilIcon /> : <MetalIcon symbol={symbol} />}
        headerRight={
          <View style={styles.chartActions}>
            <CurrencySwitcher {...currencySwitcher} compact />
            {/* Gramda gram fiyatına, onsta ons (USD) fiyatına alarm kurulur. */}
            {alarmAssetId ? (
              <AlarmButton
                assetId={alarmAssetId}
                onPress={() => openAlarm(alarmAssetId)}
                accessibilityLabel={`${PAGE_NAMES[symbol]}${unit === 'ounce' && !isBrent ? ' onsu' : ''} için fiyat alarmı`}
              />
            ) : null}
            {isBrent ? null : (
              <FullscreenButton
                onPress={() => router.push({ pathname: '/metal/[symbol]', params: { symbol } })}
                accessibilityLabel={`${PAGE_NAMES[symbol]} detayı`}
              />
            )}
          </View>
        }
        // Brent varil fiyatıdır; gram/ons ayrımı olmadığı için birim seçici gösterilmez.
        headerBottom={isBrent ? undefined : <UnitSwitcher value={unit} onChange={onUnitChange} />}
        flashOnLiveChange
        flashKey={`${currency}-${unit}`}
        bare
      />
    </View>
  );
});

const openAddHolding = (assetId: string) => router.push({ pathname: '/add-holding', params: { assetId } });
const openAlarm = (assetId: string) => router.push({ pathname: '/alarm', params: { assetId } });
const openDetail = (id: string) => router.push({ pathname: '/gold/[id]', params: { id } });

const PAGE_NAMES: Record<ChartSymbol, string> = {
  [BRENT]: 'Brent Petrol',
  [MetalSymbol.XAU]: 'Altın',
  [MetalSymbol.XAG]: 'Gümüş',
};

/** Grafik sekmesinin son sayfası: altın/gümüş rasyosu (Analiz ekranından taşındı). */
const RATIO_PAGE = 'ratio';
/** Dolar grafikleri metallerden sonra gelir; kendi periyotlarıyla, sayfa açılınca yüklenir. */
const DOLLAR_PAGES = ['usdtry', 'dxy'] as const satisfies readonly DollarChartId[];
type ChartPageId = ChartSymbol | DollarChartId | typeof RATIO_PAGE;
const PAGE_IDS: readonly ChartPageId[] = [MetalSymbol.XAU, MetalSymbol.XAG, ...DOLLAR_PAGES, BRENT, RATIO_PAGE];
/** Seri yükleyen, ilk kez yaklaşılınca çizilen sayfalar (açılışta fazladan istek yapılmasın). */
const LAZY_PAGES: readonly ChartPageId[] = [...DOLLAR_PAGES, RATIO_PAGE];
const isChartSymbol = (id: ChartPageId): id is ChartSymbol => (CHART_SYMBOLS as readonly string[]).includes(id);
const isDollarPage = (id: ChartPageId): id is DollarChartId => (DOLLAR_PAGES as readonly string[]).includes(id);

const SWITCHER_ICON = 24;
/** Seçici çipleri: kısa ad ve simge; ekran okuyucu tam adı okur. */
const CHART_TABS: Record<ChartPageId, AssetSwitcherItem<ChartPageId>> = {
  [MetalSymbol.XAU]: { id: MetalSymbol.XAU, label: 'Altın', icon: <MetalIcon symbol={MetalSymbol.XAU} size={SWITCHER_ICON} /> },
  [MetalSymbol.XAG]: { id: MetalSymbol.XAG, label: 'Gümüş', icon: <MetalIcon symbol={MetalSymbol.XAG} size={SWITCHER_ICON} /> },
  usdtry: { id: 'usdtry', label: 'Dolar', accessibilityLabel: 'Dolar/TL', icon: <DollarIcon size={SWITCHER_ICON} /> },
  dxy: { id: 'dxy', label: 'DXY', accessibilityLabel: 'Dolar endeksi', icon: <DxyIcon size={SWITCHER_ICON} /> },
  [BRENT]: { id: BRENT, label: 'Petrol', accessibilityLabel: 'Brent petrol', icon: <OilIcon size={SWITCHER_ICON} /> },
  [RATIO_PAGE]: {
    id: RATIO_PAGE,
    label: 'Rasyo',
    accessibilityLabel: 'Altın/Gümüş rasyosu',
    icon: <GoldSilverRatioIcon size={SWITCHER_ICON} />,
  },
};
const SWITCHER_ITEMS = PAGE_IDS.map((id) => CHART_TABS[id]);

const DOLLAR_PAGE_INFO = {
  usdtry: { info: 'usdtry', infoLabel: 'Dolar neden önemli?', format: (v: number) => formatMoney(v, 'TRY') },
  dxy: { info: 'dxy', infoLabel: 'Dolar endeksi (DXY) nedir?', format: formatNumber },
} as const satisfies Record<DollarChartId, { info: MarketInfoId; infoLabel: string; format: (v: number) => string }>;

type DollarChartPageProps = {
  id: DollarChartId;
  width: number;
  chartHeight?: number;
  onLockedTimeframe: () => void;
  onInfo: (id: MarketInfoId) => void;
};

/** Dolar (USD/TL) ya da DXY sayfası: birim ve para birimi seçicisi yoktur; ⓘ ile kısa açıklama ve alarm. */
const DollarChartPage = memo(function DollarChartPage({ id, width, chartHeight, onLockedTimeframe, onInfo }: DollarChartPageProps) {
  const styles = useStyles();
  const chart = useDollarChart(id, '1W');
  const meta = DOLLAR_PAGE_INFO[id];
  return (
    <View style={[styles.page, { width }]}>
      <PriceChart
        hideTimestamp={!chart.updatedAt}
        timestamp={chart.updatedAt}
        timestampFromMarket={id === 'usdtry'}
        plotWidth={width}
        height={chartHeight}
        points={chart.points}
        currency={id === 'usdtry' ? 'TRY' : 'USD'}
        livePrice={chart.live}
        formatValue={meta.format}
        timeframe={chart.timeframe}
        timeframes={chart.timeframes}
        onTimeframeChange={chart.setTimeframe}
        lockedTimeframes={chart.lockedTimeframes}
        onLockedTimeframe={onLockedTimeframe}
        loading={chart.loading}
        headerLeft={id === 'dxy' ? <DxyIcon /> : <DollarIcon />}
        headerRight={
          <View style={styles.chartActions}>
            <InfoButton label={meta.infoLabel} onPress={() => onInfo(meta.info)} />
            <AlarmButton
              assetId={MARKET_ALARM_ASSET[id]}
              onPress={() => openAlarm(MARKET_ALARM_ASSET[id])}
              accessibilityLabel={`${id === 'dxy' ? 'Dolar endeksi' : 'Dolar'} için alarm`}
            />
          </View>
        }
        bare
      />
    </View>
  );
});

type RatioChartPageProps = {
  width: number;
  chartHeight?: number;
  onLockedTimeframe: () => void;
  onInfo: () => void;
};

/** Altın/gümüş rasyosu sayfası; serisi yalnızca sayfa ilk açıldığında çekilir. */
const RatioChartPage = memo(function RatioChartPage({ width, chartHeight, onLockedTimeframe, onInfo }: RatioChartPageProps) {
  const styles = useStyles();
  const ratioChart = useGoldSilverRatioChart('1W');
  return (
    <View style={[styles.page, { width }]}>
      <PriceChart
        hideTimestamp={!ratioChart.updatedAt}
        timestamp={ratioChart.updatedAt}
        plotWidth={width}
        height={chartHeight}
        points={ratioChart.points}
        currency="USD"
        livePrice={ratioChart.ratio}
        formatValue={formatNumber}
        timeframe={ratioChart.timeframe}
        timeframes={ratioChart.timeframes}
        onTimeframeChange={ratioChart.setTimeframe}
        lockedTimeframes={ratioChart.lockedTimeframes}
        onLockedTimeframe={onLockedTimeframe}
        loading={ratioChart.loading}
        headerLeft={<GoldSilverRatioIcon />}
        headerRight={
          <View style={styles.chartActions}>
            <InfoButton label="Altın/Gümüş rasyosu nedir?" onPress={onInfo} />
            <AlarmButton
              assetId={RATIO_ALARM_ID}
              onPress={() => openAlarm(RATIO_ALARM_ID)}
              accessibilityLabel="Altın/Gümüş rasyosu için alarm"
            />
          </View>
        }
        bare
      />
    </View>
  );
});

/** Metal grafikleri yan yana sayfalardır; hepsinin verisi hazır tutulur. */
function MarketChartSection({ onInfo }: { onInfo: (id: MarketInfoId) => void }) {
  const styles = useStyles();
  const { displayQuotes, displayOunceQuotes, timeframes, lockedTimeframes } = useMarketViewModel();
  const { timeframe, setTimeframe, unit, setUnit, chartCurrency, brentCurrency, charts, chartLoading } = useMarketChart();
  const currencySwitcher = useChartCurrencySwitcher();
  const brentSwitcher = useBrentCurrencySwitcher();
  const { openPaywall } = useSubscription();
  const onLockedTimeframe = useCallback(() => openPaywall('timeframe'), [openPaywall]);
  // Masaüstünde grafik alanı daha büyük; telefonda bugünkü yükseklik (200).
  const chartHeight = useBreakpoint() === 'expanded' ? 360 : undefined;

  const pagerRef = useRef<ComponentRef<typeof RNScrollView>>(null);
  const [pageWidth, setPageWidth] = useState(0);
  const [page, setPage] = useState(0);
  const pageRef = useRef(0);
  // Dolar ve rasyo sayfaları ilk kez yaklaşılana kadar çizilmez (açılışta fazladan geçmiş isteği yapılmasın).
  const [mountedPages, setMountedPages] = useState<ReadonlySet<ChartPageId>>(() => new Set());
  const mountPage = useCallback((id: ChartPageId | undefined) => {
    if (!id || !LAZY_PAGES.includes(id)) return;
    setMountedPages((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  const onRatioInfo = useCallback(() => onInfo('goldSilverRatio'), [onInfo]);
  // Sayfa genişliği; web'de ayrıca doğrudan tarayıcıdan izlenir, çünkü react-native-web `onLayout`'u
  // pencere boyutu değişince birkaç saniye gecikebiliyor (o arada sayfalar yan yana taşıyordu).
  const pagerWrapRef = useRef<ComponentRef<typeof View>>(null);
  const onPageWidth = useCallback((width: number) => {
    setPageWidth((current) => (current === width ? current : width));
    pagerRef.current?.scrollTo({ x: pageRef.current * width, animated: false });
  }, []);
  useWebElementWidth(pagerWrapRef, onPageWidth);

  // Seçili sekme sayfa yerine oturunca güncellenir; kaydırma sırasında yeniden çizim olmaz.
  const settle = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!pageWidth) return;
      const x = e.nativeEvent.contentOffset.x;
      // Kaydırırken yaklaşılan sayfa çizilmeye başlar (boş görünmesin).
      mountPage(PAGE_IDS[Math.floor(x / pageWidth) + 1]);
      mountPage(PAGE_IDS[Math.ceil(x / pageWidth)]);
      const index = Math.round(x / pageWidth);
      if (Math.abs(x - index * pageWidth) > 1) return;
      const next = Math.min(PAGE_IDS.length - 1, Math.max(0, index));
      if (next === pageRef.current) return;
      pageRef.current = next;
      setPage(next);
    },
    [pageWidth, mountPage],
  );

  const goTo = (index: number) => {
    pagerRef.current?.scrollTo({ x: index * pageWidth, animated: true });
    pageRef.current = index;
    setPage(index);
  };

  // Başka ekrandan (ör. fiyat şeridinden) belirli bir metal istendiyse o sayfaya kaydırılır; sekme
  // durumu kaydırma olayında (`settle`) güncellenir.
  const { metal, at } = useLocalSearchParams<{ metal?: string; at?: string }>();
  useEffect(() => {
    const index = PAGE_IDS.indexOf(metal as ChartPageId);
    if (index < 0 || !pageWidth) return;
    pagerRef.current?.scrollTo({ x: index * pageWidth, animated: true });
  }, [metal, at, pageWidth]);

  return (
    <View style={styles.chartSection}>

      <TourTarget id="chart-tabs" style={styles.chartTabs}>
        <AssetSwitcher
          items={SWITCHER_ITEMS}
          value={PAGE_IDS[page]}
          onChange={(id) => {
            // Sekmeye dokununca sayfa kaydırılmadan önce çizilsin; boş sayfa görünmesin.
            mountPage(id);
            goTo(PAGE_IDS.indexOf(id));
          }}
        />
      </TourTarget>

      <TourTarget id="chart" style={styles.pager}>
        {/* Genişlik sarmalayıcıdan ölçülür: web'de yatay ScrollView'un kendi onLayout'u pencere
            büyüyünce yeniden tetiklenmez, sayfalar eski genişlikte kalıp yan sayfa taşar. */}
        <View ref={pagerWrapRef} onLayout={(e) => onPageWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={settle}
          onMomentumScrollEnd={settle}
        >
          {PAGE_IDS.map((id) => {
            if (LAZY_PAGES.includes(id) && !mountedPages.has(id)) return <View key={id} style={{ width: pageWidth }} />;
            if (isDollarPage(id))
              return (
                <DollarChartPage
                  key={id}
                  id={id}
                  width={pageWidth}
                  chartHeight={chartHeight}
                  onLockedTimeframe={onLockedTimeframe}
                  onInfo={onInfo}
                />
              );
            if (!isChartSymbol(id))
              return (
                <RatioChartPage
                  key={id}
                  width={pageWidth}
                  chartHeight={chartHeight}
                  onLockedTimeframe={onLockedTimeframe}
                  onInfo={onRatioInfo}
                />
              );
            const symbol = id;
            const liveQuote = (unit === 'ounce' ? displayOunceQuotes : displayQuotes).find((q) => q.symbol === symbol);
            return (
            <ChartPage
              key={symbol}
              symbol={symbol}
              width={pageWidth}
              points={charts[symbol]?.points}
              loading={chartLoading[symbol]}
              livePrice={liveQuote?.bid}
              updatedAt={liveQuote?.changedAt}
              currency={symbol === BRENT ? brentCurrency : chartCurrency}
              unit={unit}
              onUnitChange={setUnit}
              timeframe={timeframe}
              timeframes={timeframes}
              lockedTimeframes={lockedTimeframes}
              onTimeframeChange={setTimeframe}
              onLockedTimeframe={onLockedTimeframe}
              currencySwitcher={symbol === BRENT ? brentSwitcher : currencySwitcher}
              chartHeight={chartHeight}
            />
            );
          })}
        </ScrollView>
        </View>
      </TourTarget>

    </View>
  );
}

/** Sunucu çıktısındaki sayfa başlığı ve açıklaması (arama ve paylaşım önizlemesi). */
export const generateMetadata: GenerateMetadataFunction = () => pageMetadata({});

export default function MarketScreen() {
  const styles = useStyles();
  const { state, error, displayGoldRates: goldRates, currency, refresh, snapshot } = useMarketViewModel();
  const ratio = snapshot?.goldSilverRatio;
  const { isOffline } = useNetworkStatus();
  const priceStale = isOffline || !!snapshot?.stale;
  const ticker = useMarketTicker();
  const [info, setInfo] = useState<MarketInfoId | null>(null);
  // Listede aynı anda tek satır açık: başka satıra dokununca önceki kapanır. İlk açılışta 24 ayar gram altın açıktır.
  const [openGoldId, setOpenGoldId] = useState<string | null>('gram-24');
  // Reklam sütunu yalnızca grafiğe yeterli yer kalıyorsa (pencere ≥ 1600 px).
  const showAdColumn = useAdColumn();
  const toggleGold = useCallback((id: string) => setOpenGoldId((current) => (current === id ? null : id)), []);

  const goldProducts = GOLD_ASSETS.flatMap((asset) => {
    const rate = goldRates.find((r) => r.assetId === asset.id);
    return rate ? [{ asset, rate }] : [];
  });
  return (
    <View style={styles.root}>
      <TourTarget id="ticker">
        <MarketTicker items={ticker} />
      </TourTarget>
      {/* Masaüstünde sayfa tam genişlik: grafik sekmeleri sol menüye bitişik başlayıp altın çeşitlerine
          kadar uzanır; geniş ekranda altın çeşitlerinin sağında reklam alanı ayrılır. */}
      <Screen
        scroll
        scrollId="market"
        webWidth="full"
        onRefresh={() => void refresh()}
        refreshing={state === 'loading'}
      >
        <WideColumns
          asideWidth={380}
          trailing={showAdColumn ? <WebAdSlot id="market-right" /> : null}
          main={
            <>
              <MarketChartSection onInfo={setInfo} />

              {state === 'error' ? (
                <EmptyState
                  title="Piyasa alınamadı"
                  message={error ?? 'Bilinmeyen hata'}
                  actionLabel="Yenile"
                  onAction={() => void refresh()}
                />
              ) : null}
            </>
          }
          aside={
            goldProducts.length ? (
              <TourTarget id="gold-list" style={styles.goldBlock}>
                <SectionHeader
                  title="Altın çeşitleri"
                  right={<InfoButton label="Altın çeşitleri nedir?" onPress={() => setInfo('goldTypes')} />}
                />
                <View style={styles.list}>
                  {goldProducts.map(({ asset, rate }) => (
                    <ExpandablePriceRow
                      key={asset.id}
                      name={GOLD_ROW_TEXT[asset.id].title}
                      caption={GOLD_ROW_TEXT[asset.id].meta}
                      bid={rate.bid}
                      ask={rate.ask}
                      currency={currency}
                      day={rate.day}
                      id={asset.id}
                      onAdd={openAddHolding}
                      onAlarm={openAlarm}
                      onDetail={openDetail}
                      updatedAt={rate.changedAt}
                      stale={priceStale}
                      expanded={openGoldId === asset.id}
                      onToggle={toggleGold}
                      icon={GOLD_ICONS[asset.id]}
                    />
                  ))}
                </View>
              </TourTarget>
            ) : null
          }
        />
      </Screen>
      {info ? (
        <InfoSheet visible {...MARKET_INFO[info]} onClose={() => setInfo(null)}>
          {info === 'goldSilverRatio' && ratio ? <GoldSilverRatioCard ratio={ratio} showTitle={false} /> : null}
        </InfoSheet>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  chartSection: { gap: paddings.sm },
  goldBlock: { gap: 16 },
  flex: { flex: 1 },
  // Sayfalar ekran kenarına kadar kayar; her sayfa kendi kenar boşluğunu taşır.
  chartTabs: { marginHorizontal: -paddings.screen },
  pager: { marginHorizontal: -paddings.screen },
  page: { paddingHorizontal: paddings.screen },
  chartActions: { flexDirection: 'row', alignItems: 'center', gap: paddings.xs },
  list: {
    marginHorizontal: -(paddings.screen - paddings.xs),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border.subtle,
  },
}));
