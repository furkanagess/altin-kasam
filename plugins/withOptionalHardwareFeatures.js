/**
 * Google Play, manifest'teki bazı ayarlardan zorunlu donanım özelliği çıkarır ve bu özelliği
 * desteklemeyen cihazlarda (tablet, Chromebook, Android XR) uygulamayı yüklenemez gösterir:
 * - `orientation: "portrait"` (screenOrientation) -> android.hardware.screen.portrait
 * - ACCESS_WIFI_STATE izni -> android.hardware.wifi
 * Bu özellikler burada açıkça `required="false"` beyan edilir; uygulama onlarsız da çalışır.
 */
const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL_FEATURES = ['android.hardware.screen.portrait', 'android.hardware.wifi'];

module.exports = function withOptionalHardwareFeatures(config) {
  return withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    const features = manifest['uses-feature'] ?? [];
    for (const name of OPTIONAL_FEATURES) {
      const existing = features.find((f) => f.$['android:name'] === name);
      if (existing) existing.$['android:required'] = 'false';
      else features.push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    manifest['uses-feature'] = features;
    return c;
  });
};
