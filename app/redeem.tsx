import { appAlert } from '@/src/core/dialog/appAlert';
import { makeStyles, paddings, radii, useTheme } from '@/src/core/theme';
import type { RedeemErrorReason } from '@/src/data/datasources/promoCodeDatasource';
import { promoCodeRepository } from '@/src/data/repositories/promoCodeRepository';
import { useSubscription } from '@/src/viewmodels/subscription/SubscriptionProvider';
import { AppButton } from '@/src/widgets/atoms/AppButton';
import { AppText } from '@/src/widgets/atoms/AppText';
import { Screen } from '@/src/widgets/atoms/Screen';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';

const ERRORS: Record<RedeemErrorReason, string> = {
  invalid: 'Kod geçerli görünmüyor. Harfleri ve rakamları kontrol et.',
  not_found: 'Bu kod bulunamadı. Doğru yazdığından emin ol.',
  inactive: 'Bu kod artık kullanılamıyor.',
  expired: 'Bu kodun kullanım süresi dolmuş.',
  used_up: 'Bu kodun kullanım hakkı dolmuş.',
  already_used: 'Bu kodu daha önce kullandın.',
  rate: 'Kısa sürede çok deneme yapıldı. Biraz sonra tekrar dene.',
  unavailable: 'Hediye kodu şu an kullanılamıyor. Uygulamayı yeniden açıp tekrar dene.',
  network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
  server: 'Kod şu an kullanılamadı. Biraz sonra tekrar dene.',
};

function durationLabel(months: number, days: number): string {
  if (months > 0 && days > 0) return `${months} ay ${days} gün`;
  if (months > 0) return `${months} ay`;
  return `${days} gün`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function RedeemScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ code?: string }>();
  const { redeemCode } = useSubscription();
  const [code, setCode] = useState(typeof params.code === 'string' ? params.code : '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const available = promoCodeRepository.available;

  const onRedeem = async () => {
    if (!code.trim()) {
      setError('Hediye kodunu yaz.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      const result = await redeemCode(code);
      if (result.ok) {
        const until = formatDate(result.until);
        appAlert(
          'Pro hediyen tanımlandı',
          `${durationLabel(result.months, result.days)} Pro${until ? ` ${until} tarihine kadar` : ''} açık. Keyfini çıkar!`,
        );
        router.back();
        return;
      }
      setError(ERRORS[result.reason]);
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen webWidth="readable" scroll>
      <View style={styles.group}>
        <AppText variant="h3">Hediye kodun var mı?</AppText>
        <AppText tone="secondary">
          Sana verilen kodu yaz; koddaki süre boyunca Pro özellikleri ücretsiz açılır. Süre bitince otomatik
          olarak ücretsiz plana dönersin, herhangi bir ücret alınmaz.
        </AppText>
      </View>

      <TextInput
        value={code}
        onChangeText={(t) => {
          setCode(t.toUpperCase());
          setError(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        maxLength={40}
        editable={available && !sending}
        returnKeyType="done"
        onSubmitEditing={() => void onRedeem()}
        style={styles.input}
        placeholder="ALTIN2026"
        placeholderTextColor={colors.text.tertiary}
        accessibilityLabel="Hediye kodu"
      />

      {error ? (
        <AppText variant="caption" tone="down">
          {error}
        </AppText>
      ) : null}
      {available ? null : (
        <AppText variant="caption" tone="secondary">
          Hediye kodu bu sürümde kullanılamıyor.
        </AppText>
      )}

      <AppButton
        label="Kodu kullan"
        loading={sending}
        disabled={sending || !available}
        onPress={() => void onRedeem()}
      />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  group: { gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.surface.elevated,
    borderRadius: radii.md,
    paddingHorizontal: paddings.md,
    paddingVertical: paddings.md,
    fontSize: 20,
    letterSpacing: 2,
    textAlign: 'center',
    fontWeight: '600',
    color: colors.text.primary,
  },
}));
