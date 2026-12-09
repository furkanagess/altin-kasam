# 06 — Özellik haritası (özellik → dokunulacak dosyalar)

Her özellik için uçtan uca zincir: **Ekran → ViewModel → Repository/Datasource → Sabitler → Sunucu**.

## Canlı fiyatlar (Piyasa)
Ekran `app/(tabs)/index.tsx` → `MarketProvider` → `marketRepository` → `hasfiyatMarketDatasource` → `/api/prices` → `src/server/hasfiyatPrices.ts`.
Canlı akış (yapılandırıldıysa): `MarketProvider` → `marketRepository.startLive` → `priceStreamDatasource` → `relay/` (Hasfiyat WebSocket'ine tek bağlantı). Akış canlıyken REST yoklaması atlanır, koparsa devralır.
Başlık eşleme `hasfiyatPriceMap.ts` (Harem'de olmayan 18 ayar/Reşat gösterilmez). Satır UI `ExpandablePriceRow`. Birim başına son güncelleme saati: `changedAt` (kaynak vermez; `HasfiyatMarketDatasource` fiyat değişince damgalar). Bilgi metinleri `marketInfo.ts` + `InfoSheet`.

## Grafikler
`PriceChart` ← `useMarketChart` / `useGoldRateChart` / `useGoldSilverRatioChart` / `usePortfolioChart` ← `chartHistoryDatasource` → `/api/history`, `/api/history-long`, `/api/brent`.
Periyotlar `TIMEFRAMES` (`app.ts`), Pro sınırı `premium.ts`.

## Kasam (portföy)
`portfolio.tsx`, `add-holding/index.tsx`, `position/[assetId].tsx`, `share-vault.tsx` → `PortfolioProvider` → `portfolioRepository`.
Varlık tanımları `goldAssets.ts`, `portfolioAssets.ts`. CSV dışa aktarma `src/utils/portfolioCsv.ts` (Pro: `FREE_EXPORT_USES`). Ücretsiz kalem sınırı → `useProGate`.

## Yatırım hedefi
`goal.tsx`, Kasam `GoalCard` → `GoalProvider`, `useGoalProgress` → `goalRepository`. Gram karşılığı `gramGoldEquivalent`.

## Zekât (hesap ücretsiz; hatırlatma ve ödeme kaydı Pro)
`zakat.tsx`, Kasam `ZakatEntry` → `ZakatProvider` → `zakatRepository` (nisap 80,18 g, %2,5; değerleme `portfolioRepository.valuePortfolio` TRY). Hicri tarih ve yıldönümü `src/utils/hijri.ts` (`Intl` umalqura). Pro sebebi `zakat` (`premium.ts`).

## Fiyat alarmı
`alarm.tsx` → `AlarmProvider` (+`useAlarmPrices`) → `alarmRepository` (cihaz) + `alarmSyncDatasource` → Firebase `syncAlarms` → `checkAlarms` → `/api/alarm-values`.
Varlıklar `alarmAssets.ts` (Dolar/TL, DXY, Brent: `kind: 'market'`; DXY/Brent değeri istemcide `useIndexQuotes`, sunucuda `yahooLatest`); ücretsiz sınır `FREE_ALARM_LIMIT`. Bildirim açılınca yönlendirme `app/_layout.tsx` (`notificationsDatasource.onOpen`).

## Haftalık analiz
`analytics.tsx`, `analysis/[id].tsx`, `WeeklyAnalysisCard` → `useWeeklyAnalyses` → `weeklyAnalysisRepository` → `weeklyAnalysisDatasource` → `EXPO_PUBLIC_WEEKLY_ANALYSIS_URL` ya da `/api/weekly`.
İçerik `firebase/public/weekly-analyses.json`; kilit `isWeeklyAnalysisLocked` (`premium.ts`).

## Ekonomik takvim
`calendar.tsx`, `economic-event/[id].tsx`, `EconomicCalendarList`, `EconomicEventRow`, `CalendarPremiumTeaser` → `EconomicCalendarProvider`, `useEconomicReport` → `economicCalendarRepository`, `economicReportRepository` → `/api/calendar`, `/api/calendar-report` → `src/server/economic*.ts`.
Etki/senaryo metinleri `economicCalendar.ts`. Veri rehberi metinleri `economicEventGuides.ts` (`country-kind` anahtarı) → `app/event-guide.tsx`. Hatırlatma `notificationsDatasource.scheduleAt` (15 dk önce).

## Topluluk akışı
`community.tsx` → `CommunityProvider` (filtreler, okunanlar `readPostRepository`, kaynak takibi `sourceFollowRepository`) → `communityRepository` → `liveCommunityDatasource` (yayıncı RSS). Haber detayı `post/[id].tsx` (`useArticleSummary`), kaynaklar `sources.tsx`.
Kaynak listesi `PUBLISHER_FEEDS` (`community.ts`).

## Altın Kasam reels özetleri (Analiz sekmesi)
`analytics.tsx` (`ReelsSection`), `reel/[id].tsx` → `ReelFeaturedCard`, `ReelTile` → `useReelSummaries` → `reelSummaryRepository` → `reelSummaryDatasource` → `EXPO_PUBLIC_REELS_URL` ya da `https://altin-kasam-628d2.web.app/reels.json`.
İçerik `firebase/public/reels.json`, kapaklar `firebase/public/reels/<id>.jpg`; görülenler `seenReelRepository` (başa yeni kayıt ekle → `npm run reels:deploy`; denetim `scripts/check-reels.mjs`). Video alanları (seri, "Kısaca", adım adım anlatım + saniye, süre, kaynak, "Sence…?") `npm run reels:sync` (`scripts/sync-reels.mjs`) ile `~/Desktop/generated-videos/altinkasam-videos/paylasilanlar/<tarih>_<KOD>_…` klasöründen (kapak.json, senaryo.json, timeline.json, mp4, aciklama.txt) doldurulur; elle yazılan başlık/maddeler korunur, yeni video `--ekle KOD` ile taslak eklenir. Tüm özetler ekranında seri süzgeci var. Liste boşsa ya da alınamazsa boş durum gösterilir.

## Topluluk beklentisi (Pro)
`InsightCard` (Topluluk sekmesi), `insight.tsx` → `useMarketInsights` → `useCommunityViewModel` → `insightRepository` → sözlük/eşikler `insights.ts`. Bulanıklık `PremiumBlur`, ibre `SignalGauge`.

## Pro / abonelik
`paywall.tsx`, `premium-benefits.tsx`, `manage-subscription.tsx`, `PaywallHero`, `PaywallFeatureList` (öne çıkanlar: `PAYWALL_FEATURED_IDS`) → `SubscriptionProvider`, `useProGate` → `subscriptionRepository`, `freeUsageRepository`, `trialReminderRepository` → `purchasesDatasource` (RevenueCat).
Tüm sınırlar ve paywall nedenleri: `src/core/constants/premium.ts`. Yumuşak paywall anları (kasa kârı eşiği, hedef ilerlemesi, sert altın hareketi, kasa paylaşımı): `ProMomentWatcher` (`app/_layout.tsx`) → `useValueMoments` → `decideAtMoment` (`promptsDatasource.ts`, sıklık kuralları `PROMPT_RULES`). Kilit görseli `ProMark`, `PremiumLock`.
Hediye kodu (süreli ücretsiz Pro): `app/redeem.tsx` → `SubscriptionProvider.redeemCode` → `promoCodeRepository` → Firebase `redeemCode` (`firebase/functions/src/index.ts`) → RevenueCat promosyon entitlement'ı. Kodlar Firestore `promoCodes/{KOD}`; rehber `docs/HEDIYE_KODU.md`.

## Hesap bağlama / yedek
Ayarlar `AccountLinkSection` → `AccountProvider` → `accountRepository` → `firebaseAuthDatasource`, `socialSignInDatasource`, `accountBackupDatasource` → Firebase `account` fonksiyonu.
Yedeklenen anahtarlar `ACCOUNT_SYNC_KEYS` (`account.ts`) — yeni kalıcı veri eklersen buraya da ekle.

## Ana ekran widget'ları (küçük boy ücretsiz, orta boy Pro)
`widget.tsx` → `HomeWidgetProvider` → `homeWidgetRepository` → `homeWidgetDatasource` (`expo-widgets`) → `src/homeWidgets/PriceWidget.{ios,android}.tsx` (fiyat) ve `VaultWidget.{ios,android}.tsx` (kasa: toplam, günlük değişim, kâr/zarar; orta boyda dağılım; gizli modda ••••; dokununca Kasam). Kasa verisi `PortfolioProvider` değerlemesinden gelir. Seçenekler `homeWidget.ts`; widget tanımları `app.json` → `expo-widgets` (`contentMarginsDisabled`). Development build gerekir. Android (Glance) yalnızca padding/size/fillMax*/background/cornerRadius uygular; `weight`, `offset`, `spaceBetween` yok sayılır ve bir satırda en fazla 10 öğe çizilir. Android'de widget'a dokunmak uygulamayı açmaz (expo-widgets sınırı).

## Bildirimler
`notificationsDatasource.ts` (izin, yerel planlama, açılma dinleyicisi). Kaynaklar: alarm, takvim hatırlatma, takip edilen kaynak, haftalık kasa özeti (`weeklySummaryRepository`), günlük altın açılış/kapanış push'u (`dailyBriefRepository` + Functions `dailyGoldOpen`/`dailyGoldClose`), deneme hatırlatma. Ayrıntı `docs/BILDIRIM_SISTEMI.md`.
Bildirim sesi: `assets/sounds/yukselis.wav` (tüm bildirimler; üretimi `docs/bildirim-sesleri/uret.py`). Değiştirirken: app.json `sounds`/`defaultChannel`, `notificationsDatasource.ts` (yeni Android kanal kimliği şart), Functions `pushStyle`.
Firebase konsolundan (Messaging) bildirim: iOS'ta `fcmDatasource.ts` (RNFB messaging), Android'de `expo-notifications`; dokununca açılacak ekran için konsolda özel veri `path` (ör. `/analytics`).

## Uygulama turu
Adımlar `src/core/constants/tour.ts` (`TOUR_STEPS`) → `TourProvider` + `tourTargets.ts` → ekranlarda `<TourTarget id=…>` → çizim `TourOverlay`. Görüldü bayrağı `tourRepository`. **Şu an kapalı:** `TOUR_ENABLED = false` (`tour.ts`); otomatik başlamaz, Ayarlar satırı gizli.

## Onboarding
`onboarding.tsx` + `OnboardingOrbit.tsx` + `OnboardingScenes.tsx` (V2, kartsız yörünge); eski `OnboardingDemos`/`OnboardingFlow` artık kullanılmıyor; bitince `GoalProvider.onboardingDone`, tabs layout yönlendirmesi kalkar.

## Ayarlar / tema / yazı boyutu
`settings.tsx` → `useTheme` (`ThemeProvider`: tercih + `FONT_SCALES`), `useSubscription`, `useAccount`, `useHomeWidget`.

## Ölçüm, hata, puanlama
`analyticsDatasource` (olay adları burada), `AnalyticsTracker` (ekran görüntüleme), `crashDatasource` + `app/_layout.tsx` `ErrorBoundary`, `useValueMoments` → `reviewDatasource` / paywall teklifi.

## Ağ durumu
`networkMonitor.ts`, `networkErrors.ts` (`userMessageForError`) → `useNetworkStatus` → `NetworkBanner`.

## Web (masaüstü)
`src/core/theme/web/*`, `WebSidebar`, `WebModalFrame`, `WideColumns`, `DialogHost.web`, `InAppBrowser.web`, `app/+html.tsx`. Plan `docs/WEB_UYARLAMA_PLANI.md`. Önizleme: `.claude/launch.json` → `web` (3847) / `web-prod` (3901).

## Landing sayfası
`firebase/landing/index.html` → Firebase Hosting `altin-kasam` sitesi. Mağaza linkleri `src/core/constants/stores.ts` ile aynı tutulmalı.


## Yasal sayfalar ve topluluk kaynakları (App Store incelemesi)

- Topluluk akışı yalnızca yayıncı RSS'i (`publisherRssCommunitySource.ts`); kullanıcı içeriği (Bluesky) yok → Age Rating'de UGC "No"
- Yasal sayfalar: `scripts/build-legal-pages.mjs` → `firebase/landing/kosullar`, `firebase/landing/gizlilik`; adresler `LEGAL_LINKS` (`premium.ts`)
- App Store 1.2: Topluluk akışı yalnızca yayıncı RSS haberleri; kullanıcı içeriği yok. Uygunsuz ifade filtre `core/constants/moderation.ts` (`isObjectionable`, `liveCommunityDatasource.curate`)

## Haftalık analiz Pro özellikleri
- Ücretsiz: önceki haftalar (`PRO_WEEKLY_ANALYSIS_COUNT = 1`, yalnızca bu hafta Pro).
- Seviye alarmı + canlı uzaklık: `AnalysisLevelsTable.tsx` ← `analysisLevels.ts` (satır adından alarm varlığı, metinden fiyat) → `useAlarms().addAlarm`, `useAlarmPrices`.
- Yeni analiz bildirimi: `weeklyAnalysisAlertRepository.ts` (Pro iken `pushSubscribe` `topic: 'weekly'`) → Functions `weeklyAnalysisPush` (30 dk'da bir Firestore `weeklyAnalyses`, `meta/weeklyAnalysisPush`) → `weeklyAnalysisSubscribers`. Ayarlar'da anahtar.
