# Crash güvenliği denetimi

> Tarih: 21 Kasım 2026 · Kapsam: native (iOS/Android) uygulama; `app/api` ve `src/server` hariç.
> Durum sütunu: ✅ düzeltildi · ⚠️ JS'ten önlenemez, not edildi.

## Önce bilinmesi gereken: hangi hata gerçekten "crash"?

| Hata türü | Sonuç | Örnek |
|---|---|---|
| **Native exception** (Java/Kotlin/ObjC) | Uygulama **kapanır**. JS'ten yakalanamaz, sadece önlenebilir. | Native prop'a yanlış tip, bozuk SVG path |
| **Render sırasında JS hatası** | Ekran **hata ekranına** düşer (ErrorBoundary). Uygulama açık kalır. | `undefined.x`, `Intl.format(NaN)` |
| **Olay/zamanlayıcı içinde senkron JS hatası** | Release'de **fatal**: uygulama kapanır. | `onPress` içinde `throw` |
| **Yakalanmamış Promise reddi** | Kapanmaz ama işlem **sessizce yarım kalır**: yükleniyor takılır, buton tepki vermez. | `void Linking.openURL(...)` |

Bu yüzden öncelik sırası: native crash > fatal JS > hata ekranı > sessiz başarısızlık.

## Bulgular ve düzeltmeler

### Kritik: native crash (uygulama kapanır)

| # | Yer | Sorun | Düzeltme | Durum |
|---|---|---|---|---|
| 1 | `src/widgets/organisms/InAppBrowser.tsx` | `decelerationRate="normal"` Android'de dize olarak native'e gidiyordu. `RNCWebViewManagerDelegate` Double beklediği için `ClassCastException` veriyordu (Crashlytics'teki crash). | Prop yalnızca iOS'ta gönderiliyor. | ✅ `0251ddf` |
| 2 | `InAppBrowser.tsx` | Android'de WebView render süreci çökerse (bellek baskısı, System WebView güncellemesi) ve `onRenderProcessGone` işlenmezse **tüm uygulama** kapanıyor. | Olay yakalanıyor, sadece WebView yeniden kuruluyor; tekrar çökerse hata ekranı. | ✅ `569d5eb` |
| 3 | `src/widgets/organisms/PriceChart.tsx` | Grafik path'i (`d`) noktalardan üretiliyor. Bir değer `NaN`/`Infinity` olursa (API'den bozuk değer, `level / last.v` gibi sıfıra bölme) `"MNaN,NaN"` oluşuyor. react-native-svg Android'de `PathParser` bunu ayrıştıramayınca **native `IllegalArgumentException`** fırlatıyor. Tüm grafikler (piyasa, metal, altın çeşidi, kasa, rasyo) bu bileşenden geçiyor. | Sonlu olmayan noktalar çizimden önce ayıklanıyor. 2 noktadan az kalırsa grafik çizilmiyor. | ✅ |
| 4 | `src/widgets/organisms/TourOverlay.tsx` (`roundedRect`) | Spotlight deliği ölçülen konumdan path olarak çiziliyor. Ölçüm geçersizse aynı native crash riski var. | Worklet içinde sonlu değer kontrolü; geçersizse delik çizilmiyor. | ✅ |
| 5 | `src/data/datasources/chartHistoryDatasource.ts` (`alignToLevel`) | `last.v` 0 ya da `NaN` ise ölçek katsayısı `NaN` çıkıyor ve tüm seriyi bozuyordu (3. maddeyi tetikler). | Katsayı sonlu ve pozitif değilse seri olduğu gibi bırakılıyor. | ✅ |

### Yüksek: ekran hata ekranına düşer

| # | Yer | Sorun | Düzeltme | Durum |
|---|---|---|---|---|
| 6 | `app/_layout.tsx` | Tek ErrorBoundary kökteydi. Herhangi bir sekmedeki render hatası tüm uygulama kabuğunu İngilizce "Something went wrong" ekranıyla değiştiriyordu. | Türkçe `AppErrorScreen` (Yeniden dene + Ana sayfaya dön). Kök ve `(tabs)` düzeyinde kullanılıyor; sekmedeki hata sadece o alanı etkiliyor. Hata Crashlytics'e gidiyor. | ✅ |
| 7 | `src/utils/format.ts` | `Intl.DateTimeFormat.format(NaN)` ve `new Date(NaN).toISOString()` **RangeError** fırlatıyor. Bunlar render içinde çağrıldığı için (grafik ekseni, saat, tarih etiketleri) bozuk tek bir zaman damgası ekranı düşürüyordu. `formatRelativeTr` geçersiz tarihte "NaN gün önce" yazıyordu. | Tüm tarih biçimleyicileri geçersiz değerde `—` döndürüyor. | ✅ |

### Orta: sessiz başarısızlık

| # | Yer | Sorun | Düzeltme | Durum |
|---|---|---|---|---|
| 8 | `src/core/storage/storage.ts` (`storageGet`) | `AsyncStorage.getItem` Android'de reddedebiliyor (2 MB'ı aşan satır "Row too big to fit into CursorWindow", disk hatası). Ret, çağıran her provider'a yayılıyordu (ör. tur durumu hiç yüklenmiyordu). | Okuma hatası `null` döndürüyor ve Crashlytics'e kaydediliyor. Yazma hataları çağırana iletilmeye devam ediyor (kullanıcı kaydın başarısız olduğunu görmeli). | ✅ |
| 9 | `settings`, `alarm`, `widget`, `paywall`, `WebSidebar`, `reviewDatasource` | `void Linking.openURL(...)` çağrılarında catch yoktu. Mağaza ya da mail uygulaması yoksa ret yakalanmıyor, kullanıcı tepki görmüyordu. | Ortak `openUrlSafely` yardımcısı: hata yakalanıyor, açılamazsa kullanıcıya mesaj gösteriliyor. | ✅ |
| 10 | `app/manage-subscription.tsx` | `managementUrl()` ya da `openURL` hata verirse catch yoktu; ekran kapanmıyor, mesaj çıkmıyordu. | Hata yakalanıyor, mağazaya yönlendiren bir uyarı gösteriliyor. | ✅ |
| 11 | `app/_layout.tsx` (bildirim açılışı) | `router.push` navigator hazır olmadan ya da geçersiz yolla çağrılırsa native olay dinleyicisi içinde senkron hata fırlatabiliyordu. | `try/catch`; hata Crashlytics'e gidiyor. | ✅ |
| 12 | `src/viewmodels/tour/TourProvider.tsx` | `getStatus()` için catch yoktu. | Hata olursa tur "görülmüş" sayılıyor; kullanıcının önüne bozuk tur çıkmıyor. | ✅ |

### İkinci tur: satın alma, hesap, görünürlük

| # | Yer | Sorun | Düzeltme | Durum |
|---|---|---|---|---|
| 15 | `src/data/datasources/purchasesDatasource.ts` | `Purchases.configure` abonelik deposu modül yüklenirken çalışıyor. Burada senkron hata olursa (eksik native modül, bozuk anahtar) uygulama **hiç açılmaz**. | Kurulum `try` içinde; başarısız olursa satın alma kapalı modda devam ediliyor ve hata raporlanıyor. | ✅ |
| 16 | `revenueCatPurchasesDatasource.ts` (`purchase`) | Kullanıcı ödemeden vazgeçince durum yeniden soruluyor. Bu sırada ağ hatası olursa kullanıcı "vazgeçti" yerine hata mesajı görüyordu. | Vazgeçme yolunda hata `false` döndürüyor. | ✅ |
| 17 | `revenueCatPurchasesDatasource.ts` (`trialEndsAt`) | Mağazadan bozuk bir bitiş tarihi gelirse deneme hatırlatması biçimlenirken `RangeError` fırlatıyordu. | Geçersiz tarihte hatırlatma kurulmuyor. | ✅ |
| 18 | `app/settings.tsx` (Satın alımları geri yükle) | Hata yakalanmıyordu; mağazaya ulaşılamazsa buton hiçbir tepki vermiyordu. | Hata mesajı gösteriliyor. | ✅ |
| 19 | `AccountLinkSection.tsx` (Bağlantıyı kes) | Hata yakalanmıyordu. | Hata mesajı gösteriliyor. | ✅ |
| 20 | `src/core/crash/trackUnhandledRejections.ts` | **Release'de yakalanmamış Promise retleri hiç raporlanmıyordu.** Hermes'te RN rejection tracker'ı sadece `__DEV__`'de kuruyor. Crashlytics'in tracker'ı ise sadece `promise` polyfill'ini yamıyor, Hermes'in yerleşik Promise'ine dokunmuyor. | Release'de Hermes tracker'ı kuruluyor; retler Crashlytics'e çökmeyen hata (`unhandled_rejection`) olarak gidiyor. Oturum başına en fazla 25 farklı hata raporlanıyor. | ✅ |
| 21 | `app/_layout.tsx` | `SplashScreen.preventAutoHideAsync()` ve `hideAsync()` retleri yakalanmıyordu. | `.catch` eklendi. | ✅ |
| 22 | `MarketProvider`, `PortfolioProvider` | Lint hatası (`set-state-in-effect`): ilk yükleme efektten senkron `setState` yapıyordu. Crash değil ama gereksiz ek render demek. | İlk durum doğrudan `loading`; sonuç `.then` callback'inde yazılıyor. Lint artık 0 hata. | ✅ |

Kontrol edilip sağlam bulunanlar: paywall satın alma ve geri yükleme (`try/catch` + mesaj), paket yükleme, Google ve Apple giriş (vazgeçme ve Play Hizmetleri yok durumları ele alınmış), hesap silme, hesap yedeği JSON ayrıştırma.

### JS'ten önlenemeyenler

| # | Durum | Not |
|---|---|---|
| 13 | Cihazda Android System WebView yok, devre dışı ya da tam o an güncelleniyor | WebView oluşturulurken native tarafta çöküyor, JS'ten yakalanamıyor. Çok nadir. Hata ekranındaki "Tarayıcıda aç" seçeneği alternatif yol sunuyor. ⚠️ |
| 14 | Eski bir development build'de olmayan native modül | Ses, titreşim, widget, Crashlytics ve mağaza puanı modülleri zaten tembel ve `try` ile yükleniyor. Mağaza sürümünde sorun yok. ⚠️ |

## Kontrol edilip sağlam bulunanlar

- **HTTP katmanı** (`http.ts`): zaman aşımı, yeniden deneme, çevrimdışı kısa devresi ve `res.ok` kontrolü var.
- **RSS ayrıştırma** (`rss.ts`): geçersiz tarihli ve linksiz öğeler atlanıyor.
- **Dinamik rotalar** (`gold/[id]`, `holding/[id]`, `metal/[symbol]`, `position/[assetId]`, `analysis/[id]`, `economic-event/[id]`, `post/[id]`): bulunamayan kayıtta boş durum ekranı gösteriliyor.
- **Native modüller**: ses, titreşim, widget, Crashlytics ve mağaza puanı tembel yükleniyor ve `try` içinde. Paylaşım ve view-shot çağrıları `try/catch` içinde.
- **Fiyat geçmişi deposu**: en fazla 2.016 örnekle sınırlı, AsyncStorage satır sınırına yaklaşmıyor.
- **Grafik kaydırma hareketi**: `runOnJS: true`, worklet'ten JS fonksiyonu çağırma riski yok.

## Yeni kod yazarken kurallar

1. **Native bileşene giden prop'un tipini** dokümandan değil codegen spec'inden kontrol et. Platforma özel prop'u (`decelerationRate` gibi) sadece o platformda gönder.
2. **SVG `d`'ye giden her sayı** sonlu olmalı. Veriyi çizimden önce `Number.isFinite` ile süz.
3. **Render içinde tarih biçimlerken** `src/utils/format.ts` fonksiyonlarını kullan, `Intl`'i doğrudan çağırma.
4. **`void promise`** yazma; `.catch` ekle ya da `openUrlSafely` gibi güvenli bir yardımcı kullan.
5. **WebView** eklersen `InAppBrowser`'ı kullan; render süreci çökmesi orada ele alınıyor.
