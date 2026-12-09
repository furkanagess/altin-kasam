# 04 — UI bileşenleri, tema, web düzeni

Yeni bileşen yazmadan önce buradakilere bak; çoğu ihtiyaç zaten var.

## Atoms (`src/widgets/atoms/`)
`AppText` (variant/tone), `AppButton`, `Screen` (ekran sarmalayıcı, scroll/padding), `Badge`, `ProMark` (Pro kilidi; yalnızca kapalı özellikte),
`Spacer`, `TourTarget` (tur hedefi sarmalayıcı), `HeaderCloseButton`, `HeaderSupportButton`, `FlashingText` (fiyat değişim yanıp sönmesi),
ikonlar: `BellIcon`, `ClockIcon`, `FlagIcon`, `GoldAssetIcon`, `LockIcon`, `MetalIcon`, `PortfolioAssetIcon`, `TabIcon`, `ThemePreferenceIcon`.
`BullionArt`: metal degradeli çizimler, `CoinArt` (altın/gümüş sikke), `GoldBarArt`, `BangleArt`, `VaultArt` (çelik kasa); onboarding'de kullanılıyor.

## Molecules (`src/widgets/molecules/`)
- Fiyat: `ExpandablePriceRow` (Piyasa satırı; fiyat altında birimin son güncelleme saati), `PriceRow`, `PriceTimestamp` (+ bağlamsız `PriceTimeLabel`), `MarketStatusBadge` (Piyasa başlığında Açık/Kapalı, `isMarketClosed`), `UnitSwitcher` (gram/ons), `CurrencySwitcher`
- Kart/liste: `GoldAssetCard`, `OtherAssetCard`, `EconomicEventRow`, `SectionHeader`, `EmptyState`, `VaultEmptyState`, `ScrollRow`
- Girdi: `QuantityStepper`, `CardQuantityControl`, `TopTabs`, `HashtagChip`
- Pro: `PremiumBlur` (bulanık içerik), `PremiumLock`
- Diğer: `AlarmButton`, `InfoButton`, `FullscreenButton`, `HeaderActions` (sekme header sağı), `SentimentBadge`, `SignalGauge` (ibre), `ReportBadge`
- Web: `WideColumns` (geniş ekranda iki sütun)

## Organisms (`src/widgets/organisms/`)
| Bileşen | Kullanım |
|---|---|
| `PriceChart` (~600) | Tüm fiyat grafikleri (SVG, dokunmatik imleç, periyot) |
| `PortfolioChartCard`, `GoldSilverRatioCard`, `PriceStatsTable` | Grafik kartları |
| `MarketTicker` | Kayan fiyat şeridi |
| `AddHoldingFab` | Yüzen "Varlık ekle" butonu (kök layout'ta) |
| `HoldingListItem`, `GoalCard`, `GoalForm`, `PortfolioShareCard`, `VaultDropAnimation` | Kasam |
| `InsightCard`, `InfoSheet` | Topluluk beklentisi (Topluluk sekmesi) / bilgi sheet |
| `WeeklyAnalysisCard`, `EconomicCalendarList`, `CalendarPremiumTeaser` | Analiz |
| `InstagramIcon` (atom), `InstagramButton` | Reels: Instagram logosu (renkli/tek renk) ve marka gradyanlı "Instagram’da izle" düğmesi |
| `AssetSwitcher` | Piyasa: grafik varlığı seçici (simgeli kayan çipler: Altın, Gümüş, Dolar, DXY, Petrol, Rasyo) |
| `EventGuideButton` (+ `openEventGuide`) | Takvim kartları/rapor: "Neden önemli?" → `event-guide` alt sayfası |
| `NextEconomicEventCard`, `AnalysisOutlookCards` | Analiz: sıradaki açıklama (geri sayım + hatırlat) / haftalık beklenti kartları |
| `WeeklyAnalysisArt`, `AnalysisLevelsTable` | Haftalık analiz görseli (SVG, kart ve detay başlığı) / seviye kartları + alarm |
| `ReelsSection`, `ReelFeaturedCard`, `ReelTile` (`ReelTileSkeleton`, `ReelDurationBadge`) | Analiz: son reels kartı (seri + Kısaca) + kapak ızgarası (tarih · süre); görülmemiş kapak altın çerçeveli; tüm özetlerde seri süzgeci |
| `PaywallHero`, `PaywallFeatureList` | Paywall (öne çıkan özellikler + "+ X özellik daha") |
| `OnboardingDemos` (~1000) | Onboarding hareketli demoları |
| `OnboardingFlow` | Onboarding destesi: `DeckCard`, `PageGlow`, `PageCopy`, `PageIndicator`, `NextButton` (hepsi `progress`'ten beslenir) |
| `OnboardingOrbit` | V2 onboarding (kartsız, 4 adım, Pro yok): dönen altın yörüngesi, parallax yazı, ince ilerleme çizgisi, altta Geri + Devam; `app/onboarding.tsx` ve `onboarding-demo` |
| `OnboardingScenes` | V2 onboarding sahneleri: `LivePriceScene`, `SavingsScene` (birikim grafiği, hep görünen bugünkü değişim ve toplam kâr örneği), `AlarmScene` (hedef + anlık fiyat balonu + 3 adım çubuğu + bildirim), `EventsScene` (bayrak + FED/TÜFE/NFP/TCMB; sırayla yanar, yanık kalır) |
| `TourOverlay` | Spotlight tur katmanı |
| `AccountLinkSection` | Ayarlar > Hesap |
| `NetworkBanner` | Bağlantı yok şeridi |
| `DialogHost` (+`.web.tsx`) | `appAlert` diyalogları |
| `InAppBrowser` (+`.web.tsx`) | `reader` ekranı |
| `AppErrorScreen` | Render hatası ekranı; kök ve `(tabs)` `ErrorBoundary` |
| `WebSidebar`, `WebModalFrame` | Geniş web kabuğu |

## Tema (`src/core/theme/`)
- `ThemeProvider.tsx`: `useTheme()` → `{ colors, scheme, preference, fontScale… }`, `makeStyles(fn)`; tercih: system/light/dark, yazı boyutu `FONT_SCALES`
- `colors.ts` (`lightColors`/`darkColors`; `brand.gold`, `brand.goldDeep`, `brand.ink`, `surface.*`, `text.*`, `border.*`)
- `spacing.ts`, `paddings.ts`, `radii.ts`, `typography.ts`

## Web düzeni (`src/core/theme/web/`)
- `layout.ts`: breakpoint `compact` < 768 ≤ `medium` < 1200 ≤ `expanded`, `webLayout.gutter`
- `useBreakpoint.ts`: native'de daima `compact`; hydrate öncesi `compact`
- `interaction.ts` (hover/cursor), `sheet.ts` (`useSheetPresentation`)
- Kök layout: geniş web'de `WebSidebar` (medium'da daraltılmış), modallar `WebModalFrame`
- Plan ve durum: `docs/WEB_UYARLAMA_PLANI.md` (Faz 1-3 commit edildi; son commit "ana ekranlarda masaüstü iki sütunlu düzen")
