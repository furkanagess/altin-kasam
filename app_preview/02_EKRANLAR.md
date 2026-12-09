# 02 — Ekranlar (Expo Router, `app/`)

Tüm `Stack.Screen` seçenekleri (başlık, modal/card sunumu) **`app/_layout.tsx`** içinde tanımlı. Geniş web'de
`goal`, `alarm`, `add-holding/index` ortalanmış pencere (`WebModalFrame`) olarak açılır (`WEB_MODALS`).
Yeni ekran eklerken: dosyayı `app/` altına koy + `_layout.tsx`'e `Stack.Screen` ekle + gerekiyorsa
`app.json` → `android.intentFilters` (deep link) ve `firebase/landing/.well-known/apple-app-site-association`.

## Sekmeler — `app/(tabs)/`

`_layout.tsx`: 4 sekme. Onboarding bitmediyse `/onboarding`'e yönlendirir (`useGoal().onboardingDone`).
Header sağı `HeaderActions` (ayarlar, destek vb.). Geniş web'de tab bar gizli, yerine `WebSidebar`.

| Dosya | Sekme | İçerik | Ana bağımlılık |
|---|---|---|---|
| `index.tsx` | **Piyasa** (açılış) | Altın/gümüş/platin/paladyum, altın çeşitleri, döviz; genişleyen fiyat satırları, metal grafiği, Brent, ticker | `useMarketViewModel`, `useMarketChart`, `ExpandablePriceRow`, `PriceChart`, `MarketTicker` |
| `analytics.tsx` | **Analiz** | Ekonomik takvim özeti, haftalık analiz kartları, "Altın Kasam’dan" reels özetleri | `useWeeklyAnalyses`, `useEconomicCalendar`, `useReelSummaries` (`ReelsSection`) |
| `community.tsx` | **Topluluk** | Topluluk beklentisi kartı (Pro) + günün altın/gümüş haber akışı, filtreler, kaynak takibi | `useCommunityViewModel`, `useMarketInsights`, `PostCard`, `FilterSheet` |
| `portfolio.tsx` | **Kasam** | Hedef şeridi, toplam varlık grafiği, kâr/zarar özeti, pozisyonlar, dağılım | `usePortfolioViewModel`, `usePortfolioChart`, `useGoalProgress`, `GoalCard`, `HoldingListItem` |

## Diğer rotalar

| Rota / dosya | Ne | Nereden açılır |
|---|---|---|
| `onboarding.tsx` | İlk açılış: V2 `OnboardingOrbit` (kartsız yörünge + sahneler, Geri/Devam, Atla); hedef sorulmaz, doğrudan ana ekrana geçer | Tabs layout redirect |
| `onboarding-demo.tsx` | V2 onboarding önizlemesi (`OnboardingOrbit`); hiçbir şey kaydetmez | Ayarlar > "Yeni tanıtım (demo)" (yalnızca `__DEV__`) |
| `goal.tsx` | Aylık/yıllık gram hedefi düzenle/sil (`GoalForm`) | Kasam hedef kartı |
| `zakat.tsx` | Zekât: nisap, %2,5 tutar (TL/gram), kasa dışı varlık ve borç, hicri zekât yılı; hatırlatma ve ödeme kaydı Pro | Kasam "Zekât hesabı" satırı, bildirim |
| `add-holding/index.tsx` | Varlık ekleme (altın grupları, metal, nakit; miktar, fiyat), kayıtta `VaultDropAnimation` | `AddHoldingFab`, satır "Ekle", `?assetId=` |
| `position/[assetId].tsx` | Bir birimin tüm alımları, ortalama maliyet, alım silme | Kasam pozisyon satırı |
| `holding/[id].tsx` | Tek alım detayı | Şu an kodda hiçbir yerden `push` edilmiyor (eski rota; yerini `position/[assetId]` aldı) |
| `share-vault.tsx` | Kasayı görsel olarak paylaşma (`PortfolioShareCard`, view-shot) | Kasam |
| `alarm.tsx` | Fiyat alarmı kur/düzenle/sil (hedef fiyat ya da %), `?assetId=` (kasa toplamı ve rasyo dahil) | Piyasa satırı, metal/gold detay, Kasam, Piyasa Altın/Gümüş sekmesi |
| `metal/[symbol].tsx` | Metal detay: büyük grafik, `PriceStatsTable`, Ekle/Alarm | Piyasa metal grafiği |
| `gold/[id].tsx` | Altın çeşidi detayı (grafik, ekle, alarm) | Piyasa altın satırı |
| `analysis/[id].tsx` | Haftalık analiz tam metni (beklenti, seviyeler, bölümler) | Analiz sekmesi |
| `event-guide.tsx` | "Neden önemli?" alt sayfası (formSheet): kısa özet, altın/gümüş/DXY/dolar-TL etkisi; `?key=US-inflation` | Takvim kartları ve rapor ekranındaki "Neden önemli?" |
| `calendar.tsx` | Tüm ekonomik takvim (Pro: yaklaşanlar + hatırlatma) | Analiz sekmesi |
| `economic-event/[id].tsx` | Açıklanan olay raporu (sonuç, beklenti, altın/gümüş etkisi, Fed tonu) | Takvim/Analiz satırı |
| `insight.tsx` | Topluluk beklentisi detayı, `?topic=gold|silver` (Pro) | Topluluk kartı |
| `reels.tsx` | Tüm reels özetleri ızgarası (`ReelsSection filterable`: seri süzgeci) | Analiz "Tümünü gör" |
| `reel/[id].tsx` | Reels özeti: kapak + süre, seri, Kısaca kartı, öne çıkanlar, videoda adım adım (zamanlı), kaynak, yorum sorusu, benzer özetler | Analiz "Altın Kasam'dan" bölümü |
| `reader.tsx` | Uygulama içi tarayıcı (`?url=&title=`) | insight (haber başlıkları), economic-event |
| `data-sources.tsx` | Tüm veri kaynakları + FRED bildirimi | Ayarlar |
| `settings.tsx` | Görünüm, yazı boyutu, Pro, widget, hesap, bildirim tercihleri, destek, yasal | `HeaderActions` |
| `support.tsx` | Destek/geri bildirim formu (Firebase `support` fonksiyonu) | Header destek butonu, Ayarlar |
| `redeem.tsx` | Hediye kodu girişi → süreli Pro (Firebase `redeemCode` → RevenueCat promosyon) | Ayarlar › Uygulama › "Hediye kodu kullan" (her planda), Paywall alt bağlantı |
| `paywall.tsx` | Pro satın alma ekranı (`?reason=` → `PAYWALL_REASON_TEXT`), demo paketler | `useProGate`, kilitli öğeler |
| `premium-benefits.tsx` | Tüm Pro özellikleri + kullanıcının kullanım durumu (`?from=paywall` → düğme paywall’a döner) | Ayarlar (Pro iken), Paywall “+ X özellik daha” |
| `manage-subscription.tsx` | Abonelik yönetimi | Ayarlar, premium-benefits |
| `widget.tsx` | Ana ekran widget'ları: Fiyat (birim seçimi) / Kasa (tutarları gizle) sekmeleri + önizleme | Ayarlar, Pro avantajları |
| `+html.tsx` | Web HTML iskeleti (tema anahtarı, arka plan) | web |
| `+not-found.tsx` | 404 | — |

## API rotaları — `app/api/*+api.ts`
Ekran değil, sunucu uçları → bkz. [05_ALTYAPI.md](05_ALTYAPI.md).
