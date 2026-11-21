import { darkColors, lightColors } from '@/src/core/theme/colors';
import { crashDatasource } from '@/src/data/datasources/crashDatasource';
import { router, type ErrorBoundaryProps } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

type Props = ErrorBoundaryProps & {
  /** Hatanın nerede yakalandığı (Crashlytics bağlamı), ör. "root", "tabs". */
  scope: string;
};

/**
 * Ekran çizilirken oluşan hatada uygulama kapanmak yerine bu ekranı gösterir. Kök düzeyde tema ve
 * diğer provider'lar dışında çizilebildiği için hiçbir provider'a bağlı değildir; renkleri doğrudan
 * paletten alır. Hata Crashlytics'e bir kez bildirilir.
 */
export function AppErrorScreen({ error, retry, scope }: Props) {
  const colors = useColorScheme() === 'dark' ? darkColors : lightColors;
  const [retrying, setRetrying] = useState(false);

  useEffect(() => crashDatasource.recordError(error, `render:${scope}`), [error, scope]);

  const onRetry = async () => {
    setRetrying(true);
    try {
      await retry();
    } catch {
      // Yeniden deneme de başarısızsa ekran yerinde kalır.
    } finally {
      setRetrying(false);
    }
  };

  const goHome = () => {
    try {
      if (router.canDismiss()) router.dismissAll();
      router.replace('/');
    } catch {
      void onRetry();
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface.canvas }]}>
      <Text style={[styles.title, { color: colors.text.primary }]}>Bir şeyler ters gitti</Text>
      <Text style={[styles.body, { color: colors.text.secondary }]}>
        Bu ekran beklenmedik bir hatayla karşılaştı. Kasandaki veriler güvende; yeniden deneyebilirsin.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={retrying ? undefined : () => void onRetry()}
        style={({ pressed }) => [styles.primary, { backgroundColor: colors.brand.gold, opacity: pressed || retrying ? 0.7 : 1 }]}
      >
        <Text style={[styles.primaryText, { color: colors.text.onGold }]}>{retrying ? 'Deneniyor…' : 'Yeniden dene'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={goHome} style={styles.secondary} hitSlop={8}>
        <Text style={[styles.secondaryText, { color: colors.brand.goldDeep }]}>Ana sayfaya dön</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 21, textAlign: 'center', maxWidth: 340 },
  primary: { marginTop: 12, minWidth: 200, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 14, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '700' },
  secondary: { paddingVertical: 8 },
  secondaryText: { fontSize: 15, fontWeight: '600' },
});
