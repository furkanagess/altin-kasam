import { makeStyles, paddings, useTheme } from '@/src/core/theme';
import { AppButton } from '@/src/widgets/atoms/AppButton';
import { AppText } from '@/src/widgets/atoms/AppText';
import { useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Linking, Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

type Props = { url: string };

/** WebView içinde açılabilen adresler; diğerleri (tel:, mailto:, market:, intent:) sistemde açılır. */
const IN_VIEW = /^(https?:|about:|data:|blob:)/i;
const ORIGIN_WHITELIST = ['http://*', 'https://*', 'about:*', 'data:*', 'blob:*'];
/** Render süreci üst üste çökerse yeniden denemek yerine hata ekranı gösterilir. */
const MAX_RENDER_RESTARTS = 2;

/** Android `intent://` linkinin tarayıcı yedeği (`S.browser_fallback_url`), yoksa null. */
function intentFallback(url: string): string | null {
  const match = /[#;]S\.browser_fallback_url=([^;]+)/.exec(url);
  if (!match) return null;
  try {
    const fallback = decodeURIComponent(match[1]);
    return /^https?:\/\//i.test(fallback) ? fallback : null;
  } catch {
    return null;
  }
}

/** Uygulama dışı adresleri sessizce açmayı dener; açılamazsa hiçbir şey yapmaz, asla fırlatmaz. */
function openExternally(url: string) {
  const target = url.startsWith('intent:') ? intentFallback(url) : url;
  if (!target) return;
  Linking.openURL(target).catch(() => {});
}

/** Sayfayı uygulamanın içinde, uygulama başlığı altında açar; üstte yükleme çubuğu. */
export function InAppBrowser({ url }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const webRef = useRef<ComponentRef<typeof WebView>>(null);
  const canGoBack = useRef(false);
  const restarts = useRef(0);
  const lastProgress = useRef(0);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  // Değişince WebView baştan kurulur: çöken render sürecinden ve hata ekranından dönüş.
  const [instance, setInstance] = useState(0);

  // Android geri tuşu önce sayfa geçmişinde geri gider, geçmiş bitince ekranı kapatır.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!canGoBack.current || failed) return false;
        webRef.current?.goBack();
        return true;
      });
      return () => sub.remove();
    }, [failed]),
  );

  const restart = useCallback(() => {
    lastProgress.current = 0;
    canGoBack.current = false;
    setProgress(0);
    setFailed(false);
    setInstance((n) => n + 1);
  }, []);

  // Her yükleme olayı yerine yalnızca belirgin değişimlerde yeniden çizilir.
  const onLoadProgress = useCallback((p: number) => {
    const next = Math.round(p * 20) / 20;
    if (next === lastProgress.current) return;
    lastProgress.current = next;
    setProgress(next);
  }, []);

  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    if (IN_VIEW.test(req.url)) return true;
    // iOS bu olayı iframe'ler (reklam vb.) için de verir; yalnızca ana sayfa gezinmesi dışarı açılır.
    if (req.isTopFrame !== false) openExternally(req.url);
    return false;
  }, []);

  // Android: WebView render süreci çökerse (bellek baskısı, WebView güncellemesi) olay işlenmezse
  // uygulamanın tamamı kapanır. İşlenince yalnızca bu görünüm yeniden kurulur.
  const onRenderProcessGone = useCallback(() => {
    if (restarts.current >= MAX_RENDER_RESTARTS) {
      setFailed(true);
      return;
    }
    restarts.current += 1;
    restart();
  }, [restart]);

  if (failed) {
    return (
      <View style={[styles.root, styles.error]}>
        <AppText variant="bodyStrong" style={styles.center}>
          Sayfa açılamadı
        </AppText>
        <AppText variant="caption" tone="secondary" style={styles.center}>
          Bağlantını kontrol edip yeniden deneyebilir ya da haberi tarayıcıda açabilirsin.
        </AppText>
        <View style={styles.actions}>
          <AppButton
            label="Yeniden dene"
            onPress={() => {
              restarts.current = 0;
              restart();
            }}
          />
          <AppButton
            label="Tarayıcıda aç"
            variant="secondary"
            onPress={() => {
              WebBrowser.openBrowserAsync(url).catch(() => openExternally(url));
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {progress < 1 ? (
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${Math.max(progress, 0.05) * 100}%` }]} />
        </View>
      ) : null}
      <WebView
        key={instance}
        ref={webRef}
        source={{ uri: url }}
        style={styles.web}
        originWhitelist={ORIGIN_WHITELIST}
        onShouldStartLoadWithRequest={onShouldStart}
        onLoadProgress={(e) => onLoadProgress(e.nativeEvent.progress)}
        onNavigationStateChange={(nav) => {
          canGoBack.current = nav.canGoBack;
        }}
        // Ana sayfa yüklenemezse (ağ yok, DNS) boş beyaz ekran yerine yeniden dene ekranı.
        onError={() => setFailed(true)}
        onRenderProcessGone={onRenderProcessGone}
        // iOS karşılığı: içerik süreci sonlanınca sayfa yeniden yüklenir.
        onContentProcessDidTerminate={() => webRef.current?.reload()}
        allowsBackForwardNavigationGestures
        // Yalnızca iOS: Android'de "normal" dizesi native'e çevrilmeden gider ve Double beklendiği için çöker.
        decelerationRate={Platform.OS === 'ios' ? 'normal' : undefined}
        setSupportMultipleWindows={false}
        startInLoadingState={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowFileAccess={false}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        containerStyle={{ backgroundColor: colors.surface.canvas }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  track: { height: 2, backgroundColor: colors.brand.goldSoft },
  bar: { height: 2, backgroundColor: colors.brand.gold },
  web: { flex: 1 },
  error: { justifyContent: 'center', padding: paddings.screen, gap: paddings.sm },
  center: { textAlign: 'center' },
  actions: { gap: paddings.sm, marginTop: paddings.md },
}));
