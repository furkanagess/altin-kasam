import type { HomeWidgetProps } from '@/src/domain/models';
import { Box, Column, Row, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  padding,
  paddingAll,
  size,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

const PriceWidget = (props: HomeWidgetProps) => {
  'widget';
  // Widget çalışma ortamı modül kapsamını görmez; renkler burada tanımlı olmalı.
  const palette = {
    background: '#FFF8EC',
    ink: '#14181F',
    muted: '#5C6573',
    faint: '#8A93A1',
    gold: '#8A6428',
    silver: '#6F7886',
    up: '#1F7A4C',
    upTint: '#E1F2E8',
    down: '#B42318',
    downTint: '#FBE4E1',
  };
  const accent = props.metal === 'silver' ? palette.silver : palette.gold;
  // Uygulamadaki metal rozetiyle aynı renkler: arkada koyu, önde parlak külçe.
  const bar =
    props.metal === 'silver'
      ? {
          badge: '#E6E9EE',
          back: '#9AA3B0',
          front: '#C9CED6',
          shine: '#F4F6F9',
        }
      : {
          badge: '#F6E9C8',
          back: '#C9962B',
          front: '#E3B23C',
          shine: '#FBE7A1',
        };
  // Glance (expo-widgets Android) yalnızca padding/size/fillMax*/background/cornerRadius
  // değiştiricilerini uygular; weight, offset ve spaceBetween yok sayılır. Konumlandırma bu yüzden
  // iç içe Box hizalaması ve padding ile yapılır.
  const bar1 = { start: 4, top: 0, end: 0, bottom: 6 };
  const bar2 = { start: 0, top: 6, end: 2, bottom: 0 };
  const bar3 = { start: 0, top: 3, end: 2, bottom: 0 };
  const icon = (
    <Box contentAlignment="center" modifiers={[size(30, 30), cornerRadius(15), background(bar.badge)]}>
      <Box contentAlignment="center" modifiers={[size(30, 30), padding(bar1.start, bar1.top, bar1.end, bar1.bottom)]}>
        <Box modifiers={[size(13, 6), cornerRadius(2), background(bar.back)]} />
      </Box>
      <Box contentAlignment="center" modifiers={[size(30, 30), padding(bar2.start, bar2.top, bar2.end, bar2.bottom)]}>
        <Box modifiers={[size(16, 7), cornerRadius(2), background(bar.front)]} />
      </Box>
      <Box contentAlignment="center" modifiers={[size(30, 30), padding(bar3.start, bar3.top, bar3.end, bar3.bottom)]}>
        <Box modifiers={[size(10, 2), cornerRadius(1), background(bar.shine)]} />
      </Box>
    </Box>
  );
  const container = [fillMaxSize(), cornerRadius(20), background(palette.background)];
  const inner = [fillMaxSize(), paddingAll(14)];
  // Başlık solda, rozet sağ üstte: rozet ayrı bir katmanda sağa hizalanır, başlık ona yer bırakır.
  const header = (title: string, subtitle: string, titleColor: string, titleSize: number) => (
    <Box modifiers={[fillMaxWidth()]}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 36, 0)]}>
        <Text color={titleColor} maxLines={1} style={{ fontSize: titleSize, fontWeight: '700' }}>
          {title}
        </Text>
        <Text color={palette.faint} maxLines={1} style={{ fontSize: 11, fontWeight: '500' }}>
          {subtitle}
        </Text>
      </Column>
      <Box contentAlignment="topEnd" modifiers={[fillMaxWidth()]}>
        {icon}
      </Box>
    </Box>
  );

  if (props.locked) {
    return (
      <Box modifiers={container}>
        <Box contentAlignment="topStart" modifiers={inner}>
          {header('ALTIN KASAM', props.title, accent, 11)}
        </Box>
        <Box contentAlignment="bottomStart" modifiers={inner}>
          <Column>
            <Text color={palette.ink} style={{ fontSize: 17, fontWeight: '700' }}>
              Uygulamayı aç
            </Text>
            <Text color={palette.muted} maxLines={2} style={{ fontSize: 11 }}>
              Canlı fiyat uygulama açılınca gelir.
            </Text>
          </Column>
        </Box>
      </Box>
    );
  }

  // Arka planda soluk trend çubukları; Glance saydamlık desteklemediği için renkler zemine karışmış hâlde.
  // Glance bir satırda en fazla 10 öğe çizer ve spaceBetween'i yok sayar: trend 10 çubuğa örneklenir,
  // aralık soldaki padding ile verilir ve satır ortalanır.
  const trendColor = props.up ? '#EDEEDF' : '#F9E7DB';
  const trendHeight = 110;
  const source = props.trend ?? [];
  const barCount = Math.min(10, source.length);
  const points =
    barCount > 1
      ? Array.from({ length: barCount }, (_, i) => source[Math.round((i * (source.length - 1)) / (barCount - 1))])
      : [];
  const trend =
    points.length > 1 ? (
      <Box contentAlignment="bottomCenter" modifiers={[fillMaxSize()]}>
        <Row verticalAlignment="bottom" horizontalArrangement="center" modifiers={[height(trendHeight)]}>
          {points.map((y, i) => (
            <Box key={i} modifiers={[padding(i === 0 ? 0 : 9, 0, 0, 0)]}>
              <Box
                modifiers={[size(6, Math.max(4, Math.round(y * trendHeight))), cornerRadius(3), background(trendColor)]}
              />
            </Box>
          ))}
        </Row>
      </Box>
    ) : null;

  return (
    <Box modifiers={container}>
      {trend}
      <Box contentAlignment="topStart" modifiers={inner}>
        {header(props.title, props.subtitle, accent, 12)}
      </Box>
      <Box contentAlignment="bottomStart" modifiers={inner}>
        <Column modifiers={[fillMaxWidth()]}>
          <Text color={palette.ink} maxLines={1} style={{ fontSize: 24, fontWeight: '700' }}>
            {props.price}
          </Text>
          <Box modifiers={[fillMaxWidth(), padding(0, 6, 0, 0)]}>
            <Box contentAlignment="centerStart" modifiers={[fillMaxWidth()]}>
              <Text
                color={props.up ? palette.up : palette.down}
                style={{ fontSize: 11, fontWeight: '700' }}
                modifiers={[cornerRadius(10), background(props.up ? palette.upTint : palette.downTint), padding(7, 3, 7, 3)]}
              >
                {props.change}
              </Text>
            </Box>
            <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth(), padding(0, 3, 0, 0)]}>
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

export default createWidget('PriceWidget', PriceWidget, {
  locked: true,
  metal: 'gold',
  title: 'GRAM ALTIN',
  subtitle: '24 ayar · Alış',
  price: '—',
  change: '',
  up: true,
  trend: [],
  updatedAt: '',
  url: 'altinkasam:///widget',
});
