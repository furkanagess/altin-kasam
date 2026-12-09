# Haftalık analiz: Firebase'den elle giriş

Uygulama haftalık analizleri Firestore `weeklyAnalyses` koleksiyonundan okur (`weeklyAnalyses` Cloud Function'ı üzerinden). Yeni hafta için uygulama güncellemesi gerekmez; en fazla 5 dk içinde görünür.

## Şablon

1. **Tek cümlede özet** (`summary`)
2. **Haftalık beklenti ve takip seviyeleri** (`outlook`, `levels`)
3. **Geri kalan bölümler**: başlık + yorum (`sections`)

## Yeni hafta ekleme (Firebase Console → Firestore → `weeklyAnalyses` → Doküman ekle)

Belge kimliği: `2026-w47` (yıl-hafta; sıralama `weekStart`'a göre yapılır).
Uygulamada her zaman yalnızca en son 5 yayımlanmış hafta gösterilir; daha eskiler Firestore'da kalır ama listelenmez.

| Alan | Tür | Örnek |
|---|---|---|
| `weekStart` | string | `2026-11-16` (pazartesi) |
| `publishedAt` | string | `2026-11-16T07:00:00.000Z` (boşsa `weekStart` kullanılır) |
| `published` | boolean | `true` (false/yok ise uygulamada görünmez; taslak için) |
| `summary` | string | tek cümle |
| `outlook` | array of map | `{ metal: "gold" \| "silver", direction: "up" \| "down" \| "neutral", note: "…" }` |
| `levels` | array of map | `{ label: "Ons altın", support: "3.950 $", resistance: "4.100 $" }` ya da tek değer için `{ label, value }` |
| `sections` | array of map | `{ title: "Dolar ve faiz", comment: "…" }` |

Örnek içerik: `firebase/public/weekly-analyses.json`. Bölüm alanları `title`/`comment`'tir (`heading`/`body` uygulamada görünmez). Denetim: `npm run weekly:check`. Konsola girmeden yayımlamak: `npm run weekly:publish -- 2026-w50` (Firebase CLI oturumuyla Firestore'a yazar).

Video/metinden yeni hafta hazırlamak için Claude Code skill'i: `.claude/skills/haftalik-analiz/` (`/haftalik-analiz`).

## Kurulum (bir kez)

```bash
cd firebase && firebase deploy --only functions:weeklyAnalyses
```

Ardından `.env.local` içine fonksiyon adresini yaz ve uygulamayı yeniden başlat:

```
EXPO_PUBLIC_WEEKLY_ANALYSIS_URL=https://us-central1-altin-kasam-628d2.cloudfunctions.net/weeklyAnalyses
```

Tanımlı değilse uygulama repodaki `weekly-analyses.json` dosyasına (`/api/weekly`) düşer.
Firestore kuralları değişmez: istemci doğrudan okumaz, yalnızca fonksiyon okur.
