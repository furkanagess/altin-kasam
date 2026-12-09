import { makeStyles, paddings, radii } from '@/src/core/theme';
import { feedbackDatasource } from '@/src/data/datasources/feedbackDatasource';
import { AppText } from '@/src/widgets/atoms/AppText';
import React, { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

export type AssetSwitcherItem<T extends string> = {
  id: T;
  label: string;
  /** Çipin solundaki küçük rozet (ör. `MetalIcon size={22}`). */
  icon: ReactNode;
  /** Ekran okuyucu için tam ad (ör. "Brent Petrol"); verilmezse `label`. */
  accessibilityLabel?: string;
};

type Props<T extends string> = {
  items: readonly AssetSwitcherItem<T>[];
  value: T;
  onChange: (id: T) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Grafik varlığı seçici: simgeli, yatay kayan çipler (aracı kurum uygulamalarındaki varlık
 * seçicisi gibi). Seçili çip altın dolgulu ve ortaya kaydırılır; seçim değişince hafif titreşim.
 */
export function AssetSwitcher<T extends string>({ items, value, onChange, style }: Props<T>) {
  const styles = useStyles();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const layouts = useRef<Partial<Record<string, { x: number; width: number }>>>({});
  const [barWidth, setBarWidth] = useState(0);

  useEffect(() => {
    const chip = layouts.current[value];
    if (!chip || !barWidth) return;
    scrollRef.current?.scrollTo({ x: Math.max(0, chip.x + chip.width / 2 - barWidth / 2), animated: true });
  }, [value, barWidth]);

  return (
    <View style={style} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        accessibilityRole="tablist"
      >
        {items.map((item) => {
          const active = item.id === value;
          return (
            <Pressable
              key={item.id}
              onLayout={(e) => (layouts.current[item.id] = e.nativeEvent.layout)}
              onPress={() => {
                if (active) return;
                feedbackDatasource.selection();
                onChange(item.id);
              }}
              style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && !active && styles.pressed]}
              accessibilityRole="tab"
              accessibilityLabel={item.accessibilityLabel ?? item.label}
              aria-selected={active}
              hitSlop={{ top: 6, bottom: 6 }}
            >
              {item.icon}
              <AppText variant="bodyStrong" style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { gap: paddings.xs, paddingHorizontal: paddings.screen, paddingVertical: paddings.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 5,
    paddingRight: 14,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.surface.elevated,
  },
  chipActive: { borderColor: colors.brand.gold, backgroundColor: colors.surface.goldTint },
  pressed: { opacity: 0.7 },
  label: { color: colors.text.secondary, fontSize: 14 },
  labelActive: { color: colors.brand.goldDeep },
}));
