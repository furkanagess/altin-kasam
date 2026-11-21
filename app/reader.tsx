import { InAppBrowser } from '@/src/widgets/organisms/InAppBrowser';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

/** Rota parametresi dizi gelebilir (tekrarlanan anahtar); ilk değer alınır. */
const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

/** Yalnızca geçerli http(s) adresleri açılır; bozuk veya başka şemalı adresler reddedilir. */
function toSafeUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Haberin asıl kaynağı, uygulamadan çıkmadan; başlıkta kaynak adı. */
export default function ReaderScreen() {
  const params = useLocalSearchParams<{ url?: string | string[]; title?: string | string[] }>();
  const safeUrl = toSafeUrl(first(params.url));
  const title = first(params.title);
  return (
    <>
      <Stack.Screen options={{ title: title || 'Haber' }} />
      {safeUrl ? (
        <InAppBrowser url={safeUrl} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <AppText tone="secondary">Bu haberin bağlantısı açılamıyor.</AppText>
        </View>
      )}
    </>
  );
}
