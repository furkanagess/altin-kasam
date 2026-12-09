# Fiyat aracısı (relay)

Hasfiyat'ın WebSocket akışını **tek bağlantıyla** alıp Altın Kasam uygulamalarına dağıtan küçük
Node servisi. Uygulama artık 20 sn'de bir REST'e sormaz; fiyat değiştikçe (~1,5 sn) gelir.

```
Hasfiyat WS ──(tek bağlantı, anahtar burada)──> relay ──(/stream, anahtarsız)──> iOS / Android / web
                                                  └── /snapshot → /api/prices ve alarm kontrolü
```

## Canlı kurulum

- Fly.io uygulaması `altin-kasam-relay` (kişisel org), Frankfurt, tek makine shared-cpu-1x 512 MB.
- Adres: `https://altin-kasam-relay.fly.dev` · akış `wss://altin-kasam-relay.fly.dev/stream`.
- Gizli değişken: `HASFIYAT_API_KEY` (`fly secrets list -a altin-kasam-relay`).
- EAS production: `EXPO_PUBLIC_PRICE_STREAM_URL`, `PRICE_RELAY_URL` tanımlı.
- Güncelleme: `cd relay && fly deploy` · kayıtlar: `fly logs -a altin-kasam-relay`.

## Neden ayrı bir sunucu

- Hasfiyat Starter pakette **1 eşzamanlı WebSocket bağlantısı** veriyor (Pro 4, Enterprise 10);
  her kullanıcı doğrudan bağlanamaz.
- Anahtar bağlantı adresinde (`token=`) durur; uygulamaya konamaz.
- Expo Hosting (Cloudflare Workers) ve Firebase Functions istek-yanıt çalışır, sürekli açık bir
  dış bağlantı tutamaz. Bu süreç **sürekli çalışan tek bir kopya** olmalıdır.

## Uçlar

| Uç | Ne döner |
| --- | --- |
| `WS /stream` | Bağlanınca `{ type: 'snapshot', source, lastUpdate, stale, items }`, sonra `{ type: 'patch', items: [değişenler] }` (en sık 1 sn'de bir). `?titles=KÜLÇE ALTIN,USD/TL,...` ile yalnızca istenen kalemler. |
| `GET /snapshot` | `/api/prices` ile aynı gövde (`HasfiyatPricesResponse`). |
| `GET /health` | `upstream`, `stale`, `streamDown`, `lastStreamMessageAgoMs`, `items`, `clients`. |

`items` biçimi uygulamadaki `HasfiyatItem` ile aynıdır: `{ title, bid, ask, changePercent, day }`.
Yalın yamada `day` gelmez (istemci öncekini korur); gün istatistiği değişince tam kalem gelir.

## Davranış

- **Akış:** kopunca 1 sn → 30 sn artan beklemelerle yeniden bağlanır. Anahtar/paket hatasında
  (`1008`) 5 dakika bekler.
- **Günlük istatistik:** açılış, önceki kapanış ve değişim yüzdesi akışta yok; 5 dakikada bir
  `GET /api/prices?stats=1&turetilmis=1` ile alınır (~8.640 istek/ay). Yüzde her mesajda önceki
  kapanışa göre yeniden hesaplanır.
- **Türetilmiş kalemler:** `ALTIN/GÜMÜŞ` ons fiyatlarından hesaplanır (REST değeriyle ±0,03 içinde
  ölçüldü). `GRAM ALTIN` akış canlıyken gönderilmez; uygulama gram altında önce `KÜLÇE ALTIN`'ı kullanır.
- **Yedek:** akıştan 30 sn mesaj gelmez ve bağlantı da yoksa REST 20 sn'de bir sorulur. O da
  başarısızsa `stale: true` gönderilir ve uygulama "eski veri" gösterir.
- **Koruma:** toplam 5.000, IP başına 20 bağlantı (`MAX_CLIENTS`, `MAX_CLIENTS_PER_IP`); istemci
  mesajı en çok 1 KB; yavaş istemcinin kuyruğu 512 KB'ı geçerse bağlantısı kesilir. Ölü bağlantılar
  25 sn'lik ping ile temizlenir.

## Yerelde çalıştırma

```bash
cd relay && npm install && npm run dev
```

`npm run dev`, kökteki `.env.local`'dan `HASFIYAT_API_KEY`'i okur. Uygulamanın bağlanması için
kökteki `.env.local`'a:

```
EXPO_PUBLIC_PRICE_STREAM_URL=ws://localhost:8080/stream
PRICE_RELAY_URL=http://localhost:8080
```

Not: yerel relay de Hasfiyat'taki tek bağlantı hakkını kullanır. Üretimdeki relay çalışırken
yerelde açmayın.

Testler: `npm test`.

## Dağıtım

Ortam değişkenleri: `HASFIYAT_API_KEY` (gizli, zorunlu), `PORT` (platform verir), isteğe bağlı
`HASFIYAT_SOURCE` (varsayılan `harem`), `MAX_CLIENTS`, `MAX_CLIENTS_PER_IP`.

Hangi platform olursa olsun: **en az 1, en çok 1 kopya**, uyku/ölçekleme kapalı, sağlık kontrolü
`/health`. Güncelleme sırasında eski ve yeni kopya kısa süre çakışabilir; yeni kopya bağlantı hakkını
alana kadar yeniden dener, bu sırada `/snapshot` REST yedeğiyle çalışır.

**Fly.io** (önerilen; `fly.toml` ve Dockerfile hazır, shared-cpu-1x 512 MB ≈ 3,7 $/ay):

```bash
cd relay
fly apps create altin-kasam-relay          # ad doluysa fly.toml'daki `app`'i değiştirin
fly secrets set HASFIYAT_API_KEY=... --stage
fly deploy --ha=false                      # tek makine
fly scale count 1
```

`fly.toml`: `auto_stop_machines = "off"`, `min_machines_running = 1`, rolling dağıtım (eski makine
durur, yenisi başlar). Adres: `https://altin-kasam-relay.fly.dev` (`/stream` için `wss://`).

**Google Cloud Run** (Firebase projesiyle aynı hesap):

```bash
cd relay
gcloud run deploy altin-kasam-relay --source . --region europe-west1 \
  --min-instances 1 --max-instances 1 --no-cpu-throttling --timeout 3600 \
  --set-secrets HASFIYAT_API_KEY=HASFIYAT_API_KEY:latest --allow-unauthenticated
```

Cloud Run WebSocket bağlantısını en çok `--timeout` kadar açık tutar; uygulama kopunca kendiliğinden
yeniden bağlanır.

Dağıtımdan sonra:

1. `curl https://<adres>/health` → `"upstream":"open"`.
2. EAS ortamına `EXPO_PUBLIC_PRICE_STREAM_URL=wss://<adres>/stream` (uygulama) ve
   `PRICE_RELAY_URL=https://<adres>` (sunucu) ekleyin.
3. Sunucuyu yeniden yayımlayın (`/api/prices` için) ve yeni bir JS güncellemesi/derleme çıkın:
   `EXPO_PUBLIC_` değişkenleri pakete derleme anında girer.
