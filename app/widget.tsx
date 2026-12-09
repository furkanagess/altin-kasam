import { APP_LANDING_URL } from '@/src/core/constants/stores';
import { openUrlSafely } from '@/src/core/linking/openUrlSafely';
import { getGoldAsset } from '@/src/core/constants/goldAssets';
import {
  DEFAULT_HOME_WIDGET_OPTION_ID,
  HOME_WIDGET_OPTIONS,
  SILVER_WIDGET_OPTION_ID,
  type HomeWidgetOption,
} from '@/src/core/constants/homeWidget';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { GoldForm, MetalSymbol } from '@/src/domain/enums';
import type { HomeWidgetProps, VaultWidgetProps } from '@/src/domain/models';
import { useMarketViewModel } from '@/src/viewmodels/market/MarketProvider';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { useHomeWidget } from '@/src/viewmodels/widget/HomeWidgetProvider';
import { AppButton } from '@/src/widgets/atoms/AppButton';
import { AppText } from '@/src/widgets/atoms/AppText';
import { GoldAssetIcon } from '@/src/widgets/atoms/GoldAssetIcon';
import { MetalIcon } from '@/src/widgets/atoms/MetalIcon';
import { ProMark } from '@/src/widgets/atoms/ProMark';
import { Screen } from '@/src/widgets/atoms/Screen';
import { SectionHeader } from '@/src/widgets/molecules/SectionHeader';
import { TopTabs } from '@/src/widgets/molecules/TopTabs';
import { InfoSheet } from '@/src/widgets/organisms/InfoSheet';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const ROW_ICON_WIDTH = 36;
const PREVIEW_SIZE = 170;
const PREVIEW_TREND_HEIGHT = PREVIEW_SIZE;

/** Widget'taki soluk arka plan grafiğinin önizlemesi; noktalar `trendShape` çıktısıdır. */
function TrendBackdrop({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return null;
  const w = PREVIEW_SIZE;
  const h = PREVIEW_TREND_HEIGHT;
  const coords = points.map((y, i) => [(i / (points.length - 1)) * w, h - y * h] as const);
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={`${line} L${w} ${h} L0 ${h} Z`} fill={color} opacity={0.06} />
      <Path d={line} stroke={color} strokeWidth={1.5} fill="none" opacity={0.16} strokeLinejoin="round" />
    </Svg>
  );
}

type WidgetKind = 'price' | 'vault';

const KIND_TABS: readonly { id: WidgetKind; label: string }[] = [
  { id: 'price', label: 'Fiyat' },
  { id: 'vault', label: 'Kasa' },
];

const ADD_STEPS: Record<WidgetKind, Record<'ios' | 'android', string[]>> = {
  price: {
    ios: [
      'Ana ekranda boş bir alana basılı tut.',
      'Sol üstteki “Düzenle”ye, ardından “Widget ekle”ye dokun.',
      'Listeden “Altın Kasam”ı seç ve fiyat widget’ını yerleştir.',
    ],
    android: [
      'Ana ekranda boş bir alana basılı tut.',
      '“Widget’lar”a dokun.',
      '“Altın Kasam”ı bul, fiyat widget’ını basılı tutup ana ekrana sürükle.',
    ],
  },
  vault: {
    ios: [
      'Ana ekranda boş bir alana basılı tut.',
      'Sol üstteki “Düzenle”ye, ardından “Widget ekle”ye dokun.',
      'Listeden “Altın Kasam”ı seç, “Kasam” widget’ına kaydır ve yerleştir.',
    ],
    android: [
      'Ana ekranda boş bir alana basılı tut.',
      '“Widget’lar”a dokun.',
      '“Altın Kasam” altındaki “Kasam” widget’ını basılı tutup ana ekrana sürükle.',
    ],
  },
};

/** Ana ekrandaki kasa widget'ının uygulama içi benzeri; yerleşim `VaultWidget.ios.tsx` küçük boyuyla aynı. */
function VaultPreview({ props }: { props: VaultWidgetProps | null }) {
  const styles = useStyles();
  const ready = props?.state === 'ready';
  return (
    <View style={styles.preview}>
      <View style={styles.previewHeader}>
        <View style={styles.flex}>
          <AppText variant="caption" style={[styles.previewTitle, styles.vaultTitle]} numberOfLines={1}>
            KASAM
          </AppText>
          <AppText variant="caption" tone="tertiary" style={styles.previewSubtitle} numberOfLines={1}>
            {props?.hidden ? 'Tutarlar gizli' : 'Toplam değer'}
          </AppText>
        </View>
        <View style={styles.dialBadge}>
          <View style={styles.dial}>
            <View style={styles.dialDot} />
          </View>
        </View>
      </View>
      {ready ? (
        <View>
          <AppText variant="h2" numberOfLines={1} adjustsFontSizeToFit style={styles.previewPrice}>
            {props.total}
          </AppText>
          <View style={styles.previewFooter}>
            <View style={[styles.changePill, props.dayUp ? styles.upSoft : styles.downSoft]}>
              <AppText variant="caption" tone={props.dayUp ? 'up' : 'down'} style={styles.changeText} numberOfLines={1}>
                {props.day}
              </AppText>
            </View>
          </View>
          <View style={styles.previewFooter}>
            <AppText
              variant="caption"
              tone={props.pnlUp ? 'up' : 'down'}
              style={[styles.small, styles.bold, styles.flex]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {props.pnl}
            </AppText>
            <AppText variant="caption" tone="tertiary" style={styles.small}>
              {props.updatedAt}
            </AppText>
          </View>
        </View>
      ) : (
        <View>
          <AppText variant="bodyStrong">{props ? 'Kasana altın ekle' : 'Kasan yükleniyor'}</AppText>
          <AppText variant="caption" tone="secondary">
            {props ? 'Dokun, ilk varlığını ekle; değeri burada izle.' : ''}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** Ana ekrandaki widget'ın uygulama içi benzeri; yerleşim `PriceWidget.ios.tsx` ile aynı. */
function WidgetPreview({ props }: { props: HomeWidgetProps | null }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const accent = props?.metal === 'silver' ? colors.metal.silver : colors.brand.goldDeep;
  const up = props?.up !== false;
  return (
    <View style={styles.preview}>
      {props?.trend ? (
        <View style={styles.trend} pointerEvents="none">
          <TrendBackdrop points={props.trend} color={up ? colors.semantic.up : colors.semantic.down} />
        </View>
      ) : null}
      <View style={styles.previewHeader}>
        <View style={styles.flex}>
          <AppText variant="caption" style={[styles.previewTitle, { color: accent }]} numberOfLines={1}>
            {props?.title ?? '—'}
          </AppText>
          <AppText variant="caption" tone="tertiary" style={styles.previewSubtitle} numberOfLines={1}>
            {props?.subtitle}
          </AppText>
        </View>
        <MetalIcon symbol={props?.metal === 'silver' ? MetalSymbol.XAG : MetalSymbol.XAU} size={30} />
      </View>
      <View>
        <AppText variant="h2" numberOfLines={1} adjustsFontSizeToFit style={styles.previewPrice}>
          {props?.price || '—'}
        </AppText>
        <View style={styles.previewFooter}>
          {props?.change ? (
            <View style={[styles.changePill, { backgroundColor: up ? colors.semantic.upSoft : colors.semantic.downSoft }]}>
              <AppText variant="caption" tone={up ? 'up' : 'down'} style={styles.changeText}>
                {props.change}
              </AppText>
            </View>
          ) : null}
          <AppText variant="caption" tone="tertiary" style={styles.small}>
            {props?.updatedAt}
          </AppText>
        </View>
      </View>
    </View>
  );
}

type WidgetGroupId = 'gram' | 'bilezik' | 'ziynet' | 'eski' | 'silver';

const WIDGET_GROUPS: { id: WidgetGroupId; label: string }[] = [
  { id: 'gram', label: 'Gram' },
  { id: 'bilezik', label: 'Bilezik' },
  { id: 'ziynet', label: 'Ziynet' },
  { id: 'eski', label: 'Eski basım' },
  { id: 'silver', label: 'Gümüş' },
];

function widgetGroupOf(id: string): WidgetGroupId {
  const asset = getGoldAsset(id);
  if (!asset) return 'silver';
  if (asset.form === GoldForm.Gram) return 'gram';
  if (asset.form === GoldForm.Bilezik) return 'bilezik';
  return asset.edition === 'eski' ? 'eski' : 'ziynet';
}

function OptionRow({
  option,
  selected,
  first,
  locked,
  onPress,
}: {
  option: HomeWidgetOption;
  selected: boolean;
  first: boolean;
  /** Ücretsiz planda widget'ta görünmeyen birim: seçilebilir, yanında Pro etiketi durur. */
  locked: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const asset = getGoldAsset(option.id);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.rowDivider, selected && styles.rowSelected, pressed && styles.pressed]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={locked ? `${option.label}, Pro` : option.label}
    >
      <View style={styles.rowIcon}>
        {asset ? (
          <GoldAssetIcon asset={asset} size={20} maxWidth={ROW_ICON_WIDTH} />
        ) : (
          <MetalIcon symbol={MetalSymbol.XAG} size={28} />
        )}
      </View>
      <AppText variant="body" numberOfLines={1} style={[styles.rowLabel, selected && styles.bold]}>
        {option.label}
      </AppText>
      {locked ? <ProMark /> : null}
      <View style={[styles.radio, selected && styles.radioOn]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
    </Pressable>
  );
}

export default function HomeWidgetScreen() {
  const styles = useStyles();
  const { available, selectedId, selectionLocked, select, preview, locked, vaultPreview, vaultHidden, setVaultHidden } =
    useHomeWidget();
  const [kind, setKind] = useState<WidgetKind>('price');
  const selectedLabel = HOME_WIDGET_OPTIONS.find((o) => o.id === selectedId)?.label;
  const { openPaywall } = useSubscription();
  const [addHelp, setAddHelp] = useState(false);
  const { displayQuotes, displayGoldRates } = useMarketViewModel();
  // Fiyatı gelmeyen birim widget'ta boş kalır; listede gösterilmez (fiyat yazılmaz, yalnızca süzülür).
  const options = HOME_WIDGET_OPTIONS.filter((option) =>
    option.id === SILVER_WIDGET_OPTION_ID
      ? displayQuotes.some((q) => q.symbol === MetalSymbol.XAG)
      : displayGoldRates.some((rate) => rate.assetId === option.id),
  );
  const steps = ADD_STEPS[kind][Platform.OS === 'android' ? 'android' : 'ios'];


  return (
    <Screen webWidth="readable" scroll>
      {Platform.OS === 'web' ? (
        <AppText tone="secondary" style={styles.center}>
          Widget telefonunun ana ekranında çalışır; kurmak için{' '}
          <AppText tone="gold" onPress={() => void openUrlSafely(APP_LANDING_URL)}>
            uygulamayı telefonuna indir
          </AppText>
          .
        </AppText>
      ) : null}
      <TopTabs tabs={KIND_TABS} value={kind} onChange={setKind} />
      {kind === 'vault' ? (
        <>
          <View style={styles.top}>
            <View style={styles.previewWrap}>
              <VaultPreview props={vaultPreview} />
            </View>
            <AppText tone="secondary" style={styles.center}>
              {locked
                ? 'Kasanın toplam değeri, bugünkü değişimi ve kâr/zararı küçük boyda ücretsiz. Varlık dağılımını gösteren orta boy Pro’ya özel.'
                : 'Küçük boy toplamı ve günlük değişimi, orta boy ayrıca varlık dağılımını gösterir. Dokununca Kasam açılır.'}
            </AppText>
          </View>
          <View style={styles.gate}>
            <AppButton label="Widget olarak ekle" onPress={() => setAddHelp(true)} />
          </View>
          <View style={[styles.card, styles.toggleRow]}>
            <View style={styles.flex}>
              <AppText variant="body">Tutarları gizle</AppText>
              <AppText variant="caption" tone="tertiary">
                Ana ekranda TL tutarları yerine •••• görünür; yüzdeler kalır.
              </AppText>
            </View>
            <Switch value={vaultHidden} onValueChange={setVaultHidden} accessibilityLabel="Tutarları gizle" />
          </View>
        </>
      ) : (
        <>
          <View style={styles.top}>
            <View style={styles.previewWrap}>
              <WidgetPreview props={preview} />
            </View>
            {selectionLocked ? (
              <AppText tone="secondary" style={styles.center}>
                {selectedLabel} widget’ı Pro’ya özel. Pro’yu açana kadar ana ekranda 24 ayar gram altın
                görünür.
              </AppText>
            ) : locked ? (
              <AppText tone="secondary" style={styles.center}>
                24 ayar gram altın widget’ı ücretsiz; aşağıdaki adımlarla hemen ana ekranına ekleyebilirsin.
              </AppText>
            ) : null}
          </View>

          <View style={styles.gate}>
            {selectionLocked ? (
              <AppButton label="Pro ile hemen aç" onPress={() => openPaywall('widget')} />
            ) : (
              <AppButton label="Widget olarak ekle" onPress={() => setAddHelp(true)} />
            )}
          </View>

          {!available ? (
            <View style={styles.notice}>
              <AppText variant="caption" tone="secondary">
                Bu sürümde widget kullanılamıyor. Widget’lar Expo Go’da ve web’de çalışmaz; uygulamanın
                development build’i ya da mağaza sürümü gerekir. Seçimin kaydedilir.
              </AppText>
            </View>
          ) : null}

          <SectionHeader title="Widget’ta gösterilecek birim" />
          {WIDGET_GROUPS.map((group) => {
            const items = options.filter((option) => widgetGroupOf(option.id) === group.id);
            if (!items.length) return null;
            return (
              <View key={group.id} style={styles.group}>
                <AppText variant="caption" tone="tertiary" style={styles.groupTitle}>
                  {group.label.toLocaleUpperCase('tr-TR')}
                </AppText>
                <View style={styles.card}>
                  {items.map((option, i) => (
                    <OptionRow
                      key={option.id}
                      option={option}
                      selected={option.id === selectedId}
                      first={i === 0}
                      locked={locked && option.id !== DEFAULT_HOME_WIDGET_OPTION_ID}
                      onPress={() => select(option.id)}
                    />
                  ))}
                </View>
              </View>
            );
          })}
        </>
      )}

      {!available && kind === 'vault' ? (
        <View style={styles.notice}>
          <AppText variant="caption" tone="secondary">
            Bu sürümde widget kullanılamıyor. Widget’lar Expo Go’da ve web’de çalışmaz; uygulamanın
            development build’i ya da mağaza sürümü gerekir.
          </AppText>
        </View>
      ) : null}

      <SectionHeader title="Nasıl eklenir?" />
      <View style={[styles.card, styles.steps]}>
        {steps.map((step, i) => (
          <AppText key={step} tone="secondary">
            {i + 1}. {step}
          </AppText>
        ))}
        <AppText variant="caption" tone="tertiary">
          Widget, uygulama açıkken dakikada bir ve uygulamadan çıkarken güncellenir; uygulama
          kapalıyken son gönderilen {kind === 'vault' ? 'kasa değerini' : 'fiyatı'} gösterir.
        </AppText>
      </View>
      {addHelp ? (
        <InfoSheet
          visible
          title="Widget’ı ana ekrana ekle"
          intro={`${kind === 'vault' ? 'Kasa' : (selectedLabel ?? 'Seçtiğin birim')} widget’ı hazır. Telefon, widget’ı uygulamanın içinden eklemeye izin vermez; ana ekranda şu adımlarla ekleyebilirsin:`}
          items={steps.map((step, i) => ({ title: `${i + 1}. adım`, body: step }))}
          note={
            kind === 'vault'
              ? 'Tutarları gizleme seçeneğini buradan istediğin zaman değiştirebilirsin.'
              : 'Eklediğin widget seçtiğin birimi gösterir; birimi buradan istediğin zaman değiştirebilirsin.'
          }
          onClose={() => setAddHelp(false)}
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  previewWrap: { alignSelf: 'center', borderRadius: 22, overflow: 'hidden' },
  preview: {
    width: PREVIEW_SIZE,
    height: PREVIEW_SIZE,
    overflow: 'hidden',
    padding: paddings.md,
    justifyContent: 'space-between',
    borderRadius: 22,
    backgroundColor: colors.surface.goldTint,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  trend: { position: 'absolute', left: 0, right: 0, bottom: 0, height: PREVIEW_TREND_HEIGHT },
  previewHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  flex: { flex: 1 },
  previewTitle: { fontWeight: '700', letterSpacing: 0.5 },
  previewSubtitle: { fontSize: 11 },
  previewPrice: { fontVariant: ['tabular-nums'] },
  previewFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 6 },
  changePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radii.pill },
  changeText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  bold: { fontWeight: '700' },
  small: { fontSize: 10 },
  top: { gap: paddings.sm, alignItems: 'center' },
  gate: { gap: paddings.sm },
  center: { textAlign: 'center' },
  notice: {
    padding: paddings.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface.muted,
  },
  group: { gap: 6 },
  groupTitle: { letterSpacing: 0.8, fontWeight: '700', paddingLeft: 2 },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    minHeight: 48,
    paddingHorizontal: paddings.sm,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.subtle },
  rowSelected: { backgroundColor: colors.surface.goldTint },
  pressed: { opacity: 0.85 },
  rowIcon: { width: ROW_ICON_WIDTH, alignItems: 'center' },
  rowLabel: { flex: 1 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.brand.goldDeep },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand.goldDeep },
  steps: { gap: 6, padding: paddings.card },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm, padding: paddings.card },
  vaultTitle: { color: colors.brand.goldDeep },
  upSoft: { backgroundColor: colors.semantic.upSoft },
  downSoft: { backgroundColor: colors.semantic.downSoft },
  dialBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6E9C8',
  },
  dial: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C9962B',
  },
  dialDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#14181F' },
}));
