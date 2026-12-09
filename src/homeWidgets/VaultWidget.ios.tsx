import type { VaultWidgetProps } from '@/src/domain/models';
import { Capsule, Circle, HStack, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

const VaultWidget = (props: VaultWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  // Widget çalışma ortamı modül kapsamını görmez; renkler ve sabitler burada tanımlı olmalı.
  const palette = {
    background: '#FFF8EC',
    ink: '#14181F',
    muted: '#5C6573',
    faint: '#8A93A1',
    gold: '#8A6428',
    badge: '#F6E9C8',
    dial: '#C9962B',
    track: '#EFE5D2',
    up: '#1F7A4C',
    upTint: '#E1F2E8',
    down: '#B42318',
    downTint: '#FBE4E1',
  };
  // Dağılım çubukları: en büyük pay en koyu altın, sonra açılır.
  const barColors = ['#B8862B', '#D9A93E', '#E8C877', '#C9B796', '#9AA3B0'];
  const BAR_WIDTH = 112;

  const large = environment.widgetFamily === 'systemMedium';
  // Ücretsiz planda küçük boy değerleri gösterir; orta boy (dağılım) Pro tanıtımına döner.
  const proOnly = props.state === 'ready' && props.free === true && large;
  // Sistem kenar boşlukları kapalı (app.json: contentMarginsDisabled); zemin kenardan kenara, yazılar içeride.
  const m = environment.widgetContentMargins;
  const inset = {
    top: m?.top ?? 16,
    bottom: m?.bottom ?? 16,
    leading: m?.leading ?? 16,
    trailing: m?.trailing ?? 16,
  };
  const container = [
    padding(inset),
    containerBackground(palette.background, 'widget'),
    frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' as const }),
    widgetURL(proOnly ? 'altinkasam:///paywall?reason=widget' : props.url),
  ];

  // Uygulama ikonundaki kasa kadranının sade hâli: altın halka, ortada koyu nokta.
  const icon = (
    <ZStack modifiers={[frame({ width: 30, height: 30 }), background(palette.badge, shapes.circle())]}>
      <Circle modifiers={[frame({ width: 16, height: 16 }), foregroundStyle(palette.dial)]} />
      <Circle modifiers={[frame({ width: 5, height: 5 }), foregroundStyle(palette.ink)]} />
    </ZStack>
  );
  // Orta boyda özet sütunu dar; kadran sağ sütunun üstünde boşta kalmasın diye yalnızca tek sütunlu görünümde.
  const headerFor = (withIcon: boolean) => (
    <HStack alignment="top" spacing={6}>
      <VStack alignment="leading" spacing={0}>
        <Text modifiers={[font({ size: 12, weight: 'bold' }), kerning(0.5), foregroundStyle(palette.gold), lineLimit(1)]}>
          KASAM
        </Text>
        <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(palette.faint), lineLimit(1)]}>
          {props.hidden ? 'Tutarlar gizli' : 'Toplam değer'}
        </Text>
      </VStack>
      <Spacer />
      {withIcon ? icon : null}
    </HStack>
  );

  if (props.state !== 'ready' || proOnly) {
    const message =
      props.state === 'locked'
        ? { title: 'Uygulamayı aç', body: 'Kasan uygulama açılınca gelir.' }
        : props.state === 'empty'
          ? { title: 'Kasana altın ekle', body: 'Dokun, ilk varlığını ekle; değeri burada izle.' }
          : { title: 'Orta boy widget Pro’ya özel', body: 'Küçük boy kasa widget’ı ücretsiz. Dağılımı görmek için dokun.' };
    return (
      <VStack alignment="leading" spacing={2} modifiers={container}>
        {headerFor(true)}
        <Spacer />
        <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle(palette.ink), lineLimit(2)]}>
          {message.title}
        </Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(palette.muted), lineLimit(2)]}>{message.body}</Text>
      </VStack>
    );
  }

  const summary = (
    <VStack alignment="leading" spacing={0} modifiers={[frame({ maxHeight: 10000, alignment: 'topLeading' as const })]}>
      {headerFor(!large)}
      <Spacer />
      <Text
        modifiers={[
          font({ size: large ? 28 : 24, weight: 'bold', design: 'rounded' }),
          monospacedDigit(),
          foregroundStyle(palette.ink),
          lineLimit(1),
          minimumScaleFactor(0.5),
        ]}
      >
        {props.total}
      </Text>
      <HStack spacing={6} alignment="center" modifiers={[padding({ top: 6 })]}>
        <Text
          modifiers={[
            font({ size: 11, weight: 'bold' }),
            monospacedDigit(),
            foregroundStyle(props.dayUp ? palette.up : palette.down),
            lineLimit(1),
            minimumScaleFactor(0.7),
            padding({ horizontal: 7, vertical: 3 }),
            background(props.dayUp ? palette.upTint : palette.downTint, shapes.capsule()),
          ]}
        >
          {props.day}
        </Text>
        <Spacer />
      </HStack>
      <HStack spacing={4} alignment="center" modifiers={[padding({ top: 5 })]}>
        <Text
          modifiers={[
            font({ size: 10, weight: 'semibold' }),
            monospacedDigit(),
            foregroundStyle(props.pnlUp ? palette.up : palette.down),
            lineLimit(1),
            minimumScaleFactor(0.7),
          ]}
        >
          {props.pnl}
        </Text>
        <Spacer />
        <Text modifiers={[font({ size: 10, weight: 'medium' }), monospacedDigit(), foregroundStyle(palette.faint)]}>
          {props.updatedAt}
        </Text>
      </HStack>
    </VStack>
  );

  if (!large) {
    return (
      <VStack alignment="leading" spacing={0} modifiers={container}>
        {summary}
      </VStack>
    );
  }

  // Orta boy: solda özet, sağda türlere göre dağılım (en büyük dört tür, kalanı "Diğer").
  return (
    <HStack alignment="top" spacing={18} modifiers={container}>
      {summary}
      <VStack alignment="leading" spacing={9} modifiers={[frame({ minWidth: BAR_WIDTH, maxWidth: BAR_WIDTH, maxHeight: 10000, alignment: 'leading' as const })]}>
        <Text modifiers={[font({ size: 10, weight: 'bold' }), kerning(0.5), foregroundStyle(palette.faint)]}>DAĞILIM</Text>
        {props.groups.map((group, i) => (
          <VStack key={group.label} alignment="leading" spacing={3}>
            <HStack spacing={4}>
              <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(palette.ink), lineLimit(1)]}>
                {group.label}
              </Text>
              <Spacer />
              <Text modifiers={[font({ size: 11, weight: 'semibold' }), monospacedDigit(), foregroundStyle(palette.muted)]}>
                {group.shareText}
              </Text>
            </HStack>
            <ZStack alignment="leading" modifiers={[frame({ width: BAR_WIDTH, height: 4 })]}>
              <Capsule modifiers={[frame({ width: BAR_WIDTH, height: 4 }), foregroundStyle(palette.track)]} />
              <Capsule
                modifiers={[
                  frame({ width: Math.max(4, Math.round(group.share * BAR_WIDTH)), height: 4 }),
                  foregroundStyle(barColors[Math.min(i, barColors.length - 1)]),
                ]}
              />
            </ZStack>
          </VStack>
        ))}
      </VStack>
    </HStack>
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
