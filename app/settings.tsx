import { WebAdLayout } from '@/src/widgets/molecules/WebAdLayout';
import { openUrlSafely } from '@/src/core/linking/openUrlSafely';
import { APP_LANDING_URL } from '@/src/core/constants/stores';
import { useBreakpoint } from '@/src/core/theme/web';
import { LEGAL_LINKS } from '@/src/core/constants/premium';
import { FONT_SCALES, makeStyles, paddings, radii, useTheme, type ThemePreference } from '@/src/core/theme';
import { useGoal } from '@/src/viewmodels/goal/GoalProvider';
import { TOUR_ENABLED } from '@/src/core/constants/tour';
import { useTour } from '@/src/viewmodels/tour/TourProvider';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { AppText } from '@/src/widgets/atoms/AppText';
import { ProMark } from '@/src/widgets/atoms/ProMark';
import { AccountLinkSection } from '@/src/widgets/organisms/AccountLinkSection';
import { CrownIcon } from '@/src/widgets/molecules/HeaderActions';
import { PaywallHero } from '@/src/widgets/organisms/PaywallHero';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAccount } from '@/src/viewmodels/account/AccountProvider';
import { Screen } from '@/src/widgets/atoms/Screen';
import { ThemePreferenceIcon } from '@/src/widgets/atoms/ThemePreferenceIcon';
import { useCommunityViewModel } from '@/src/viewmodels/community/CommunityProvider';
import { router } from 'expo-router';
import { notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';
import { dailyBriefRepository } from '@/src/data/repositories/dailyBriefRepository';
import { weeklyAnalysisAlertRepository } from '@/src/data/repositories/weeklyAnalysisAlertRepository';
import { weeklySummaryRepository } from '@/src/data/repositories/weeklySummaryRepository';
import { usePortfolioViewModel } from '@/src/viewmodels/portfolio/PortfolioProvider';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

const IS_WEB = Platform.OS === 'web';

function SettingsRow({
  title,
  detail,
  pro,
  onPress,
}: {
  title: string;
  detail?: string;
  pro?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={pro ? `${title}, Pro` : title}
    >
      <View style={styles.rowText}>
        <View style={styles.rowTitle}>
          <AppText variant="bodyStrong">{title}</AppText>
          {pro ? <ProMark /> : null}
        </View>
        {detail ? (
          <AppText variant="caption" tone="secondary">
            {detail}
          </AppText>
        ) : null}
      </View>
      <AppText variant="bodyStrong" tone="tertiary">›</AppText>
    </Pressable>
  );
}

const BANNER_HEIGHT = 184;
/** Banner'da tek bakışta okunan en güçlü üç Pro faydası. */
const BANNER_PERKS = ['Sınırsız alarm ve kasa', 'Günlük piyasa yönü', 'Fed ve TCMB takvimi'] as const;

type MembershipAction = { label: string; onPress: () => void; loading?: boolean };

/**
 * Üyelik kartı: tek satırda plan durumu + ana eylem, altında ikincil bağlantılar. Ücretsiz planda
 * kartın tamamı ödeme ekranını, Pro'da avantajlar ekranını açar.
 */
function MembershipCard({
  isPremium,
  configured,
  onUpgrade,
}: {
  isPremium: boolean;
  configured: boolean;
  onUpgrade: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [heroWidth, setHeroWidth] = useState(0);

  if (!isPremium) {
    // Ücretsiz plan: ödeme ekranındaki görselle tek bir "Pro'ya geç" alanı.
    return (
      <Pressable
        onPress={onUpgrade}
        onLayout={(e) => setHeroWidth(Math.round(e.nativeEvent.layout.width))}
        style={({ pressed }) => [styles.proBanner, pressed && styles.bannerPressed]}
        accessibilityRole="button"
        accessibilityLabel="Altın Kasam Pro’ya geç"
      >
        {heroWidth > 0 ? (
          // Madalyon sağda; solda okunurluk için koyu geçiş üstünde değer önerisi ve eylem.
          <PaywallHero width={heroWidth} height={BANNER_HEIGHT} focusX={0.8}>
            <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
              <Defs>
                <LinearGradient id="proBannerFade" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#0B0D12" stopOpacity={0.92} />
                  <Stop offset="0.55" stopColor="#0B0D12" stopOpacity={0.55} />
                  <Stop offset="0.8" stopColor="#0B0D12" stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#proBannerFade)" />
            </Svg>
            <View style={styles.bannerContent} pointerEvents="none">
              <Text style={styles.bannerTitle} numberOfLines={2}>
                Piyasayı bir adım önden takip et
              </Text>
              <View style={styles.bannerPerks}>
                {BANNER_PERKS.map((perk) => (
                  <View key={perk} style={styles.bannerPerk}>
                    <Svg width={12} height={12} viewBox="0 0 24 24">
                      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={colors.brand.gold} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                    <Text style={styles.bannerPerkText}>{perk}</Text>
                  </View>
                ))}
              </View>
              <View style={[styles.upgradePill, styles.bannerPill]}>
                <Text style={styles.upgradePillText}>Pro’ya geç</Text>
                <Text style={styles.upgradePillText}>→</Text>
              </View>
            </View>
          </PaywallHero>
        ) : (
          <View style={styles.heroPlaceholder} />
        )}
      </Pressable>
    );
  }

  const actions: MembershipAction[] = configured
    ? [
        { label: 'Aboneliği yönet', onPress: () => router.push('/manage-subscription') },
      ]
    : [];

  return (
    <View style={[styles.memberCard, isPremium && styles.memberCardPro]}>
      <Pressable
        onPress={isPremium ? () => router.push('/premium-benefits') : onUpgrade}
        style={({ pressed }) => [styles.memberMain, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={isPremium ? 'Pro aktif, avantajlarını gör' : 'Ücretsiz plan, Pro’ya geç'}
      >
        <View style={[styles.memberIcon, isPremium && styles.memberIconPro]}>
          <CrownIcon color={isPremium ? colors.text.onGold : colors.brand.goldDeep} filled={isPremium} size={20} />
        </View>
        <View style={styles.rowText}>
          <AppText variant="bodyStrong">{isPremium ? 'Pro aktif' : 'Ücretsiz plan'}</AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {isPremium ? 'Tüm özellikler açık' : 'Sınırsız alarm ve kasa Pro’da'}
          </AppText>
        </View>
        {isPremium ? (
          <AppText variant="bodyStrong" tone="tertiary">›</AppText>
        ) : (
          <View style={styles.upgradePill}>
            <Text style={styles.upgradePillText}>Pro’ya geç</Text>
          </View>
        )}
      </Pressable>
      {actions.length ? (
        <View style={styles.memberActions}>
          {actions.map((action, index) => (
            <React.Fragment key={action.label}>
              {index > 0 ? <View style={styles.memberActionDivider} /> : null}
              <Pressable
                onPress={action.loading ? undefined : action.onPress}
                style={({ pressed }) => [styles.memberAction, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                <AppText variant="caption" tone="gold" style={styles.memberActionText}>
                  {action.loading ? 'Yükleniyor…' : action.label}
                </AppText>
              </Pressable>
            </React.Fragment>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'Sistem' },
  { id: 'light', label: 'Açık' },
  { id: 'dark', label: 'Koyu' },
];

function ThemePicker() {
  const styles = useStyles();
  const { preference, setPreference, colors } = useTheme();
  return (
    <View style={styles.segments} role="radiogroup" aria-label="Görünüm">
      {THEME_OPTIONS.map((option) => {
        const selected = option.id === preference;
        return (
          <Pressable
            key={option.id}
            onPress={() => setPreference(option.id)}
            style={[styles.segment, selected && styles.segmentSelected]}
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
          >
            <ThemePreferenceIcon
              preference={option.id}
              color={selected ? colors.brand.goldDeep : colors.text.secondary}
            />
            <AppText variant="bodyStrong" tone={selected ? 'gold' : 'primary'}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Yazı boyutu: seçenekler kendi boyutunda gösterilir. */
function FontScalePicker() {
  const styles = useStyles();
  const { fontScale, setFontScale } = useTheme();
  return (
    <View style={styles.fontBlock}>
      <View style={styles.segments} role="radiogroup" aria-label="Yazı boyutu">
        {FONT_SCALES.map((option) => {
          const selected = option.id === fontScale;
          return (
            <Pressable
              key={option.id}
              onPress={() => setFontScale(option.id)}
              style={[styles.segment, selected && styles.segmentSelected]}
              role="radio"
              aria-checked={selected}
              aria-label={`Yazı boyutu ${option.label}`}
            >
              {/* Önizleme harfi sabit boyutta ölçeklenir; AppText kullanılmaz ki seçenekler kendi boyutunu göstersin. */}
              <Text style={[styles.fontGlyph, { fontSize: 18 * option.factor }, selected && styles.fontGlyphSelected]}>Aa</Text>
              <AppText variant="caption" tone={selected ? 'gold' : 'secondary'} style={styles.fontLabel}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const styles = useStyles();
  const { isPremium, configured, openPaywall } = useSubscription();
  const { goal } = useGoal();
  const { start: startTour } = useTour();
  const wideWeb = useBreakpoint() !== 'compact';
  const hasHoldings = usePortfolioViewModel().holdings.length > 0;
  const [weeklySummary, setWeeklySummary] = useState(true);
  const [dailyBrief, setDailyBrief] = useState(true);
  const [weeklyAlert, setWeeklyAlert] = useState(true);
  useEffect(() => {
    let alive = true;
    void weeklySummaryRepository.isEnabled().then((on) => {
      if (alive) setWeeklySummary(on);
    });
    void dailyBriefRepository.isEnabled().then((on) => {
      if (alive) setDailyBrief(on);
    });
    void weeklyAnalysisAlertRepository.isEnabled().then((on) => {
      if (alive) setWeeklyAlert(on);
    });
    return () => {
      alive = false;
    };
  }, []);
  const toggleWeeklySummary = async (on: boolean) => {
    setWeeklySummary(on);
    await weeklySummaryRepository.setEnabled(on);
    await weeklySummaryRepository.sync(hasHoldings);
  };
  const { followedSources } = useCommunityViewModel();
  const toggleDailyBrief = async (on: boolean) => {
    setDailyBrief(on);
    await dailyBriefRepository.setEnabled(on);
    if (on) await notificationsDatasource.ensurePermission();
    await dailyBriefRepository.sync();
  };
  const toggleWeeklyAlert = async (on: boolean) => {
    if (!isPremium) {
      openPaywall('weekly');
      return;
    }
    setWeeklyAlert(on);
    await weeklyAnalysisAlertRepository.setEnabled(on);
    if (on) await notificationsDatasource.ensurePermission();
    await weeklyAnalysisAlertRepository.sync(isPremium);
  };
  const accountLinking = useAccount();
  const showAccount =
    accountLinking.configured &&
    (accountLinking.account !== null || accountLinking.googleAvailable || accountLinking.appleAvailable);

  return (
    <Screen webWidth="full" scroll>
      {/* Geniş ekranda ayarlar sol menüye dayalı (okunabilir genişlikte), sağda reklam alanı. */}
      <WebAdLayout adId="settings-right" maxWidth={720}>
      {showAccount ? (
        <>
          <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>HESAP</AppText>
          <AccountLinkSection />
        </>
      ) : null}

      <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>ÜYELİK</AppText>
      <MembershipCard
        isPremium={isPremium}
        configured={configured}
        onUpgrade={() => openPaywall()}
      />

      <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>GÖRÜNÜM</AppText>
      <ThemePicker />

      <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>YAZI BOYUTU</AppText>
      <FontScalePicker />

      <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>UYGULAMA</AppText>
      <View style={styles.card}>
        {IS_WEB ? (
          <>
            <SettingsRow
              title="Uygulamayı indir"
              detail="Alarmlar, widget ve bildirimler telefonda da çalışsın"
              onPress={() => void openUrlSafely(APP_LANDING_URL)}
            />
            <View style={styles.divider} />
          </>
        ) : null}
        <SettingsRow
          title="Ana ekran widget’ı"
          detail="Gram altın ücretsiz; tür seçimi ve orta boy Pro’da"
          onPress={() => router.push('/widget')}
        />
        <View style={styles.divider} />
        <SettingsRow
          title="Haber kaynakları"
          detail={followedSources.size ? `${followedSources.size} kaynak takip ediliyor` : 'Takip ettiğin kaynaktan haber gelince bildirim'}
          onPress={() => router.push('/sources')}
        />
        {/* Haftalık özet planlı yerel bildirimdir; web'de planlı bildirim yoktur. */}
        {IS_WEB ? null : (
          <>
        <View style={styles.divider} />
        <View style={styles.row}>
          <View style={styles.rowText}>
            <AppText variant="bodyStrong">Haftalık kasa özeti</AppText>
            <AppText variant="caption" tone="secondary">
              Pazar akşamı kasanın haftalık değişimini hatırlatan bildirim
            </AppText>
          </View>
          <Switch
            value={weeklySummary}
            onValueChange={(on) => void toggleWeeklySummary(on)}
            accessibilityLabel="Haftalık kasa özeti bildirimi"
          />
        </View>
        {dailyBriefRepository.isAvailable() ? (
          <>
            <View style={styles.divider} />
            <View style={styles.row}>
              <View style={styles.rowText}>
                <AppText variant="bodyStrong">Günlük altın bildirimi</AppText>
                <AppText variant="caption" tone="secondary">
                  Hafta içi 09.00’da açılış, 23.00’te kapanış fiyatı
                </AppText>
              </View>
              <Switch
                value={dailyBrief}
                onValueChange={(on) => void toggleDailyBrief(on)}
                accessibilityLabel="Günlük altın açılış ve kapanış bildirimi"
              />
            </View>
          </>
        ) : null}
        {weeklyAnalysisAlertRepository.isAvailable() ? (
          <>
            <View style={styles.divider} />
            <View style={styles.row}>
              <View style={styles.rowText}>
                <View style={styles.rowTitle}>
                  <AppText variant="bodyStrong">Yeni haftalık analiz</AppText>
                  {isPremium ? null : <ProMark />}
                </View>
                <AppText variant="caption" tone="secondary">
                  Bu haftanın analizi yayımlanınca bildirim
                </AppText>
              </View>
              <Switch
                value={isPremium && weeklyAlert}
                onValueChange={(on) => void toggleWeeklyAlert(on)}
                accessibilityLabel="Yeni haftalık analiz bildirimi"
              />
            </View>
          </>
        ) : null}
          </>
        )}
        {/* Hediye kodu her planda doğrudan girilebilir; RevenueCat yoksa kod kullanılamaz. */}
        {configured ? (
          <>
            <View style={styles.divider} />
            <SettingsRow
              title="Hediye kodu kullan"
              detail="Kodunu gir, Pro hemen tanımlansın"
              onPress={() => router.push('/redeem')}
            />
          </>
        ) : null}
        <View style={styles.divider} />
        <SettingsRow
          title="Yatırım hedefi"
          detail={goal ? `${goal.grams} g · ${goal.period === 'yearly' ? 'yıllık' : 'aylık'}` : 'Hedef belirlenmedi'}
          onPress={() => router.push('/goal')}
        />
        {/* Tur telefon düzenine göredir; geniş web ekranında ve tur kapalıyken gösterilmez. */}
        {wideWeb || !TOUR_ENABLED ? null : (
          <>
            <View style={styles.divider} />
            <SettingsRow
              title="Uygulama turu"
              detail="Özellikleri adım adım yeniden gez"
              onPress={startTour}
            />
          </>
        )}
        {/* V2 onboarding önizlemesi; yalnızca geliştirme derlemesinde görünür. */}
        {__DEV__ ? (
          <>
            <View style={styles.divider} />
            <SettingsRow
              title="Yeni tanıtım (demo)"
              detail="V2 onboarding önizlemesi, yalnızca geliştirmede"
              onPress={() => router.push('/onboarding-demo')}
            />
          </>
        ) : null}
      </View>

      <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>DESTEK</AppText>
      <View style={styles.card}>
        <SettingsRow
          title="Öneri veya sorun gönder"
          detail="Fikirlerini, sorularını ve karşılaştığın hataları yaz"
          onPress={() => router.push('/support')}
        />
      </View>

      <AppText variant="caption" tone="tertiary" style={styles.sectionTitle}>HAKKINDA</AppText>
      <View style={styles.card}>
        <SettingsRow
          title="Veri kaynakları"
          detail="Fiyat, takvim ve haber kaynakları"
          onPress={() => router.push('/data-sources')}
        />
        {LEGAL_LINKS.terms ? (
          <>
            <View style={styles.divider} />
            <SettingsRow title="Kullanım koşulları" onPress={() => router.push({ pathname: '/reader', params: { url: LEGAL_LINKS.terms, title: 'Kullanım koşulları' } })} />
          </>
        ) : null}
        {LEGAL_LINKS.privacy ? (
          <>
            <View style={styles.divider} />
            <SettingsRow title="Gizlilik politikası" onPress={() => router.push({ pathname: '/reader', params: { url: LEGAL_LINKS.privacy, title: 'Gizlilik politikası' } })} />
          </>
        ) : null}
      </View>

      <AppText variant="caption" tone="tertiary" style={styles.disclaimer}>
        Yatırım tavsiyesi değildir
      </AppText>
      </WebAdLayout>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  segments: { flexDirection: 'row', gap: paddings.xs },
  segment: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: paddings.sm,
    paddingHorizontal: paddings.xxs,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
  segmentSelected: { borderColor: colors.brand.gold, backgroundColor: colors.surface.goldTint },
  fontBlock: { gap: paddings.sm },
  fontGlyph: { fontWeight: '700', color: colors.text.secondary },
  fontGlyphSelected: { color: colors.brand.goldDeep },
  fontLabel: { textAlign: 'center' },
  sectionTitle: { letterSpacing: 0.6, marginBottom: -8 },
  // Kart yerine üstte ve altta ince çizgiyle sınırlanan düz liste; yalnızca Görünüm seçicisi kutulu.
  card: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.subtle,
  },
  proBanner: { position: 'relative' },
  bannerPressed: { opacity: 0.85 },
  heroPlaceholder: { height: BANNER_HEIGHT },
  bannerContent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: paddings.md,
    paddingVertical: paddings.md,
    width: '64%',
    justifyContent: 'center',
    gap: 6,
  },
  bannerTitle: { color: '#FFFFFF', fontSize: 18, lineHeight: 22, fontWeight: '800' },
  bannerPerks: { gap: 3, marginTop: 2 },
  bannerPerk: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerPerkText: { color: 'rgba(255,255,255,0.82)', fontSize: 12.5, fontWeight: '500' },
  bannerPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: paddings.md,
    paddingVertical: 9,
  },
  memberCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
    overflow: 'hidden',
  },
  memberCardPro: { borderColor: colors.brand.goldSoft, backgroundColor: colors.surface.goldTint },
  memberMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingHorizontal: paddings.md,
    paddingVertical: paddings.sm,
  },
  memberIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.goldTint,
  },
  memberIconPro: { backgroundColor: colors.brand.gold },
  upgradePill: {
    paddingHorizontal: paddings.sm,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.brand.gold,
  },
  upgradePillText: { fontSize: 13, fontWeight: '700', color: colors.surface.canvas },
  memberActions: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border.subtle,
  },
  memberAction: { flex: 1, alignItems: 'center', paddingVertical: paddings.sm },
  memberActionText: { fontWeight: '600' },
  memberActionDivider: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: colors.border.subtle },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: paddings.sm,
    paddingVertical: paddings.sm,
  },
  pressed: { opacity: 0.6 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border.subtle },
  disclaimer: { fontSize: 10, fontStyle: 'italic', textAlign: 'center' },
}));
