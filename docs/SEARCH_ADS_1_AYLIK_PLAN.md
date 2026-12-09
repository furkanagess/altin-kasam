# Apple Search Ads: günlük 3 dolarla 1 aylık plan

Bütçe: **günlük 3 USD × 30 gün = 90 USD**. Amaç bu bütçeyle uygulamayı büyütmek değil,
**hangi anahtar kelime kurulum ve ilk varlık ekleme getiriyor** sorusunu cevaplamak ve bir
sonraki ay için kanıtlı bir yapı çıkarmaktır.

> Bu belgedeki tüm teklif, maliyet ve kurulum sayıları **varsayımdır**, ölçülmüş değildir.
> Türkiye'de altın uygulaması kelimelerinin gerçek maliyeti ilk hafta görülür. Apple'ın
> menüleri, minimum günlük bütçesi ve ürün adı ("Apple Ads") değişebilir; kampanyayı açarken
> panelde doğrula. Garanti verilen bir sonuç yoktur.

> **9 Aralık 2026 güncellemesi.** İlk sürüm 12+ kelime, keşif grubu ve iki Özel Ürün Sayfası
> testi içeriyordu. 3 USD/gün ile bu yapı 30 günde karar verecek kadar veri toplayamaz: günde
> ~5 dokunma 12+ kelimeye bölününce kelime başına 20 dokunma ~40 gün sürer. Plan **5 tam
> eşleşme kelimesi, tek reklam grubu ve tek mağaza sayfası** olarak sadeleştirildi.

## 1. Gerçekçi beklenti

90 USD küçük bir bütçedir. Kurulum başı maliyet (CPI) için aşağıdaki aralıklar yalnızca
planlama içindir:

| Senaryo | Varsayılan CPI | 30 günde kurulum |
| --- | --- | --- |
| İyi | 0,5 USD | ~180 |
| Orta | 1,0 USD | ~90 |
| Kötü | 2,0 USD | ~45 |

Bütçenin kelimeler arasında nasıl dağılacağı (varsayım: dokunma başı ~0,60 USD):

| | Değer |
| --- | --- |
| Günlük dokunma | ~5 |
| Kelime sayısı | 5 |
| Kelime başına günlük dokunma | ~1 |
| Kelime başına 30 günde dokunma | ~25-30 |

Bu sayıyla her kelime için ay içinde bir "devam / durdur" kararı verilebilir. Kelime sayısı
artarsa bu hesap bozulur; **ay içinde 5'i geçme**.

Ücretli aboneye dönüşüm bu hacimde istatistiksel olarak anlamlı olmaz. Başarı ölçüsü **kurulum
başı maliyet** ve **ilk varlığı ekleyen kullanıcı**dır; abone sayısı yalnızca gözlem olarak
izlenir. Ay sonunda tek bir işe yarayan kelime bulmak başarıdır.

## 2. Başlamadan önce (0. gün; bunlar yoksa reklamı açma)

| # | Hazırlık | Durum (9 Aralık) | Neden |
| --- | --- | --- | --- |
| 1 | Uygulama App Store'da yayında ve ilk açılış akışı çalışıyor | Yayında | Reklam kurulumu mağaza sayfasına götürür |
| 2 | "İlk varlığı ekledi" olayı ölçülüyor | Var: `first_holding_added` (Firebase + PostHog) | Reklamla gelenlerin ürünü kullanıp kullanmadığını gösterir |
| 3 | Apple Ads atıfı açık | Var: RevenueCat `enableAdServicesAttributionTokenCollection` | Hangi kelimenin abone getirdiği görünür |
| 4 | Kelime ile uygulama içi olayın bağlantısı | **Yok**, bkz. bölüm 2.1 | Kelime başına ilk varlık maliyeti bunsuz hesaplanamaz |
| 5 | Organik sıralama kontrolü | Yapılacak, bkz. bölüm 2.2 | Zaten organik gelen kurulumu parayla almamak için |
| 6 | Mağaza başlığı, alt başlık, anahtar kelime alanı ve ilk 3 ekran görüntüsü güncel | `APP_STORE_METINLERI.md` | Reklamla gelen kullanıcı sayfada karar verir |
| 7 | Apple Ads hesabı, ödeme yöntemi, ülke: Türkiye; cihaz: yalnızca iPhone | Yapılacak | Kampanya başlatmak için |

### 2.1 Ölçüm boşluğu: kelime → ilk varlık

Bugünkü kurulumda:

- **Apple Ads paneli** kelime başına dokunma, kurulum ve CPI'ı gösterir.
- **RevenueCat** atıfı yalnızca satın alma tarafında kelimeyi gösterir.
- **`first_holding_added`** Firebase ve PostHog'a gider ama kullanıcının hangi kelimeden geldiği
  bilgisini taşımaz.

Yani "kelime başına ilk varlık maliyeti" **şu an hesaplanamaz**. İki yol:

| Yol | Ne verir | İş |
| --- | --- | --- |
| a. Toplam oran (varsayılan) | Tüm reklam dönemi için "Apple Ads kurulumu / o dönemde `first_holding_added`" oranı; kelime bazında değil | İş yok; kararlar kelime başına CPI ile verilir |
| b. Kelimeyi analitiğe yaz | AdServices atıf token'ı ile Apple'ın atıf servisinden kampanya/kelime kimliği alınıp PostHog kişi niteliği olarak yazılır | Kod değişikliği; Apple atıf API'sinin güncel biçimini doğrula |

Bu ay **a** ile başlanır. Kelime başına ilk varlık verisi gerekiyorsa **b** reklamdan önce
yapılmalıdır; reklam başladıktan sonra eklenirse önceki kurulumların kelime bilgisi kaybolur.

### 2.2 Organik sıralama kontrolü

Mağaza adı "Altın Kasam: Gram Altın Fiyatı", alt başlık "Çeyrek, Gümüş, Alarm, Portföy".
Bu kelimelerde uygulama organik aramada zaten ilk sıralarda çıkıyorsa, reklam yeni kullanıcı
değil, zaten gelecek kullanıcıyı parayla getirir.

0. günde iPhone'da (oturum kapalı veya farklı hesapla) bölüm 3'teki 5 kelimeyi ara, uygulamanın
organik sırasını not et:

| Kelime | Organik sıra (0. gün) | Organik sıra (30. gün) |
| --- | --- | --- |
| gram altın fiyatı | | |
| çeyrek altın fiyatı | | |
| altın alarm | | |
| altın takip | | |
| altın portföy | | |

Organikte ilk 3'te olan kelimenin teklifini düşük tut veya kelimeyi listeden çıkarıp yerine
bölüm 3.2'deki yedeklerden birini koy.

## 3. Kampanya yapısı

**Tek kampanya, tek reklam grubu, 5 tam eşleşme kelimesi.** Keşif (geniş eşleşme + Search Match)
bu ay kapalıdır: genel kelimeler ("altın", "gümüş") düşük teklifle bile 3 dolarlık bütçeyi
yer ve ayrı bir grup payı teklifle kontrol edilemez.

```
Kampanya: AK-Genel-TR     (günlük 3 USD, toplam 90 USD)
└── Reklam grubu: Çekirdek   (tam eşleşme, Search Match KAPALI)
```

Marka (K1) ve rakip (K3) kampanyaları bu ayın planında **yoktur**.

### 3.1 Kelimeler (tam eşleşme)

Seçim mantığı: biri yüksek hacimli fiyat araması, biri ziynet, üçü uygulamanın fiyat
sitelerinden ayrıştığı işler (alarm, takip, portföy).

```
gram altın fiyatı
çeyrek altın fiyatı
altın alarm
altın takip
altın portföy
```

### 3.2 Yedek kelimeler

Bir kelime durdurulursa (bölüm 7) ya da organikte zaten ilk 3'teyse (bölüm 2.2) yerine
sırayla şunlar girer. Aynı anda 5'ten fazla etkin kelime olmaz.

```
altın fiyat alarmı
altın fiyatları
canlı altın
cumhuriyet altını
altın birikim
```

### 3.3 Negatif anahtar kelimeler

Tam eşleşmede negatif gerekmez; Search Match kapalı olduğu için alakasız arama gelmez. Ay
sonunda keşif açılırsa şu liste kampanya düzeyinde eklenir:

```
bedava altın, altın oyunu, altın madeni oyun, altın dişi, altın saat satın al,
altın kolye modelleri, altın iş ilanı, kripto, bitcoin, forex, borsa istanbul hisse
```

## 4. Bütçe ve teklif

### 4.1 Bütçe

Günlük bütçe 3 USD, kampanya toplam (yaşam boyu) bütçesi 90 USD. Toplam bütçe, yanlışlıkla
fazla harcamayı önler.

### 4.2 Teklif (varsayım; ilk hafta güncellenir)

Başlangıç tavan teklifi (CPT): **0,60 USD**, tüm kelimeler için aynı.

0,60 USD doğrulanmamış bir tahmindir. "gram altın fiyatı" gibi kelimelerde bankalar ve büyük
finans uygulamaları da teklif verir; Apple'ın önerdiği aralık bunun üstünde olabilir.

Kural:

- Apple'ın önerdiği teklif aralığına bak, alt yarısından başla.
- Önerilen aralık 1,5 USD'yi geçen kelime 3 dolarlık bütçeyi 2 dokunmada bitirir: o kelimeyi
  yedeklerden biriyle değiştir.
- Günlük bütçe öğleden önce bitiyorsa teklifi düşür; hiç harcama yoksa yükselt.

## 5. Mağaza sayfası

Bu ay **tek sayfa** kullanılır: varsayılan mağaza sayfası veya tek bir Özel Ürün Sayfası
(ilk ekran görüntüsü: canlı gram altın fiyatı ve alarm).

İki sayfayı karşılaştırmak bu bütçeyle sonuç vermez: 45-180 kurulum ikiye bölününce fark
gürültüden ayırt edilemez. Önceki plan sayfaları farklı reklam gruplarına bağlıyordu; bu durumda
sayfa farkı ile kelime farkı birbirine karışır. Sayfa testi, bütçe artırılan ayda tek reklam
grubunda yalnızca ilk ekran görüntüsü değişecek şekilde yapılır.

## 6. Gün gün plan

### Hafta 1 (gün 1-7): kurulum ve ilk veri

| Gün | Yapılacak |
| --- | --- |
| 0 | Bölüm 2'yi tamamla; organik sıraları yaz (2.2) |
| 1 | Kampanyayı bölüm 3-5'e göre kur, Search Match'i kapat, toplam bütçeyi 90 USD yap, yayına al |
| 2 | Harcama var mı bak. Yoksa: kelime onaylandı mı, teklif önerilen aralığın altında mı kontrol et |
| 3 | Gösterim, dokunma, kurulum sayısına bak; **hiçbir şeyi değiştirme** (öğrenme dönemi) |
| 4-6 | Her gün yalnızca bütçe harcaması ve hata durumu kontrol edilir |
| 7 | **Hafta 1 değerlendirmesi** (bölüm 7); önerilen aralığı çok yüksek çıkan kelimeyi değiştir |

### Hafta 2 (gün 8-14): ayıklama

| Gün | Yapılacak |
| --- | --- |
| 10 | Hiç gösterim almayan kelimenin teklifini %20 artır |
| 14 | **Hafta 2 değerlendirmesi**: kelime başına CPI ve dokunma → kurulum oranı. Durdurma kuralı (bölüm 7) ilk kez uygulanır |

### Hafta 3 (gün 15-21): odaklanma

| Gün | Yapılacak |
| --- | --- |
| 15 | Durdurulan kelimenin yerine yedek kelime ekle (bölüm 3.2) |
| 17 | CPI'ı ortalamanın belirgin altında olan kelimenin teklifini %10-20 artır (tek seferde fazlası değil) |
| 21 | **Hafta 3 değerlendirmesi** |

### Hafta 4 (gün 22-30): karar

| Gün | Yapılacak |
| --- | --- |
| 22 | Kurulum getirmeyen kelimeleri durdur, bütçeyi en iyi 2-3 kelimede topla |
| 25 | Marka adı ("altın kasam") arama alıyor mu bak; marka kampanyası (K1) gerekir mi karar ver |
| 28 | Ay sonu raporunu hazırla (bölüm 8); organik sıraları yeniden yaz (2.2) |
| 30 | Kampanyayı durdur ya da sonraki ay için bütçeyi güncelle; kararı bölüm 9'a göre ver |

Hafta 4'te veri hâlâ azsa (kelime başına 15 dokunmanın altı) kampanyayı aynı yapıyla 30 gün
daha uzatmak, yeni karar vermekten iyidir.

## 7. Haftalık değerlendirme kuralları

Her hafta aşağıdaki tablo doldurulur:

| Ölçü | Hafta 1 | Hafta 2 | Hafta 3 | Hafta 4 |
| --- | --- | --- | --- | --- |
| Harcama (USD) | | | | |
| Gösterim | | | | |
| Dokunma | | | | |
| Dokunma oranı (TTR) | | | | |
| Kurulum (Apple Ads) | | | | |
| Dokunma → kurulum oranı | | | | |
| Kurulum başı maliyet (CPI) | | | | |
| Aynı dönemde `first_holding_added` (toplam, tüm kullanıcılar) | | | | |
| Pro'ya geçen (RevenueCat, Apple Ads atıflı) | | | | |

Kelime başına ayrı bir satır tutulur: dokunma, kurulum, CPI.

Karar kuralları (varsayım eşikleri):

| Durum | Eylem |
| --- | --- |
| Harcama günlük bütçenin %50'sinden az | Teklifi yükselt |
| Bütçe öğleden önce bitiyor | Teklifi düşür |
| Bir kelimede **15 dokunma** sonrası 0 kurulum | Kelimeyi durdur, yedekle değiştir |
| Bir kelimenin önerilen teklifi 1,5 USD üstünde | Kelimeyi yedekle değiştir |
| Dokunma oranı düşük, gösterim yüksek | Mağaza sayfasının ilk ekran görüntüsünü ve alt başlığı kontrol et |
| Kurulum var, aynı dönemde `first_holding_added` artmıyor | Sorun reklamda değil ilk açılış akışında; ürünü düzelt |
| Bir kelime CPI'ı ortalamanın belirgin altında | Teklifini artır |

## 8. Ay sonu raporu (gün 28)

Çıkarılacak cevaplar:

1. Toplam harcama, kurulum, CPI.
2. Kelime sıralaması (CPI'a göre); en iyi 2-3 kelime.
3. Durdurulan kelimeler ve nedeni.
4. Reklam dönemi ile önceki 30 gün arasında `first_holding_added` farkı (toplam düzeyde).
5. Apple Ads atıflı Pro geçişleri (RevenueCat).
6. Organik sıralarda değişim (bölüm 2.2 tablosu).
7. Kelime başına ilk varlık maliyeti: yalnızca bölüm 2.1'deki **b** yolu kurulduysa.

## 9. Ay sonu karar ağacı

| Sonuç | Karar |
| --- | --- |
| CPI makul, reklam döneminde ilk varlık ekleme arttı | Bütçeyi kademeli artır (örn. 5-8 USD/gün); kelime sayısını bütçeyle orantılı artır; ölçüm **b** yolunu kur; sayfa testi ve keşif grubunu ekle |
| CPI iyi ama ilk varlık ekleme artmadı | Reklamı durdur; önce ilk açılış akışını düzelt, sonra yeniden başla |
| CPI yüksek, dokunma oranı düşük | Kelime ve mağaza sayfası mesajını yenile; başka kanallara (bkz. `REKLAM_VE_BUYUME.md`) geç |
| Veri çok az | Aynı yapıyla 30 gün daha çalıştır; karar verme |

"Makul maliyet", Pro abonelik geliri ve ortalama kullanıcı değeri bilinmeden tanımlanamaz.
Kabul edilebilir maliyet tahmini aylık Pro geliri ve dönüşüm oranıyla hesaplanmalıdır; bu
belgede sayısal eşik **önerilmez**.

## 10. Hatalar ve dikkat edilecekler

- Ay içinde 5'ten fazla etkin kelime kullanma; bütçe bölünür ve hiçbir kelimede karar verecek
  veri toplanmaz.
- Search Match'i açık bırakma; varsayılan olarak açık gelebilir, reklam grubu ayarında kontrol et.
- Öğrenme döneminde (ilk 3-4 gün) teklifi sık değiştirme.
- Aynı anda hem sayfayı hem kelimeyi değiştirme; sonucun nedeni anlaşılmaz.
- "Kesin kazanç", "garanti", "para kazandırır" gibi ifadeler kullanma; Apple finans reklamlarını
  sıkı denetler. Uygulamanın kendi ifadesi: "Yatırım tavsiyesi değildir".
- Rakip marka adlarını kelime olarak ilk ayda kullanma.
- Apple Ads panelindeki kurulum sayısı ile uygulamanın kendi analitiği tam eşleşmeyebilir
  (atıf penceresi ve gizlilik kısıtları); karar verirken ikisini birlikte oku.

## 11. Kısa kontrol listesi

- [ ] Ölçüm yolu seçildi (bölüm 2.1: a ya da b)
- [ ] Organik sıralar 0. günde yazıldı (bölüm 2.2)
- [ ] Mağaza sayfası: başlık, alt başlık, ekran görüntüleri güncel
- [ ] Kampanya: 3 USD/gün, toplam 90 USD, Türkiye, iPhone
- [ ] Tek reklam grubu, 5 tam eşleşme kelimesi, Search Match kapalı
- [ ] Gün 7, 14, 21, 28 değerlendirme tabloları dolduruldu
- [ ] Ay sonu raporu ve karar (bölüm 9)
