# Hediye kodu (ücretsiz süreli Pro)

Kullanıcı **Ayarlar › Üyelik › Hediye kodu kullan** ya da ödeme ekranının altındaki **Hediye kodu**
bağlantısından kodu girer. Firebase `redeemCode` fonksiyonu kodu doğrular ve kullanıcının RevenueCat
kaydına koddaki süre kadar **promosyon Pro'su** verir. Süre dolunca RevenueCat Pro'yu kendisi kapatır.
Ödeme bilgisi istenmez, otomatik yenileme olmaz.

## Bir kez yapılacak kurulum

1. RevenueCat → Project settings → **API keys** → **Secret API key (v1)** oluştur / kopyala.
2. Secret'ı Firebase'e kaydet:
   ```bash
   cd firebase && firebase functions:secrets:set REVENUECAT_SECRET_KEY
   ```
3. Entitlement adı `premium` değilse: `firebase/functions/.env` içine `REVENUECAT_ENTITLEMENT=<ad>`.
4. Fonksiyonu yayınla:
   ```bash
   cd firebase/functions && npm run deploy
   ```

## Kod tanımlama — komut satırı (önerilen)

Firebase CLI oturumunla (`npx firebase-tools login`) doğrudan Firestore'a yazar:

```bash
npm run promo -- create --months 1 --max 100 --expires 2026-12-31 --note "Instagram çekilişi"
npm run promo -- create --code ALTIN2026 --months 3 --max 50 --expires 2027-01-31
npm run promo -- create --months 1 --max 1 --count 20 --note "Tek kullanımlık 20 kod"
npm run promo -- list
npm run promo -- disable --code ALTIN2026
npm run promo -- enable --code ALTIN2026
```

- `--code` yoksa tahmin edilmesi zor rastgele kod üretilir (`AK-7KQ3-M9XT`).
- `--expires 2026-12-31` → o günün 23:59'una (İstanbul) kadar geçerli. Yazılmazsa süresiz.
- `--max` yazılmazsa sınırsız kullanım. `--days 7` ile gün cinsinden süre de verilebilir.

`promoCodes/ORNEK-KOD` kapalı bir şablon belgedir; konsolda alan türlerini görmek içindir.

## Kod tanımlama — Firebase konsolu → Firestore

`promoCodes` koleksiyonunda yeni belge oluştur. **Belge kimliği = kodun kendisi, BÜYÜK harf**
(A–Z, 0–9 ve `-`, 4–32 karakter). Örn. `ALTIN2026`. Tahmin edilmesi zor kodlar seç (8+ karakter).

| Alan | Tür | Açıklama |
|---|---|---|
| `months` | number | Kaç aylık Pro (ör. `1`, `3`, `12`) |
| `days` | number | (isteğe bağlı) Ay yerine/ek olarak gün (ör. `7`) |
| `maxUses` | number | Toplam kaç kişi kullanabilir. Yazılmazsa sınırsız |
| `expiresAt` | timestamp | Bu tarihten sonra kod kullanılamaz. Yazılmazsa süresiz |
| `active` | boolean | (isteğe bağlı) `false` → kod anında kapanır |
| `usedCount` | number | Sunucu tutar; `0` yaz ya da hiç ekleme |
| `note` | string | (isteğe bağlı) Kendi notun: kampanya / kime verildi |

Kullananlar `promoCodes/{KOD}/redemptions` altında görünür (`appUserId`, `installId`, `grantedUntil`).

## Kurallar

- Aynı kod aynı kullanıcı (RevenueCat kimliği) ya da aynı cihaz kurulumu tarafından bir kez kullanılır.
- Kullanıcının süren bir promosyon Pro'su varsa yeni süre onun **bitişine eklenir**.
- Süre dolunca uygulama açık olsa bile Pro kapanır: bitiş anında ve uygulama öne geldiğinde RevenueCat'e
  yeniden sorulur. Çevrimdışı kullanıcıda da yenilenmeyecek haklar cihaz saatiyle kesilir (SDK'nın 3 günlük
  çevrimdışı toleransı bu haklara uygulanmaz). Yenilenen aboneliklere bu kural uygulanmaz.
- Kaba kuvvete karşı: kurulum başına saatte 10, IP başına saatte 30 deneme.
- RevenueCat'e yazılamazsa ayrılan hak geri bırakılır (sayaç düşer, kayıt silinir).
- Kullanıcı sonradan hesap bağlarsa (Google/Apple) RevenueCat anonim kimliği hesaba taşır, Pro da onunla gider.
- Bir kullanıcının promosyonunu iptal etmek: RevenueCat panelinde müşteriyi aç → Entitlements → Revoke.

## Mağaza notu

App Store kural 3.1.1, uygulama içi satın alma dışında "kendi lisans anahtarı" ile özellik açmayı kısıtlar.
Ücretsiz hediye/promosyon kodu riskli bir alandır; incelemede sorun çıkarsa iOS'ta App Store Connect
**Offer Codes** kullanılabilir. Google Play'de de benzer şekilde Play promosyon kodları vardır.
