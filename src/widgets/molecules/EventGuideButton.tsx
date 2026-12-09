import { EVENT_GUIDES, eventGuideKey } from '@/src/core/constants/economicEventGuides';
import { makeStyles, radii, useTheme } from '@/src/core/theme';
import type { EconomicEvent } from '@/src/domain/models';
import { AppText } from '@/src/widgets/atoms/AppText';
import { router } from 'expo-router';
import React from 'react';
import { Pressable } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

function InfoIcon({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={2} />
      <Path d="M12 11v6M12 7.2v.1" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

/** Olayın "neden önemli" özetini alt sayfada açar. */
export function openEventGuide(event: Pick<EconomicEvent, 'country' | 'kind'>) {
  router.push({ pathname: '/event-guide', params: { key: eventGuideKey(event) } });
}

type Props = {
  event: Pick<EconomicEvent, 'country' | 'kind'>;
  /** `pill`: "Neden önemli?" etiketli düğme (kartlar); `icon`: yalnızca bilgi simgesi (sıkışık satırlar). */
  variant?: 'pill' | 'icon';
};

/** Takvim kartlarında "bu veri neden önemli" rehberini açan düğme. */
export function EventGuideButton({ event, variant = 'pill' }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const title = EVENT_GUIDES[eventGuideKey(event)]?.title ?? 'Bu veri';

  return (
    <Pressable
      onPress={() => openEventGuide(event)}
      hitSlop={variant === 'icon' ? 12 : 6}
      style={({ pressed }) => [variant === 'pill' && styles.pill, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${title} neden önemli?`}
      accessibilityHint="Verinin altın ve gümüşe etkisini anlatan rehberi açar"
    >
      <InfoIcon color={colors.brand.goldDeep} size={variant === 'pill' ? 13 : 16} />
      {variant === 'pill' ? (
        <AppText variant="caption" style={styles.text}>
          Neden önemli?
        </AppText>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  pressed: { opacity: 0.6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.brand.goldSoft,
  },
  text: { color: colors.brand.goldDeep, fontWeight: '700' },
}));
