import {
  OUNCE_ALARM_ASSET,
  RATIO_ALARM_ID,
  alarmPriceOf,
  formatAlarmValue,
  getAlarmAsset,
  type AlarmAsset,
} from '@/src/core/constants/alarmAssets';
import {
  LEVEL_KIND_LABELS,
  levelAssetId,
  levelDistancePct,
  levelTargets,
  shortLevelLabel,
  splitLevelText,
  type LevelKind,
} from '@/src/core/constants/analysisLevels';
import { appAlert } from '@/src/core/dialog/appAlert';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import { MetalSymbol } from '@/src/domain/enums';
import type { WeeklyAnalysis } from '@/src/domain/models';
import { useAlarms } from '@/src/viewmodels/alarm/AlarmProvider';
import { useAlarmPrices } from '@/src/viewmodels/alarm/useAlarmPrices';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { AppText } from '@/src/widgets/atoms/AppText';
import { BellIcon } from '@/src/widgets/atoms/BellIcon';
import { GoldSilverRatioIcon, MetalIcon } from '@/src/widgets/atoms/MetalIcon';
import { ProMark } from '@/src/widgets/atoms/ProMark';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

type Level = WeeklyAnalysis['levels'][number];
type Group = { key: string; assetId?: string; levels: Level[] };
/** Alarm kurulacak tek seviye. */
type AlarmTarget = { asset: AlarmAsset; price: number; current: number; label: string };

const OTHER_GROUP = 'other';
const KINDS: LevelKind[] = ['support', 'resistance', 'value'];
const pctFormatter = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Satırlar varlığa göre gruplanır; sıra analizdeki ilk görünüşe göre. */
function groupLevels(levels: Level[]): Group[] {
  const groups: Group[] = [];
  for (const level of levels) {
    const assetId = levelAssetId(level);
    const key = assetId ?? OTHER_GROUP;
    const group = groups.find((g) => g.key === key);
    if (group) group.levels.push(level);
    else groups.push({ key, assetId, levels: [level] });
  }
  return groups;
}

function GroupIcon({ assetId }: { assetId?: string }) {
  const styles = useStyles();
  if (assetId === RATIO_ALARM_ID) return <GoldSilverRatioIcon size={22} />;
  if (assetId === OUNCE_ALARM_ASSET[MetalSymbol.XAG] || assetId === 'gumus-gram') {
    return <MetalIcon symbol={MetalSymbol.XAG} size={22} />;
  }
  if (assetId) return <MetalIcon symbol={MetalSymbol.XAU} size={22} />;
  return <View style={styles.otherIcon} />;
}

/** "↑ %1,2": fiyatın seviyeye ulaşması için gereken hareket. */
function distanceText(price: number, current: number): string {
  const pct = levelDistancePct(price, current);
  if (Math.abs(pct) < 0.05) return 'Seviyede';
  return `${pct > 0 ? '↑' : '↓'} %${pctFormatter.format(Math.abs(pct))}`;
}

type PillProps = {
  kind: LevelKind;
  text: string;
  distance?: string;
  distanceUp?: boolean;
  /** Verilirse kutunun sağ üstünde zil çıkar; tek dokunuşla bu seviyeye alarm kurar. */
  onBell?: () => void;
  bellOn?: boolean;
  bellLabel?: string;
};

/** Seviye kutusu: tür (DESTEK/DİRENÇ), değer, Pro'da güncel fiyata uzaklık ve alarm zili. */
function LevelPill({ kind, text, distance, distanceUp, onBell, bellOn, bellLabel }: PillProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { main, note } = splitLevelText(text);
  const kindStyle = kind === 'support' ? styles.pillSupport : kind === 'resistance' ? styles.pillResistance : styles.pillValue;
  const kindText = kind === 'support' ? styles.kindSupport : kind === 'resistance' ? styles.kindResistance : styles.kindValue;
  return (
    <View style={[styles.pill, kindStyle]}>
      <View style={styles.pillMain}>
        <AppText variant="caption" style={[styles.kind, kindText, styles.flex]}>
          {LEVEL_KIND_LABELS[kind].toLocaleUpperCase('tr-TR')}
        </AppText>
        {onBell ? (
          <Pressable
            onPress={onBell}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={bellLabel}
            style={({ pressed }) => [styles.bell, bellOn && styles.bellOn, pressed && styles.pressed]}
          >
            <BellIcon color={bellOn ? colors.text.onGold : colors.brand.goldDeep} filled={bellOn} size={11} />
          </Pressable>
        ) : null}
      </View>
      <AppText variant="bodyStrong" style={styles.tabular} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        {main}
      </AppText>
      {note || distance ? (
        <AppText variant="caption" tone="tertiary" numberOfLines={1} style={styles.sub}>
          {distance ? (
            <AppText variant="caption" tone={distanceUp ? 'up' : 'down'} style={styles.distance}>
              {distance}
            </AppText>
          ) : null}
          {distance && note ? ' · ' : ''}
          {note ?? ''}
        </AppText>
      ) : null}
    </View>
  );
}

/** Destek–direnç aralığında güncel fiyatın yeri; aralık dışındaysa işaret kenarda durur. */
function RangeBar({ support, resistance, current, asset }: { support: number; resistance: number; current: number; asset: AlarmAsset }) {
  const styles = useStyles();
  const ratio = (current - support) / (resistance - support);
  const position = Math.min(1, Math.max(0, ratio));
  const status = ratio < 0 ? 'Fiyat desteğin altında' : ratio > 1 ? 'Fiyat direncin üstünde' : 'Fiyat aralığın içinde';
  return (
    <View style={styles.range} accessibilityLabel={`${status}, güncel ${formatAlarmValue(asset, current)}`}>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${position * 100}%` }]} />
        <View style={[styles.marker, { left: `${position * 100}%` }]} />
      </View>
      <AppText variant="caption" tone="tertiary">
        {status}
      </AppText>
    </View>
  );
}

/**
 * Haftalık analizin "Takip edilen seviyeler" bölümü: seviyeler varlığa göre kartlarda, her seviye
 * destek/direnç kutularıyla. Pro: her kutudaki zille tek dokunuşla o seviyeye alarm, alttaki düğmeyle
 * tüm seviyelere alarm, güncel fiyat, seviyelere canlı uzaklık ve aralıktaki konum. Ücretsiz planda
 * zil ve düğme ödeme ekranını açar.
 */
export function AnalysisLevelsTable({ levels }: { levels: Level[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { isPremium, openPaywall } = useSubscription();
  const { alarms, addAlarm } = useAlarms();
  const prices = useAlarmPrices();
  const [saving, setSaving] = useState(false);
  const groups = groupLevels(levels);

  const isSet = (assetId: string, price: number) =>
    alarms.some((a) => !a.triggeredAt && a.assetId === assetId && Math.abs(a.target - price) < 0.005);

  const add = (t: AlarmTarget) =>
    addAlarm({
      assetId: t.asset.id,
      direction: t.price > t.current ? 'above' : 'below',
      target: t.price,
      note: `Haftalık analiz · ${t.label}`.slice(0, 80),
    });

  // Alarm kurulabilen tüm seviyeler (fiyatı bilinen varlıklarda).
  const targets: AlarmTarget[] = groups.flatMap((group) => {
    const asset = group.assetId ? getAlarmAsset(group.assetId) : undefined;
    const current = group.assetId ? alarmPriceOf(group.assetId, prices) : undefined;
    if (!asset || !current) return [];
    return group.levels.flatMap((level) =>
      levelTargets(level, current).map((t) => ({ asset, price: t.price, current, label: level.label })),
    );
  });
  const pending = targets.filter((t) => !isSet(t.asset.id, t.price));
  const allSet = targets.length > 0 && pending.length === 0;

  /** Tek seviye: kuruluysa alarm ekranına gider, değilse hemen kurar. */
  const onBell = async (t: AlarmTarget) => {
    if (!isPremium) {
      openPaywall('weekly');
      return;
    }
    if (isSet(t.asset.id, t.price)) {
      router.push({ pathname: '/alarm', params: { assetId: t.asset.id } });
      return;
    }
    if (await add(t)) {
      appAlert('Alarm kuruldu', `${t.asset.label} ${formatAlarmValue(t.asset, t.price)} seviyesine gelince bildirim göndereceğiz.`);
    }
  };

  const setAll = async () => {
    setSaving(true);
    try {
      let added = 0;
      for (const t of pending) {
        if (!(await add(t))) break;
        added += 1;
      }
      if (added) appAlert('Alarmlar kuruldu', `${added} seviyeye alarm kuruldu. Fiyat bu seviyelere gelince bildirim göndereceğiz.`);
    } finally {
      setSaving(false);
    }
  };

  const onSetAll = () => {
    if (!isPremium) {
      openPaywall('weekly');
      return;
    }
    if (!pending.length) return;
    appAlert('Tüm seviyelere alarm', `${pending.length} seviyeye alarm kurulacak. Alarmlarını Alarm ekranından düzenleyebilir ya da silebilirsin.`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Alarm kur', onPress: () => void setAll() },
    ]);
  };

  const done = allSet && isPremium;

  return (
    <View style={styles.root}>
      {groups.map((group) => {
        const asset = group.assetId ? getAlarmAsset(group.assetId) : undefined;
        const current = group.assetId ? alarmPriceOf(group.assetId, prices) : undefined;
        const live = isPremium && asset && current ? current : undefined;
        return (
          <View key={group.key} style={styles.card}>
            <View style={styles.cardHead}>
              <GroupIcon assetId={group.assetId} />
              <AppText variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                {asset?.label ?? 'Diğer göstergeler'}
              </AppText>
              {asset && live ? (
                <AppText variant="caption" tone="tertiary" style={styles.tabular}>
                  {'Şu an '}
                  <AppText variant="caption" tone="primary" style={styles.nowValue}>
                    {formatAlarmValue(asset, live)}
                  </AppText>
                </AppText>
              ) : null}
            </View>

            {group.levels.map((level) => {
              const label = shortLevelLabel(level.label, Boolean(asset));
              const parsed = asset ? levelTargets(level, current) : [];
              const priceOf = (kind: LevelKind) => parsed.find((t) => t.kind === kind)?.price;
              const support = priceOf('support');
              const resistance = priceOf('resistance');
              return (
                <View key={level.label} style={[styles.item, styles.divider]}>
                  {label ? (
                    <AppText variant="caption" tone="secondary" style={styles.levelLabel}>
                      {label}
                    </AppText>
                  ) : null}
                  <View style={styles.pills}>
                    {KINDS.map((kind) => {
                      const text = level[kind];
                      if (!text) return null;
                      const price = priceOf(kind);
                      const target = asset && current && price ? { asset, price, current, label: level.label } : undefined;
                      const on = target ? isSet(target.asset.id, target.price) : false;
                      return (
                        <LevelPill
                          key={kind}
                          kind={kind}
                          text={text}
                          distance={live && price ? distanceText(price, live) : undefined}
                          distanceUp={live && price ? price > live : undefined}
                          onBell={target ? () => void onBell(target) : undefined}
                          bellOn={isPremium && on}
                          bellLabel={`${level.label} ${LEVEL_KIND_LABELS[kind].toLocaleLowerCase('tr-TR')} için alarm${on ? ', kurulu' : ''}${isPremium ? '' : ', Pro'}`}
                        />
                      );
                    })}
                  </View>
                  {asset && live && support && resistance && resistance > support ? (
                    <RangeBar support={support} resistance={resistance} current={live} asset={asset} />
                  ) : null}
                </View>
              );
            })}
          </View>
        );
      })}

      {targets.length || !isPremium ? (
        <Pressable
          onPress={onSetAll}
          disabled={saving || done}
          style={({ pressed }) => [styles.setAll, done && styles.setAllDone, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={done ? 'Tüm seviyelerde alarm kurulu' : 'Tüm seviyelere alarm kur'}
        >
          {saving ? (
            <ActivityIndicator color={colors.text.onGold} />
          ) : (
            <>
              <BellIcon color={done ? colors.brand.goldDeep : colors.text.onGold} filled={done} size={16} />
              <AppText variant="bodyStrong" style={done ? styles.setAllDoneText : styles.setAllText}>
                {done
                  ? 'Tüm seviyelerde alarm kurulu'
                  : isPremium && pending.length < targets.length
                    ? `Kalan ${pending.length} seviyeye alarm kur`
                    : 'Tüm seviyelere alarm kur'}
              </AppText>
              {isPremium ? null : <ProMark />}
            </>
          )}
        </Pressable>
      ) : null}
      <AppText variant="caption" tone="tertiary" style={styles.hint}>
        {isPremium
          ? 'Bir seviyeye alarm kurmak için kutudaki zile dokun.'
          : 'Pro ile seviyelere tek dokunuşla alarm kur, fiyatın seviyelere uzaklığını canlı izle.'}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: paddings.xs },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.75 },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
    paddingHorizontal: paddings.card,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: paddings.xs, paddingVertical: paddings.xs },
  otherIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.surface.muted,
  },
  nowValue: { fontWeight: '700' },
  item: { gap: 6, paddingVertical: paddings.xs },
  levelLabel: { fontWeight: '600' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.subtle },
  pills: { flexDirection: 'row', gap: paddings.xs },
  pill: {
    flex: 1,
    justifyContent: 'center',
    gap: 1,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 6,
    borderRadius: radii.sm,
    borderLeftWidth: 3,
  },
  pillMain: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  sub: { fontSize: 11, lineHeight: 14 },
  pillSupport: { backgroundColor: colors.semantic.upSoft, borderLeftColor: colors.semantic.up },
  pillResistance: { backgroundColor: colors.semantic.downSoft, borderLeftColor: colors.semantic.down },
  pillValue: { backgroundColor: colors.surface.goldTint, borderLeftColor: colors.brand.gold },
  kind: { fontSize: 9, lineHeight: 12, fontWeight: '700', letterSpacing: 0.6 },
  kindSupport: { color: colors.semantic.up },
  kindResistance: { color: colors.semantic.down },
  kindValue: { color: colors.brand.goldDeep },
  distance: { fontWeight: '700' },
  bell: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  bellOn: { backgroundColor: colors.brand.gold, borderColor: colors.brand.gold },
  range: { gap: 4, paddingTop: 2 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surface.muted, justifyContent: 'center' },
  trackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: colors.brand.goldSoft },
  marker: {
    position: 'absolute',
    width: 12,
    height: 12,
    marginLeft: -6,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.surface.elevated,
    backgroundColor: colors.brand.gold,
  },
  setAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: paddings.xs,
    minHeight: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.brand.gold,
  },
  setAllText: { color: colors.text.onGold },
  setAllDone: { backgroundColor: colors.surface.goldTint, borderWidth: 1, borderColor: colors.brand.goldSoft },
  setAllDoneText: { color: colors.brand.goldDeep },
  hint: { textAlign: 'center' },
}));
