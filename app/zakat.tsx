import { getGoldAsset, goldAssetGroup } from '@/src/core/constants/goldAssets';
import type { InfoContent } from '@/src/core/constants/marketInfo';
import { appAlert } from '@/src/core/dialog/appAlert';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { ZakatExtras, ZakatPayment } from '@/src/domain/models';
import {
  formatDateSafe,
  formatDecimalInput,
  formatGrams,
  formatMoney,
  numberToInput,
  parseDecimalTr,
} from '@/src/utils/format';
import { formatHijri, zakatYear } from '@/src/utils/hijri';
import { usePortfolioViewModel } from '@/src/viewmodels/portfolio/PortfolioProvider';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { useZakat } from '@/src/viewmodels/zakat/ZakatProvider';
import { AppButton } from '@/src/widgets/atoms/AppButton';
import { AppText } from '@/src/widgets/atoms/AppText';
import { ProMark } from '@/src/widgets/atoms/ProMark';
import { Screen } from '@/src/widgets/atoms/Screen';
import { InfoButton } from '@/src/widgets/molecules/InfoButton';
import { SectionHeader } from '@/src/widgets/molecules/SectionHeader';
import { InfoSheet } from '@/src/widgets/organisms/InfoSheet';
import { ZakatHeroArt } from '@/src/widgets/organisms/ZakatHeroArt';
import { Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

const DAY_MS = 24 * 60 * 60 * 1000;
const dateFormatter = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const formatDate = (t: number) => formatDateSafe(dateFormatter, t);
const money = (value: number) => formatMoney(value, 'TRY');

/** Miladi tarih ve altında hicri karşılığı (motor destekliyorsa). */
function DateText({ time }: { time: number }) {
  const hijri = formatHijri(time);
  return (
    <View style={stylesStatic.dateText}>
      <AppText variant="bodyStrong">{formatDate(time)}</AppText>
      {hijri ? (
        <AppText variant="caption" tone="tertiary">
          {hijri}
        </AppText>
      ) : null}
    </View>
  );
}

/** Ekrandaki açıklamalar; üst çubuktaki ⓘ ile açılan panelde. */
const ZAKAT_INFO: InfoContent = {
  title: 'Zekât hesabı',
  intro:
    'Zekât, nisaba ulaşan maldan bir hicri yıl dolunca verilen kırkta birdir (%2,5). Bu ekran kasandaki ve girdiğin varlıklardan tahmini tutarı hesaplar.',
  items: [
    {
      title: 'Nisap',
      body: '80,18 g (24 ayar) altın karşılığı; canlı gram fiyatıyla TL’ye çevrilir. Net varlığın bunun altındaysa zekât düşmez.',
    },
    {
      title: 'Neler sayılır',
      body: 'Altın 24 ayar gram karşılığı ve kuyumcu alış fiyatıyla; gümüş, nakit ve döviz güncel fiyat ve kurla değerlenir. Ticari mal değilse platin ve paladyum zekâta tabi değildir.',
    },
    {
      title: 'Bilezik ve takılar',
      body: 'Hanefî görüş (Diyanet) kullanılan takıyı da zekâta tabi sayar; Şâfiî, Mâlikî ve Hanbelî görüşte muaftır. Kasanda bilezik varsa dahil edip etmemeyi ekrandan seçebilirsin.',
    },
    {
      title: 'Kasa dışı varlıklar ve borçlar',
      body: 'Kasana eklemediğin nakit, döviz ve gümüşü yaz. Zekât gününe kadar ödenecek borçlar net varlıktan düşülür. Girdiklerin yalnızca bu cihazda saklanır.',
    },
    {
      title: 'Zekât yılı',
      body: 'Malın nisaba ulaştığı günden itibaren bir hicri yıl (yaklaşık 354 gün). Zekât günü aynı hicri gün ve aya denk gelir.',
    },
    {
      title: 'Hatırlatma ve kayıt (Pro)',
      body: 'Zekât gününden 7 gün önce ve o gün sabah 10’da bildirim gelir. Verdiğin zekâtları tarih ve tutarıyla işaretleyip yıllara göre toplamını görebilirsin. Zekât hesabı herkese ücretsiz.',
    },
  ],
  note: 'Hesaplama bilgi amaçlıdır; dini konularda yetkili kaynağa danışın. Kaynak: Diyanet İşleri Başkanlığı Din İşleri Yüksek Kurulu. Takı, borç ve nisap hesabında mezhepler arasında farklı görüşler vardır.',
};

type ExtraField = {
  key: keyof ZakatExtras;
  label: string;
  unit: string;
};

const EXTRA_FIELDS: ExtraField[] = [
  { key: 'cashTry', label: 'Nakit / banka', unit: '₺' },
  { key: 'usd', label: 'Dolar', unit: '$' },
  { key: 'eur', label: 'Euro', unit: '€' },
  { key: 'silverGrams', label: 'Gümüş', unit: 'g' },
  { key: 'debtsTry', label: 'Borçlar', unit: '₺' },
];

function AmountRow({ field, value, onChange }: { field: ExtraField; value: number; onChange: (n: number) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [text, setText] = useState(value > 0 ? numberToInput(value) : '');
  return (
    <View style={styles.row}>
      <AppText variant="body" style={styles.flex}>
        {field.label}
      </AppText>
      <View style={styles.amountBox}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            const next = formatDecimalInput(t, text);
            setText(next);
            const n = parseDecimalTr(next);
            onChange(Number.isFinite(n) ? n : 0);
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.text.tertiary}
          style={styles.amountInput}
          accessibilityLabel={`${field.label} (${field.unit})`}
        />
        <AppText variant="body" tone="secondary" style={styles.unit}>
          {field.unit}
        </AppText>
      </View>
    </View>
  );
}

function PaymentHistory({ payments, onRemove }: { payments: ZakatPayment[]; onRemove: (p: ZakatPayment) => void }) {
  const styles = useStyles();
  const years = useMemo(() => {
    const byYear = new Map<number, ZakatPayment[]>();
    for (const p of [...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt))) {
      const year = new Date(p.paidAt).getFullYear();
      byYear.set(year, [...(byYear.get(year) ?? []), p]);
    }
    return [...byYear.entries()];
  }, [payments]);

  if (!payments.length) {
    return (
      <AppText variant="caption" tone="secondary">
        Henüz kayıt yok.
      </AppText>
    );
  }
  return (
    <View style={styles.table}>
      {years.map(([year, items]) => (
        <View key={year}>
          <View style={styles.row}>
            <AppText variant="bodyStrong" style={styles.flex}>
              {year}
            </AppText>
            <AppText variant="bodyStrong">{money(items.reduce((s, p) => s + p.amountTry, 0))}</AppText>
          </View>
          {items.map((p) => (
            <View key={p.id} style={[styles.row, styles.subRow]}>
              <AppText variant="caption" tone="secondary" style={styles.flex}>
                {formatDate(Date.parse(p.paidAt))}
              </AppText>
              <AppText variant="caption">{money(p.amountTry)}</AppText>
              <Pressable
                onPress={() => onRemove(p)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Kaydı sil"
              >
                <AppText variant="caption" tone="down">
                  Sil
                </AppText>
              </Pressable>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export default function ZakatScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { settings, summary, update, addPayment, removePayment, setReminder } = useZakat();
  const { holdings } = usePortfolioViewModel();
  const { isPremium, openPaywall } = useSubscription();
  const [paymentText, setPaymentText] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);

  const priced = summary.gramPrice > 0;
  const ratio = priced && summary.nisabValue > 0 ? Math.min(summary.net / summary.nisabValue, 1) : 0;
  // Ayar yalnızca kasada bilezik varken anlamlı.
  const hasJewelry = useMemo(
    () =>
      holdings.some((h) => {
        const gold = getGoldAsset(h.assetId);
        return !!gold && goldAssetGroup(gold) === 'bilezik';
      }),
    [holdings],
  );
  const firstPurchase = useMemo(() => {
    const times = holdings.map((h) => Date.parse(h.boughtAt)).filter(Number.isFinite);
    return times.length ? Math.min(...times) : null;
  }, [holdings]);
  // Ekran açıldığı an; kalan gün sayımı ekran açıkken değişmez.
  const [openedAt] = useState(() => Date.now());
  const since = settings.nisabSince ? Date.parse(settings.nisabSince) : null;
  const year = since != null && Number.isFinite(since) ? zakatYear(since, openedAt) : null;
  const daysLeft = year ? Math.max(Math.ceil((year.next - openedAt) / DAY_MS), 0) : 0;

  const setSince = (time: number) => {
    const d = new Date(time);
    d.setHours(12, 0, 0, 0);
    update({ nisabSince: d.toISOString() });
  };

  const toggleReminder = async (on: boolean) => {
    if (on && !isPremium) {
      openPaywall('zakat');
      return;
    }
    if (on && !settings.nisabSince) {
      appAlert('Önce tarihi seç', 'Hatırlatma, nisaba ulaştığın günden bir hicri yıl sonrasına kurulur.');
      return;
    }
    const ok = await setReminder(on);
    if (!ok) appAlert('Bildirim izni gerekli', 'Hatırlatma için Ayarlar’dan Altın Kasam bildirimlerine izin ver.');
  };

  const savePayment = () => {
    const amount = parseDecimalTr(paymentText || numberToInput(summary.dueTry));
    if (!Number.isFinite(amount) || amount <= 0) {
      appAlert('Tutar gir', 'Verdiğin zekât tutarını TL olarak yaz.');
      return;
    }
    addPayment(amount);
    setPaymentText('');
  };

  return (
    <Screen webWidth="readable" scroll keyboardInsets>
      <Stack.Screen
        options={{
          headerRight: () => <InfoButton label="Zekât hesabı hakkında" onPress={() => setInfoOpen(true)} />,
        }}
      />
      <ZakatHeroArt />
      {/* Özet: bu yılki zekât tutarı ve nisaba göre durum. */}
      <View style={styles.hero}>
        <AppText variant="caption" tone="secondary">
          {summary.aboveNisab ? 'Bu yılki zekâtın' : 'Zekât durumu'}
        </AppText>
        {!priced ? (
          <AppText variant="h1">Fiyatlar yükleniyor…</AppText>
        ) : summary.aboveNisab ? (
          <>
            <AppText variant="h1" style={styles.heroValue}>
              {money(summary.dueTry)}
            </AppText>
            <AppText variant="body" tone="secondary">
              {`≈ ${formatGrams(summary.dueGrams)} altın · net varlığın %2,5’i`}
            </AppText>
          </>
        ) : (
          <>
            <AppText variant="h1" style={styles.heroValue}>
              Nisabın altında
            </AppText>
            <AppText variant="body" tone="secondary">
              {`Zekât düşmüyor. Nisaba ${money(Math.max(summary.nisabValue - summary.net, 0))} kaldı.`}
            </AppText>
          </>
        )}
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityLabel="Nisaba göre net varlık"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(ratio * 100),
          }}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${Math.round(ratio * 100)}%`,
                backgroundColor: summary.aboveNisab ? colors.semantic.up : colors.brand.gold,
              },
            ]}
          />
        </View>
        <AppText variant="caption" tone="tertiary">
          {priced
            ? `Nisap: ${formatGrams(summary.nisabGrams)} altın = ${money(summary.nisabValue)} (gram ${money(summary.gramPrice)})`
            : `Nisap: ${formatGrams(summary.nisabGrams)} altın`}
        </AppText>
      </View>

      <SectionHeader title="Zekâta tabi varlıklar" />
      <View style={styles.table}>
        {summary.lines.length ? (
          summary.lines.map((line) => (
            <View key={line.id} style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="body">{line.label}</AppText>
                <AppText variant="caption" tone="tertiary">
                  {line.detail}
                </AppText>
              </View>
              <AppText variant="bodyStrong">{money(line.value)}</AppText>
            </View>
          ))
        ) : (
          <View style={styles.row}>
            <AppText variant="body" tone="secondary" style={styles.flex}>
              Kasan boş. Altın ekle ya da aşağıya kasa dışı varlıklarını yaz.
            </AppText>
          </View>
        )}
        {summary.debts > 0 ? (
          <View style={styles.row}>
            <AppText variant="body" style={styles.flex}>
              Borçlar
            </AppText>
            <AppText variant="bodyStrong" tone="down">
              {`−${money(summary.debts)}`}
            </AppText>
          </View>
        ) : null}
        <View style={styles.row}>
          <AppText variant="bodyStrong" style={styles.flex}>
            Net
          </AppText>
          <AppText variant="bodyStrong">{money(summary.net)}</AppText>
        </View>
      </View>
      {summary.excluded.length ? (
        <AppText variant="caption" tone="tertiary">
          {`Sayılmayanlar: ${summary.excluded.join(', ')}`}
        </AppText>
      ) : null}
      {hasJewelry ? (
        <View style={styles.toggle}>
          <AppText variant="body" style={styles.flex}>
            Bileziği dahil et
          </AppText>
          <Switch
            value={settings.includeJewelry}
            onValueChange={(v) => update({ includeJewelry: v })}
            accessibilityLabel="Bileziği zekâta dahil et"
          />
        </View>
      ) : null}

      <SectionHeader title="Kasa dışı varlıklar ve borçlar" />
      <View style={styles.table}>
        {EXTRA_FIELDS.map((field) => (
          <AmountRow
            key={field.key}
            field={field}
            value={settings.extras[field.key]}
            onChange={(n) => update({ extras: { ...settings.extras, [field.key]: n } })}
          />
        ))}
      </View>

      <SectionHeader title="Zekât yılı" />
      {year && since != null ? (
        <View style={styles.table}>
          <View style={styles.row}>
            <AppText variant="body" tone="secondary" style={styles.flex}>
              Nisaba ulaşma
            </AppText>
            <DateText time={since} />
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="body" tone="secondary">
                Sonraki zekât günü
              </AppText>
              <AppText variant="caption" tone="gold">
                {daysLeft === 0 ? 'Bugün' : `${daysLeft} gün kaldı`}
              </AppText>
            </View>
            <DateText time={year.next} />
          </View>
        </View>
      ) : (
        <AppText variant="body" tone="secondary">
          Nisaba ulaştığın günü seç.
        </AppText>
      )}
      <View style={styles.chips}>
        <Pressable onPress={() => setSince(Date.now())} style={styles.chip} accessibilityRole="button">
          <AppText variant="caption" tone="gold">
            Bugün
          </AppText>
        </Pressable>
        {firstPurchase ? (
          <Pressable onPress={() => setSince(firstPurchase)} style={styles.chip} accessibilityRole="button">
            <AppText variant="caption" tone="gold">
              {`İlk alımım · ${formatDate(firstPurchase)}`}
            </AppText>
          </Pressable>
        ) : null}
        {settings.nisabSince ? (
          <Pressable
            onPress={() => update({ nisabSince: null, reminder: false })}
            style={styles.chip}
            accessibilityRole="button"
          >
            <AppText variant="caption" tone="secondary">
              Sıfırla
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.toggle}>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <AppText variant="body">Zekât günü hatırlatması</AppText>
            {!isPremium ? <ProMark /> : null}
          </View>
        </View>
        <Switch
          value={isPremium && settings.reminder}
          onValueChange={(v) => void toggleReminder(v)}
          accessibilityLabel="Zekât günü hatırlatması"
        />
      </View>

      <SectionHeader title="Verdiğim zekâtlar" pro={!isPremium} />
      {isPremium ? (
        <>
          <View style={styles.paymentRow}>
            <View style={[styles.amountBox, styles.flex]}>
              <TextInput
                value={paymentText}
                onChangeText={(t) => setPaymentText(formatDecimalInput(t, paymentText))}
                keyboardType="decimal-pad"
                placeholder={summary.dueTry > 0 ? numberToInput(summary.dueTry) : 'Tutar'}
                placeholderTextColor={colors.text.tertiary}
                style={[styles.amountInput, styles.paymentInput]}
                accessibilityLabel="Verilen zekât tutarı (₺)"
              />
              <AppText variant="body" tone="secondary" style={styles.unit}>
                ₺
              </AppText>
            </View>
            <AppButton label="Bugün verdim" onPress={savePayment} />
          </View>
          <PaymentHistory
            payments={settings.payments}
            onRemove={(p) =>
              appAlert('Kaydı sil', `${formatDate(Date.parse(p.paidAt))} · ${money(p.amountTry)} silinsin mi?`, [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Sil',
                  style: 'destructive',
                  onPress: () => removePayment(p.id),
                },
              ])
            }
          />
        </>
      ) : (
        <View style={styles.locked}>
          <AppText variant="body" tone="secondary">
            Verdiğin zekâtları işaretle, yıllık geçmişini tut.
          </AppText>
          <AppButton label="Pro ile kaydet" variant="secondary" onPress={() => openPaywall('zakat')} />
        </View>
      )}

      <InfoSheet visible={infoOpen} onClose={() => setInfoOpen(false)} {...ZAKAT_INFO} />
    </Screen>
  );
}

const stylesStatic = StyleSheet.create({
  dateText: { alignItems: 'flex-end', gap: 1 },
});

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  hero: { gap: 6, paddingVertical: paddings.xs },
  heroValue: { color: colors.text.primary },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.surface.muted,
    marginTop: paddings.xs,
  },
  fill: { height: 8, borderRadius: 4 },
  // Kart yerine ince çizgilerle ayrılmış düz tablo (Kasam özetiyle aynı dil).
  table: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border.subtle,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingVertical: paddings.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.subtle,
  },
  subRow: { paddingVertical: paddings.xs, paddingLeft: paddings.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: paddings.xs },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 120,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.surface.elevated,
    borderRadius: radii.md,
    paddingHorizontal: paddings.sm,
  },
  amountInput: {
    flex: 1,
    paddingVertical: paddings.xs,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'right',
    color: colors.text.primary,
  },
  paymentInput: { textAlign: 'left' },
  unit: { marginLeft: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: paddings.sm,
    paddingVertical: paddings.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
    backgroundColor: colors.surface.elevated,
  },
  paymentRow: { flexDirection: 'row', alignItems: 'center', gap: paddings.sm },
  locked: { gap: paddings.sm },
}));
