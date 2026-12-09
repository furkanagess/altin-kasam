import { makeStyles, radii, useTheme } from '@/src/core/theme';
import { LockIcon } from '@/src/widgets/atoms/LockIcon';
import React from 'react';
import { View } from 'react-native';

/** Pro gerektiren seçeneklerin yanındaki küçük kilit. Yalnızca özellik kullanıcıya kapalıyken göster. */
export function ProMark() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.mark} pointerEvents="none">
      <LockIcon color={colors.brand.goldDeep} size={10} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  mark: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.brand.goldSoft,
  },
}));
