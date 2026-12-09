# Altın Kasam v2 güncellemesi: yapılacaklar

Oluşturma: 2 Aralık 2026 · Mevcut sürüm: 1.0.4
Bir işi bitirince `[ ]` → `[x]` yap ve tarih ekle.

---

## 1. Piyasa ekranındaki "Ana ekran widget'ı" girişini kaldır

Piyasa sekmesinin ortasındaki "Ana ekran widget'ı · Gram altın fiyatı telefonunun ana ekranında, ücretsiz ›" kartı kaldırılacak.

- [x] `app/(tabs)/index.tsx` (~satır 497-510): `widgetEntry` `Pressable` bloğunu sil
- [x] Aynı dosyada kullanılmayan `widgetEntry`, `widgetEntryText`, `widgetEntryTitle` stillerini temizle
- [x] Widget ayarlarına erişim yalnızca Ayarlar (`app/settings.tsx:353`) ve Pro avantajları (`app/premium-benefits.tsx:121`) üzerinden devam etsin; bu iki giriş korunur

Tamamlandı: 2 Aralık 2026

## 2. Widget tüm alanı kaplasın (iOS)

Şu an ana ekrandaki "Gram altın" widget'ında içerik (açık krem kutu + grafik) ortada küçük bir alanda kalıyor; çevresinde farklı tonda bir kenar boşluğu görünüyor. Zemin, grafik ve içerik widget'ın tamamını kenardan kenara kaplamalı.

- [x] `src/homeWidgets/PriceWidget.ios.tsx`: sistemin varsayılan içerik kenar boşluklarını kapat (WidgetKit `contentMarginsDisabled()`); `expo-widgets` bunu desteklemiyorsa config plugin ya da `ios/ExpoWidgetsTarget` tarafında ekle
- [x] Trend grafiği (`Chart` area + line) kenarlara kadar uzansın, yazılar için iç boşluk elle verilsin (ör. 14-16 pt)
- [x] `containerBackground` rengi ile içerik zemini aynı olsun; iki ton görünmesin
- [ ] Küçük (`systemSmall`) ve orta (`systemMedium`) boyların ikisinde de kontrol et
- [x] Android karşılığını (`PriceWidget.android.tsx`) da kontrol et; aynı sorun varsa düzelt
- [ ] Gerçek cihazda (iOS açık/koyu duvar kâğıdı) ekran görüntüsüyle doğrula

Not (2 Aralık 2026): `app.json` → `expo-widgets` → `ios.contentMarginsDisabled: true` ile sistem boşlukları kapatıldı; yazılar `environment.widgetContentMargins` (yoksa 16 pt) kadar içeriden başlıyor. Simülatörde küçük boy (fiyatlı) ve orta boy (ücretsiz kullanıcıda Pro tanıtımı) kontrol edildi; grafikli orta boy Pro hesapla, gerçek cihazda bakılacak. Android'de zemin zaten tam kaplıyor (`fillMaxSize` + tek renk), değişiklik gerekmedi. Değişiklik native olduğu için yeni build gerekir.

## 3. Kasa takibi widget'ı

Fiyat widget'ına ek olarak kullanıcının kasasını gösteren ikinci bir widget eklenebilsin.

- [x] İçerik: kasanın toplam TL değeri, bugünkü değişim (TL ve %), toplam kâr/zarar; orta boyda varlık dağılımı (gram, çeyrek, cumhuriyet vb.)
- [x] Veri: Kasa (`app/(tabs)/portfolio.tsx`) değerleme sonucunu `homeWidgetRepository` üzerinden widget'a yaz; fiyat güncellendikçe yenilensin
- [x] Gizlilik: "tutarları gizle" seçeneği (••••) ve kasa boşsa "Kasana altın ekle" boş durumu
- [x] Dokununca Kasa sekmesine açılsın (`widgetURL`)
- [x] `app/widget.tsx` ekranında widget türü seçimi: Fiyat / Kasa
- [x] Ücretsiz / Pro sınırı karar ver (öneri: küçük boy ücretsiz, orta boy Pro, fiyat widget'ıyla aynı mantık)
- [x] Yeni widget da tam kaplama kuralına (§2) uysun
- [ ] iOS + Android

Not (3 Aralık 2026): `VaultWidget` (galeride "Kasam") eklendi: `src/homeWidgets/VaultWidget.{ios,android}.tsx`, veri `homeWidgetRepository.buildVaultProps` ← `PortfolioProvider` (widget sağlayıcısı artık kasa sağlayıcısının içinde). Tutarlar widget'ta kuruşsuz. Karar: küçük boy ücretsiz, orta boy (dağılım: en büyük 4 tür, fazlası "Diğer") Pro; ücretsizde orta boy Pro tanıtımı gösterir. iPhone 17 simülatöründe küçük/orta boy, gizli mod, dokununca Kasam sekmesi doğrulandı. Kalanlar: Android widget kodu yazıldı ama derlenip denenmedi; Android'de dokununca belirli sekmeye gitme (fiyat widget'ında da yok) yapılmadı; boş kasa durumu yalnızca uygulama içi önizlemede görüldü. Native değişiklik: yeni build gerekir.

## 4. Zekât takibi (yeni özellik)

- [x] Ayrı ekran / alan: "Zekât" (Kasa sekmesinden ya da Araçlar altından erişim)
- [x] Nisap hesabı: 80,18 g saf altın karşılığı canlı fiyattan; kasa değeri nisabın altında mı üstünde mi göster
- [x] Kasadaki altınları ayarına göre saf grama çevir; zekâta tabi toplamı ve %2,5 tutarı hesapla (gram ve TL)
- [x] Kullanıcı ek varlık girebilsin (nakit, döviz, gümüş) ve borçları düşebilsin
- [x] Hicri yıl takibi: nisaba ulaşma tarihi, bir sonraki zekât tarihi ve hatırlatma bildirimi
- [x] Ödeme kaydı: verilen zekâtları tarih/tutar olarak işaretle, yıllık geçmiş
- [x] Bilgilendirme notu: "Hesaplama bilgi amaçlıdır; dini konularda yetkili kaynağa danışın." (hesap yöntemi farklılıkları için kaynak gösterimi)
- [x] Ücretsiz / Pro sınırı karar ver

Not (3 Aralık 2026): `app/zakat.tsx` eklendi; giriş Kasam sekmesindeki "Zekât hesabı" satırı. Hesap `zakatRepository.compute`: altın 24 ayar gram karşılığı ve kuyumcu alış fiyatıyla, gümüş ve nakit/döviz güncel kurla; platin ve paladyum sayılmaz; bilezik anahtarı (Hanefî: dahil) yalnızca kasada bilezik varken görünür. Nisap 80,18 g × canlı gram fiyatı; tutar TL ve gram. Hicri tarih `Intl` Ümmü'l-Kurâ takvimiyle (Hermes destekliyor); zekât günü aynı hicri gün/aya oturtulur. Karar: hesap, kasa dışı varlık/borç ve zekât yılı ücretsiz; hatırlatma (7 gün önce + o gün, 10:00) ve ödeme kaydı Pro (`PaywallReason` `zakat`, Pro avantajları listesinde). iPhone 17 simülatöründe nisap altı/üstü, tarih ve hicri karşılık, ücretsizde Pro ekranı, Pro'da ödeme ekleme/silme ve bildirim izni reddi doğrulandı. Hatırlatmanın gerçekten bildirim olarak gelmesi (izin verilmiş cihazda) denenmedi; Android'de çalıştırılmadı. Native değişiklik yok.

## 5. Instagram bölümü: kart yığınını azalt, hiyerarşi kur

Instagram / reel alanında her öğe radiuslu kart container içinde; bu "AI slop" görünümü veriyor. Daha sade, profesyonel ve mesaj önceliğine göre hiyerarşik bir düzene geçilecek.

Kapsam: `app/reels.tsx`, `app/reel/[id].tsx`, `src/widgets/organisms/ReelsSection.tsx`, `src/widgets/organisms/ReelTile.tsx`, `src/widgets/molecules/InstagramButton.tsx`

- [ ] Önce mesaj önceliğini yaz: kullanıcı bu bölümde sırasıyla neyi görmeli (ör. 1. son video ve konusu, 2. özet/ana çıkarım, 3. diğer videolar, 4. Instagram'da takip et)
- [ ] Hiyerarşiyi kartla değil tipografi, boyut ve boşlukla kur: tek güçlü başlık, ikincil metin ikincil tonda, meta bilgiler (tarih, süre) en küçük
- [ ] Radiuslu kart container'ları kaldır; iç içe kart (kart içinde kart) hiç olmasın. Gerekiyorsa ayrım için ince çizgi (hairline) ya da boşluk kullan
- [ ] Öne çıkan (son) reel tek ve büyük; diğerleri sade liste/ızgara, kenarlıksız küçük görsel + başlık
- [ ] Rozet, hap, ikonlu etiket ve dekoratif emoji sayısını azalt; yalnızca anlam taşıyanlar kalsın
- [ ] Vurgu rengi (altın) yalnızca birincil eylemde ve en önemli bilgide; her yerde kullanılmasın
- [ ] "Instagram'da takip et" tek birincil eylem; tekrar eden çağrılar kaldırılsın
- [ ] Reel detay ekranında (`reel/[id].tsx`) özet metni okunabilir düz metin akışı olsun, kutu kutu bölünmesin
- [ ] Açık/koyu temada ve küçük ekranda (iPhone SE) kontrol et; önce/sonra ekran görüntüsü al

## 6. Uygulama genelinde kart / radius container sadeleştirmesi

§5'teki yaklaşım tüm uygulamaya yayılacak. Her ekranda radiuslu kart container'ları envanterlenip daha profesyonel varyasyonlar geliştirilecek. Tarama sonucu (2 Aralık 2026): tema token'larından `radii` (`src/core/theme/radii.ts`: xs 4 · sm 8 · md 12 · lg 16 · xl 24 · pill) 69 dosyada kullanılıyor. Ortak bir `Card`/`Surface` bileşeni yok, her ekran kendi kartını stillerle kuruyor.

**Kart bileşenleri (öncelikli):**
- `src/widgets/molecules/`: `GoldAssetCard`, `OtherAssetCard`, `NextEconomicEventCard`, `RecentEconomicEventCard`, `CardQuantityControl`, `ExpandablePriceRow`, `EconomicEventRow`, `PriceRow`
- `src/widgets/organisms/`: `AnalysisOutlookCards`, `GoalCard`, `GoldSilverRatioCard`, `InsightCard`, `PortfolioChartCard`, `PortfolioShareCard`, `PostCard`, `ReelFeaturedCard`, `ReelTile`, `WeeklyAnalysisCard`, `AnalysisLevelsTable`, `OnboardingDemos` (23 radius), `FilterSheet`, `GoalForm`

**Yoğun ekranlar:** `app/alarm.tsx` (14), `app/paywall.tsx` (8), `app/widget.tsx` (7), `app/event-guide.tsx`, `app/settings.tsx`, `app/add-holding/index.tsx`, `app/reel/[id].tsx`, `app/economic-event/[id].tsx`, `app/manage-subscription.tsx`, `app/(tabs)/index.tsx`, `app/analysis/[id].tsx`, `app/position/[assetId].tsx`, `app/post/[id].tsx`

**Yapılacaklar:**
- [ ] Envanter tablosu: her kart için ekran, amaç, mesaj önceliği (birincil/ikincil/meta) ve şu anki görünüm. Ekran görüntüleriyle `docs/` altına
- [ ] Yüzey varyasyonları tasarla ve storyboard/önizleme sayfasında karşılaştır:
  - **Düz (flat):** zemin yok, ayrım boşluk ve tipografiyle. Listeler, fiyat satırları, ayarlar için varsayılan
  - **Ayraçlı (divided):** kenarlıksız satırlar, aralarda ince çizgi. Olay listeleri, kasa varlıkları
  - **Bölüm (section):** başlık + içerik, tam genişlik, köşe radiusu yok ya da çok küçük (xs/sm)
  - **Vurgulu yüzey (elevated):** yalnızca ekranın tek birincil öğesi için (ör. kasa toplamı, öne çıkan analiz), ekran başına en fazla bir tane
- [ ] Radius ölçeğini sadeleştir: kart için tek değer (öneri `sm` 8), `lg`/`xl` yalnızca sheet/modal; buton ve hap `pill` kalır
- [ ] Ortak `Surface` bileşeni oluştur (`variant: 'flat' | 'divided' | 'section' | 'elevated'`) ve kartlar buna taşınsın; dağınık `borderRadius`/`borderWidth`/arka plan stilleri kalksın
- [ ] Kart içinde kart, kenarlık + gölge + renkli zemin birlikte kullanımı yasak; kural `AGENTS.md`'ye yazılsın
- [ ] Ekran ekran geçiş sırası: Piyasa → Kasam → Analiz → Topluluk/Instagram (§5) → Alarm → Paywall → Ayarlar → diğer detay ekranları
- [ ] Her ekran için önce/sonra ekran görüntüsü, açık/koyu tema ve küçük ekran kontrolü
- [ ] Web düzeni (`WebSidebar`, `WebModalFrame`) de aynı kurala uysun

## 7. Onboarding yenilemesi: kartsız, akıcı animasyonlu

Klasik "ikon + başlık + açıklama + nokta göstergesi" kalıbı bırakılacak. Referans: [Plasma onboarding (60fps.design)](https://60fps.design/apps/plasma). Kaydırmayla ilerleyen değer önerisi ekranları, sürekli dönen ve karışan ikon/öğe animasyonları, yay (spring) fiziğiyle açılan alt panel, 60 fps akıcılık. Kart yapısı kullanılmayacak.

Kapsam: `app/onboarding.tsx`, `src/widgets/organisms/OnboardingFlow.tsx`, `src/widgets/organisms/OnboardingDemos.tsx` (şu an 23 radius kullanımı, demo kartları kaldırılacak)

- [ ] Referanstaki kayıtları izleyip hareket dilini not al (zamanlama, easing, geçiş türleri). Plasma'nın görselleri ve ikonları birebir kopyalanmaz, yalnızca hareket kalitesi ve sadelik alınır
- [x] Mesaj sırası: canlı fiyat → birikim takibi → hedef alarmı → altını etkileyen olaylar (Pro adımı kaldırıldı). Her adımda tek cümlelik başlık + kısa alt metin (ortalı, sabit yükseklikte; başlık üstü etiket yok)
- [x] Kart/kutu yok: görseller doğrudan zeminde, tam genişlik. Ayrım boşluk, tipografi ve hareketle
- [x] Ana görsel motif: altın öğeleri (külçe, sikke, bilezik) bir yörüngede dönüp karışır; grafik sahnelerinde kenara açılıp yer açar
- [x] Geçişler: parmağı takip eden kaydırma (gesture-driven), metin ve görsel farklı hızda (parallax), yay fiziğiyle oturma
- [x] İlerleme göstergesi sade (ince çizgi), "Atla" sağ üstte ikincil tonda
- [x] Altta Geri + Devam; son adımda Devam birincil eyleme dönüşür (alt panel kaldırıldı). Olaylarda bayrak + FED/TÜFE/TCMB sembolü
- [x] Altın birimi çizimleri profesyonelleşsin: metal degrade, tırtıllı kenar, kabartma, pah ışığı (`src/widgets/atoms/BullionArt.tsx`)
- [x] Canlı fiyat sahnesi: gram fiyatı sayfa açıkken 10 sn'de bir yenilenir; rakam akarak değişir, yön rengi ve fark görünür, oturum tikleri küçük çizgi, son güncelleme saati
- [x] Birikim sahnesi: örnek kasanın 2 yıllık değer grafiği soldan sağa çizilir, alım aylarında sikke iner, sonda toplam ve getiri belirir (döngü)
- [x] Alarm sahnesi: hedef çizgisi çekilir + "Hedef" etiketi (kurulum), fiyat hedefe tırmanır, değince halka + zil, yukarıdan telefon bildirimi iner (yalnızca canlandırma)
- [x] Olaylar sahnesi: Fed, ABD enflasyonu, TCMB; sırayla öne çıkar, açıklaması açılır, altının olası tepkisi küçük çizgiyle
- [x] Onboarding'de bildirim izni istenmez (karar, 3 Aralık 2026); izin, ilgili özellik ilk kullanıldığında istenir
- [ ] Teknik: düşük segment Android'de 60 fps ölçümü
- [ ] Erişilebilirlik: "Hareketi azalt" açıksa sahneler son karede durur (kodda var, denenmedi); VoiceOver/TalkBack ile adımlar okunabilsin
- [ ] Açık/koyu tema, küçük ekran ve uzun Türkçe metin kontrolü; ekran kaydıyla önce/sonra karşılaştırması
- [ ] Demo onaylanınca `app/onboarding.tsx`'e taşı: hedef sorusu, tamamlanma kaydı, uygulama turu ve hoş geldin paywall'u yeni akışa bağlansın; eski `OnboardingFlow`/`OnboardingDemos` kaldırılsın

Not (3 Aralık 2026): Demo `src/widgets/organisms/OnboardingOrbit.tsx` (akış, yörünge, yazı, panel) + `OnboardingScenes.tsx` (sahneler), rota `app/onboarding-demo.tsx`, giriş Ayarlar > "Yeni tanıtım (demo)" (yalnızca geliştirme derlemesinde). Mevcut `app/onboarding.tsx` değişmedi. Her sahnenin kendi saati var: sayfası görünürken işler, uzaklaşınca başa sarar. Birikim ve olay sahnelerindeki rakamlar örnektir ("Örnek kasa" etiketli); alarm hedefi canlı fiyatın ~%2,5 üstüne yuvarlanır. Bir "açık dünya" denemesi yapıldı, kullanıcı isteğiyle yörünge sürümüne dönüldü. Doğrulama: typecheck/lint temiz; demo simülatörde açılıp tüm adımlar kaydırıldı, Metro'da hata yok. Ekran görüntüsüyle görsel kontrol yapılmadı. Denenmedi: VoiceOver, "Hareketi azalt", küçük ekran, Android, 60 fps.

## 8. Kasaya ekleme / çıkarma animasyonu: akıcı ve üst seviye

Şu an `src/widgets/organisms/VaultDropAnimation.tsx` (Modal içinde SVG nesne kasaya düşer / kasadan çıkar, `deposit` | `withdraw`) kullanılıyor; çağıran yerler: `app/add-holding/index.tsx`, `app/(tabs)/portfolio.tsx`, `app/position/[assetId].tsx` (ayrıca `PaywallHero`, `OnboardingDemos`). Daha akıcı, premium hissettiren bir animasyona yükseltilecek.

- [ ] Modal/pop-up ve kart kutusu kaldırılsın: animasyon ekranın kendisinde, bağlamın içinde oynasın (eklenen varlık formdan Kasam'daki toplam/satıra doğru uçar)
- [ ] Ekleme: varlık nesnesi (sikke, külçe, bilezik, banknot) yay fiziğiyle hedefe kavis çizerek gider, kasaya oturunca hafif sekme + parıltı; kasa toplamı sayaç gibi eski değerden yeni değere akar (rakamlar tek tek yuvarlanır)
- [ ] Çıkarma: nesne kasadan yükselip solar, toplam aşağı akar; kâr/zarar rengi yumuşak geçişle güncellenir. Ekleme ile simetrik ama ayırt edilebilir
- [ ] İlgili satır listede yumuşakça açılır / kapanır (layout animasyonu), diğer satırlar zıplamadan kayar
- [ ] Dokunsal geri bildirim: ekleme oturduğunda hafif, çıkarmada daha yumuşak haptik
- [ ] Süre 600-900 ms, kullanıcıyı bekletmesin; animasyon sürerken bir sonraki işleme geçilebilsin (kesilebilir)
- [ ] Teknik: `react-native-reanimated` (shared element / layout animations, `withSpring`) UI thread'de; gerekirse Skia ile parıltı/parçacık. Düşük segment Android'de 60 fps ölçümü
- [ ] "Hareketi azalt" açıksa yalnızca sayaç akışı + kısa fade
- [ ] Toplu ekleme/çıkarma ve kasa boşalması (son varlık çıkınca boş durum) senaryoları
- [ ] Açık/koyu temada ekran kaydıyla önce/sonra karşılaştırması

## 9. Kasa paylaşım ekranı yenilemesi

Şu an `app/share-vault.tsx` (70 satır): `PortfolioShareCard` önizlemesi + "Tutarları göster" anahtarı + paylaş; görsel `react-native-view-shot` ile PNG alınıp sistem paylaşım menüsüne gidiyor. Ekran ve paylaşılan görsel daha profesyonel, paylaşılmaya değer hâle getirilecek.

Kapsam: `app/share-vault.tsx`, `src/widgets/organisms/PortfolioShareCard.tsx`, `src/data/datasources/fileShareDatasource.ts`

**Paylaşılan görsel:**
- [ ] Radiuslu kart içinde kart düzeni bırakılsın (§6 kuralı); tam kare / dikey poster mantığında, kenardan kenara zemin, net hiyerarşi: 1. toplam değer ya da kâr/zarar %, 2. varlık dağılımı, 3. tarih + marka
- [ ] Format seçimi: Hikâye 9:16 (1080×1920) ve Gönderi 4:5 (1080×1350); Instagram hikâyesine doğrudan paylaş seçeneği
- [ ] Gizlilik modları: tutarları göster / yalnızca yüzde ve dağılım / tamamen gizli (••••); varsayılan gizli
- [ ] Dağılım görseli: sade halka ya da yatay oran çubuğu (gram, çeyrek, cumhuriyet, gümüş…), kart kutusu yok
- [ ] Dönem seçimi: bugün / bu ay / tüm zaman kâr-zarar
- [ ] Marka: Altın Kasam logosu + kısa "Altın Kasam'da takip ediyorum" satırı ve mağaza bağlantısı / QR (küçük, alt köşede)
- [ ] Açık ve koyu tema seçeneği; yüksek çözünürlükte keskin çıktı (pixelRatio)

**Ekran:**
- [ ] Önizleme ekranın odağı, büyük ve canlı; seçenekler (format, gizlilik, dönem, tema) altta sade segment kontroller, kart kutuları olmadan
- [ ] Seçenek değişince önizleme yumuşak geçişle güncellensin (§8 hareket dili)
- [ ] Birincil eylem tek: "Paylaş"; ikincil: "Görseli kaydet" (galeri izni)
- [ ] Kasa boşsa düz metin yerine yönlendiren boş durum ("Kasana altın ekle" eylemi)
- [ ] Paylaşım olayları analitiğe yazılsın (format, gizlilik modu)
- [ ] Açık/koyu temada, küçük ekranda ve Instagram hikâyesinde gerçek paylaşımla test
