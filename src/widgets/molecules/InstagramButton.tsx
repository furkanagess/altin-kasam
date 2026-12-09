import { makeStyles, paddings, radii } from '@/src/core/theme';
import { AppText } from '@/src/widgets/atoms/AppText';
import { InstagramGradientFill, InstagramIcon } from '@/src/widgets/atoms/InstagramIcon';
import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

/** Instagram'a götüren ana düğme: marka gradyanı, beyaz logo ve yazı; dışarı açıldığı için sağda ↗. */
export function InstagramButton({ label, onPress, style }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, style]}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint="Instagram’da açılır"
    >
      <InstagramGradientFill radius={radii.lg} />
      <View style={styles.content}>
        <InstagramIcon variant="mono" size={20} />
        <AppText variant="bodyStrong" style={styles.label}>
          {label}
        </AppText>
        <AppText variant="bodyStrong" style={styles.external} accessibilityElementsHidden>
          ↗
        </AppText>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  button: { height: 52, borderRadius: radii.lg, overflow: 'hidden', justifyContent: 'center' },
  pressed: { opacity: 0.88 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: paddings.xs },
  label: { color: '#FFFFFF' },
  external: { color: '#FFFFFF', opacity: 0.85 },
}));
