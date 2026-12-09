import type { VaultWidgetProps } from '@/src/domain/models';
import { Box, Column, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  padding,
  paddingAll,
  size,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

const VaultWidget = (props: VaultWidgetProps) => {
  'widget';
  // Widget çalışma ortamı modül kapsamını görmez; renkler burada tanımlı olmalı.
  const palette = {
    background: '#FFF8EC',
    ink: '#14181F',
    muted: '#5C6573',
    faint: '#8A93A1',
    gold: '#8A6428',
    badge: '#F6E9C8',
    dial: '#C9962B',
    up: '#1F7A4C',
    upTint: '#E1F2E8',
    down: '#B42318',
    downTint: '#FBE4E1',
  };
  // Uygulama ikonundaki kasa kadranının sade hâli: altın halka, ortada koyu nokta.
  const icon = (
    <Box contentAlignment="center" modifiers={[size(30, 30), cornerRadius(15), background(palette.badge)]}>
      <Box contentAlignment="center" modifiers={[size(16, 16), cornerRadius(8), background(palette.dial)]}>
        <Box modifiers={[size(5, 5), cornerRadius(3), background(palette.ink)]} />
      </Box>
    </Box>
  );
  // Glance (expo-widgets Android) weight, offset ve spaceBetween değiştiricilerini yok sayar;
  // başlık üst katmanda, değerler alt katmanda Box hizalamasıyla konumlanır.
  const container = [fillMaxSize(), cornerRadius(20), background(palette.background)];
  const inner = [fillMaxSize(), paddingAll(14)];
  const header = (
    <Box modifiers={[fillMaxWidth()]}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 36, 0)]}>
        <Text color={palette.gold} maxLines={1} style={{ fontSize: 12, fontWeight: '700' }}>
          KASAM
        </Text>
        <Text color={palette.faint} maxLines={1} style={{ fontSize: 11, fontWeight: '500' }}>
          {props.hidden ? 'Tutarlar gizli' : 'Toplam değer'}
        </Text>
      </Column>
      <Box contentAlignment="topEnd" modifiers={[fillMaxWidth()]}>
        {icon}
      </Box>
    </Box>
  );

  if (props.state !== 'ready') {
    const message =
      props.state === 'empty'
        ? { title: 'Kasana altın ekle', body: 'Uygulamada ilk varlığını ekle; değeri burada izle.' }
        : { title: 'Uygulamayı aç', body: 'Kasan uygulama açılınca gelir.' };
    return (
      <Box modifiers={container}>
        <Box contentAlignment="topStart" modifiers={inner}>
          {header}
        </Box>
        <Box contentAlignment="bottomStart" modifiers={inner}>
          <Column modifiers={[fillMaxWidth()]}>
            <Text color={palette.ink} maxLines={2} style={{ fontSize: 17, fontWeight: '700' }}>
              {message.title}
            </Text>
            <Text color={palette.muted} maxLines={2} style={{ fontSize: 11 }}>
              {message.body}
            </Text>
          </Column>
        </Box>
      </Box>
    );
  }

  return (
    <Box modifiers={container}>
      <Box contentAlignment="topStart" modifiers={inner}>
        {header}
      </Box>
      <Box contentAlignment="bottomStart" modifiers={inner}>
        <Column modifiers={[fillMaxWidth()]}>
          <Text color={palette.ink} maxLines={1} style={{ fontSize: 22, fontWeight: '700' }}>
            {props.total}
          </Text>
          <Box modifiers={[padding(0, 6, 0, 0)]}>
            <Text
              color={props.dayUp ? palette.up : palette.down}
              maxLines={1}
              style={{ fontSize: 11, fontWeight: '700' }}
              modifiers={[cornerRadius(10), background(props.dayUp ? palette.upTint : palette.downTint), padding(7, 3, 7, 3)]}
            >
              {props.day}
            </Text>
          </Box>
          {/* Kâr/zarar solda, saat sağda; kâr metni saate yer bırakır. */}
          <Box modifiers={[fillMaxWidth(), padding(0, 5, 0, 0)]}>
            <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 34, 0)]}>
              <Text color={props.pnlUp ? palette.up : palette.down} maxLines={1} style={{ fontSize: 10, fontWeight: '600' }}>
                {props.pnl}
              </Text>
            </Box>
            <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
              <Text color={palette.faint} style={{ fontSize: 10, fontWeight: '500' }}>
                {props.updatedAt}
              </Text>
            </Box>
          </Box>
        </Column>
      </Box>
    </Box>
  );
};

export default createWidget('VaultWidget', VaultWidget, {
  state: 'locked',
  hidden: false,
  total: '',
  day: '',
  dayUp: true,
  pnl: '',
  pnlUp: true,
  groups: [],
  updatedAt: '',
  url: 'altinkasam:///portfolio',
});
