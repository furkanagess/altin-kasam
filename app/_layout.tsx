import { getGoldAsset } from '@/src/core/constants/goldAssets';
import { HeaderCloseButton } from '@/src/widgets/atoms/HeaderCloseButton';
import { HeaderSupportButton } from '@/src/widgets/atoms/HeaderSupportButton';
import { AppProviders } from '@/src/providers/AppProviders';
import { ThemeProvider, useTheme } from '@/src/core/theme';
import { AddHoldingFab } from '@/src/widgets/organisms/AddHoldingFab';
import { TourOverlay } from '@/src/widgets/organisms/TourOverlay';
import { TourProvider } from '@/src/viewmodels/tour/TourProvider';
import { ProMomentWatcher } from '@/src/viewmodels/engagement/ProMomentWatcher';
import { NetworkBanner } from '@/src/widgets/organisms/NetworkBanner';
import { DialogHost } from '@/src/widgets/organisms/DialogHost';
import { WebModalFrame } from '@/src/widgets/organisms/WebModalFrame';
import { WebSidebar } from '@/src/widgets/organisms/WebSidebar';
import { useBreakpoint } from '@/src/core/theme/web';
import { notificationsDatasource } from '@/src/data/datasources/notificationsDatasource';
import { fcmDatasource } from '@/src/data/datasources/fcmDatasource';
import { crashDatasource } from '@/src/data/datasources/crashDatasource';
import { AppErrorScreen } from '@/src/widgets/organisms/AppErrorScreen';
import { trackUnhandledRejections } from '@/src/core/crash/trackUnhandledRejections';
import { useValueMoments } from '@/src/viewmodels/engagement/useValueMoments';
import { usePortfolioViewModel } from '@/src/viewmodels/portfolio/PortfolioProvider';
import { dailyBriefRepository } from '@/src/data/repositories/dailyBriefRepository';
import { weeklySummaryRepository } from '@/src/data/repositories/weeklySummaryRepository';
import { weeklyAnalysisAlertRepository } from '@/src/data/repositories/weeklyAnalysisAlertRepository';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { analyticsDatasource } from '@/src/data/datasources/analyticsDatasource';
import {
  DarkTheme,
  type ErrorBoundaryProps,
  DefaultTheme,
  router,
  Stack,
  usePathname,
  ThemeProvider as NavigationThemeProvider,
  type Href,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

/** Ekran çizilirken oluşan hata çökme yerine Türkçe hata ekranına düşer; Crashlytics'e ayrıca bildirilir. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <AppErrorScreen {...props} scope="root" />;
}

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync().catch(() => {});
trackUnhandledRejections();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider>
        <AppProviders>
          <RootNavigator />
        </AppProviders>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Geniş web ekranında ortalanmış pencere olarak açılan modal rotalar ve pencere genişliği. */
const WEB_MODALS: Record<string, 'sm' | 'lg'> = {
  goal: 'sm',
  alarm: 'sm',
  'add-holding/index': 'lg',
  'event-guide': 'sm',
};

const WEB_HEADER_TITLE =
  Platform.OS === 'web' ? { headerTitleContainerStyle: { maxWidth: '100%', flexShrink: 1 } } : {};

const SIDEBAR_HIDDEN_ON = ['/onboarding', '/paywall'];

/** Navigasyon (başlıklar, kart zeminleri) ve durum çubuğu seçili temayı izler. */
function RootNavigator() {
  const { colors, scheme } = useTheme();
  const breakpoint = useBreakpoint();
  const wideWeb = breakpoint !== 'compact';
  // Kalıcı sol menü: tam ekran akışlarda (karşılama, Pro satın alma) gösterilmez.
  const pathname = usePathname();
  const showSidebar = wideWeb && !SIDEBAR_HIDDEN_ON.includes(pathname);
  /**
   * Modal rotaların seçenekleri. Geniş web'de rota saydam katman olarak açılır ve kendi başlığını
   * `WebModalFrame` çizer; telefonda ve native'de bugünkü modal sunum korunur.
   */
  const modal = (title: string, closeButton = true) =>
    wideWeb
      ? ({
          title,
          presentation: 'transparentModal',
          headerShown: false,
          animation: 'none',
          contentStyle: { backgroundColor: 'transparent' },
        } as const)
      : ({ title, presentation: 'modal', ...(closeButton ? { headerRight: () => <HeaderCloseButton /> } : null) } as const);
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.brand.gold,
        background: colors.surface.canvas,
        card: colors.surface.canvas,
        text: colors.text.primary,
        border: colors.border.subtle,
      },
    };
  }, [colors, scheme]);

  // Fiyat alarmı ve takip edilen kaynak bildirimleri ilgili ekranı açar.
  // Sunucudan gelen alarm bildirimi `?moment=alarm_triggered` taşır: alarmın çaldığı an Pro anıdır.
  // Haftalık kasa özeti: kasada varlık olduğu sürece pazar akşamı hatırlatma (Ayarlar'dan kapatılır).
  const hasHoldings = usePortfolioViewModel().holdings.length > 0;
  useEffect(() => {
    void weeklySummaryRepository.sync(hasHoldings);
  }, [hasHoldings]);
  // Günlük altın açılış/kapanış bildirimi (sunucudan push): token açılışta kaydedilir/yenilenir.
  useEffect(() => {
    void dailyBriefRepository.sync();
  }, []);
  // iOS'ta Firebase'den (konsol kampanyası, test mesajı) bildirim alabilmek için FCM kaydı.
  // Token geliştirmede yazdırılır: Firebase konsolu → Messaging → "Test mesajı gönder".
  useEffect(() => {
    void fcmDatasource.getToken().then((token) => {
      if (__DEV__ && token) console.log('[fcm] token', token);
    });
  }, []);
  // Yeni haftalık analiz bildirimi (Pro): Pro başlayınca kaydolur, bitince abonelik silinir.
  const { isPremium } = useSubscription();
  useEffect(() => {
    void weeklyAnalysisAlertRepository.sync(isPremium);
  }, [isPremium]);

  // Dinleyici bir kez kurulur: yeniden kurulursa son bildirim tekrar işlenip ekran yeniden açılır.
  const { reach } = useValueMoments();
  const reachRef = useRef(reach);
  useEffect(() => {
    reachRef.current = reach;
  }, [reach]);
  useEffect(
    () =>
      notificationsDatasource.onOpen((path) => {
        const [route, query = ''] = path.split('?');
        const params = new URLSearchParams(query);
        // Hangi bildirimin uygulamayı geri getirdiği (tutunma ölçüsü).
        analyticsDatasource.track({
          name: 'notification_opened',
          kind: params.get('src') ?? (params.get('moment') ? 'alarm' : route || '/'),
        });
        try {
          router.push((route || '/') as Href);
        } catch (e) {
          // Gezinti hazır değilse ya da yol artık yoksa bildirim yalnızca uygulamayı açar.
          crashDatasource.recordError(e, 'notification_open');
        }
        if (params.get('moment') === 'alarm_triggered') {
          void reachRef.current('alarm_triggered', 1200);
        }
      }),
    [],
  );

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <TourProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.shell}>
        {showSidebar ? <WebSidebar collapsed={breakpoint === 'medium'} /> : null}
        <View style={styles.main} role="main">
          <Stack
            screenLayout={({ children, route, options }) => {
              const size = wideWeb ? WEB_MODALS[route.name] : undefined;
              return size ? (
                <WebModalFrame title={typeof options.title === 'string' ? options.title : undefined} size={size}>
                  {children}
                </WebModalFrame>
              ) : (
                children
              );
            }}
            screenOptions={{
              headerStyle: { backgroundColor: colors.surface.canvas },
              headerTintColor: colors.brand.ink,
              headerTitleStyle: { fontWeight: '600' },
              headerBackButtonDisplayMode: 'minimal',
              contentStyle: { backgroundColor: colors.surface.canvas },
          // Web: başlık genişliği pencereden hesaplanır; sunucuda pencere 0 olduğundan başlık negatif
          // genişlikle gizli çiziliyor ve ancak JS gelince görünüyordu (geç LCP). Web'de sabit sınır.
          ...(WEB_HEADER_TITLE as object),
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="onboarding"
              options={{ headerShown: false, gestureEnabled: false }}
            />
            <Stack.Screen
              name="onboarding-demo"
              options={{ headerShown: false, presentation: 'fullScreenModal' }}
            />
            <Stack.Screen
              name="goal"
              options={modal('Yatırım hedefi', false)}
            />
            <Stack.Screen
              name="zakat"
              options={{ title: 'Zekât', presentation: 'card' }}
            />
            <Stack.Screen
              name="insight"
              options={{ title: 'Topluluk beklentisi', presentation: 'card' }}
            />
            <Stack.Screen
              name="settings"
              options={{ title: 'Ayarlar', presentation: 'card', headerRight: () => <HeaderSupportButton /> }}
            />
            <Stack.Screen
              name="widget"
              options={{ title: 'Ana ekran widget’ları', presentation: 'card' }}
            />
            <Stack.Screen
              name="premium-benefits"
              // Paywall tam ekran modal: üstüne "card" itilirse altında kalır; oradan açılınca modal sunulur.
              options={({ route }) =>
                !wideWeb && (route.params as { from?: string } | undefined)?.from === 'paywall'
                  ? modal('Tüm Pro özellikleri')
                  : { title: 'Pro avantajların', presentation: 'card' }
              }
            />
            <Stack.Screen
              name="manage-subscription"
              options={{ title: 'Aboneliği yönet', presentation: 'card' }}
            />
            <Stack.Screen
              name="paywall"
              options={{ title: 'Pro', presentation: 'fullScreenModal', headerShown: false }}
            />
            <Stack.Screen
              name="add-holding/index"
              options={modal('Varlık ekle')}
            />
            <Stack.Screen
              name="alarm"
              options={modal('Fiyat alarmı')}
            />
            <Stack.Screen
              name="gold/[id]"
              // Başlık rota parametresinden: sunucu çıktısında da görünür (ekran içinden verilen başlık
              // yalnızca istemcide uygulanır; boş başlık geç LCP'ye yol açıyordu).
              options={({ route }) => ({
                title: getGoldAsset(String((route.params as { id?: string } | undefined)?.id ?? ''))?.label ?? '',
                presentation: 'card',
              })}
            />
            <Stack.Screen name="metal/[symbol]" options={{ title: '', presentation: 'card' }} />
            <Stack.Screen
              name="analysis/[id]"
              options={{ title: 'Haftalık analiz', presentation: 'card' }}
            />
            <Stack.Screen
              name="economic-event/[id]"
              options={{ title: 'Karar raporu', presentation: 'card' }}
            />
            <Stack.Screen
              name="calendar"
              options={{ title: 'Ekonomik takvim', presentation: 'card' }}
            />
            <Stack.Screen
              name="event-guide"
              // Native alt sayfa, içeriği kadar açılır; web'de ortalanmış pencere.
              options={
                wideWeb
                  ? modal('Veri rehberi')
                  : {
                      title: 'Veri rehberi',
                      presentation: 'formSheet',
                      headerShown: false,
                      sheetAllowedDetents: 'fitToContents',
                      sheetGrabberVisible: true,
                      sheetCornerRadius: 24,
                      contentStyle: { backgroundColor: colors.surface.canvas },
                    }
              }
            />
            <Stack.Screen
              name="holding/[id]"
              options={{ title: 'Varlık detayı', presentation: 'card' }}
            />
            <Stack.Screen
              name="position/[assetId]"
              options={{ title: '', presentation: 'card' }}
            />
            <Stack.Screen
              name="post/[id]"
              options={{ title: '', presentation: 'card' }}
            />
            <Stack.Screen
              name="sources"
              options={{ title: 'Haber kaynakları', presentation: 'card' }}
            />
            <Stack.Screen name="reels" options={{ title: 'Tüm reels özetleri', presentation: 'card' }} />
            <Stack.Screen
              name="reel/[id]"
              options={{ title: 'Altın Kasam’dan', presentation: 'card' }}
            />
            <Stack.Screen name="data-sources" options={{ title: 'Veri kaynakları', presentation: 'card' }} />
            <Stack.Screen name="support" options={{ title: 'Destek', presentation: 'card' }} />
            <Stack.Screen name="redeem" options={{ title: 'Hediye kodu', presentation: 'card' }} />
            <Stack.Screen
              name="share-vault"
              options={{ title: 'Kasamı paylaş', presentation: 'card' }}
            />
            <Stack.Screen
              name="reader"
              options={{ title: '', presentation: 'card' }}
            />
          </Stack>
        </View>
      </View>
      <AddHoldingFab />
      <NetworkBanner />
      <TourOverlay />
      <ProMomentWatcher />
      <DialogHost />
      </TourProvider>
    </NavigationThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Geniş web'de menü ve yığın yan yana; telefonda yalnızca yığın.
  shell: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
});
