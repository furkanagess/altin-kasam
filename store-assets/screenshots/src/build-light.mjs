// Mağaza ekran görüntüleri v4 (1206×2622) — açık krem tema, App Store header / arama görseliyle aynı dil.
// İlke: kısa vurucu başlık + büyük telefon (gerçek ekran, src/raw/*.png) + ekran başına öne çıkan alan ve etiket.
// Zamansız: ham ekranlardaki tarih, saat ve "x gün kaldı" gibi eskiyen bilgiler önce temizlenir (TEMIZLE).
// Çalıştırma: node store-assets/screenshots/src/build-light.mjs   (KEEP_HTML=1 ara dosyaları .tmp'de bırakır)
// Tüm koordinatlar ham görüntünün 1206×2622 piksel uzayındadır.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..');
const RAW = path.join(HERE, 'raw');
const FONTS = pathToFileURL(path.join(HERE, 'fonts')).href;
const TMP = path.join(HERE, '.tmp');
const CLEAN = path.join(TMP, 'clean');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = 1206, H = 2622, RAW_W = 1206;
const PHONE_W = 880, PHONE_PAD = 20, PHONE_TOP = 600;
const SCREEN_X = (W - PHONE_W) / 2 + PHONE_PAD;
const S = (PHONE_W - PHONE_PAD * 2) / RAW_W; // ham → telefon içi ölçek
fs.mkdirSync(CLEAN, { recursive: true });

const chrome = (htmlPath, pngPath, w = W, h = H) =>
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${w},${h}`, '--virtual-time-budget=6000', '--allow-file-access-from-files',
    `--screenshot=${pngPath}`, pathToFileURL(htmlPath).href,
  ], { stdio: 'ignore' });

// ---------- 1) Temizleme: tarih/saat gibi eskiyen alanlar ----------
// erase: [x,y,w,h] bölgeyi üst ve alt kenar piksellerinden dikey geçişle doldurur (düz ve degrade zeminde iz bırakmaz).
// copy:  [sx,sy,w,h,dx,dy] özgün görüntüden parça taşır (uygulamanın kendi yazısını korur).
// text:  { t, x, y, font, color | colorFrom:[x,y,w,h] } — colorFrom bölgedeki en koyu pikseli yazı rengi alır.
const SYS = 'system-ui, -apple-system';
const TEMIZLE = {
  market: [
    { erase: [305, 212, 245, 70] }, // saat
    { erase: [0, 1500, 1206, 58] }, // grafik tarih ekseni
  ],
  kasa: [
    { erase: [105, 372, 480, 60] }, // "2026 hedefi · 30 gün kaldı"
    { text: { t: 'Yıllık birikim hedefi', x: 112, y: 417, font: `400 34px ${SYS}`, colorFrom: [110, 380, 300, 45] } },
    { erase: [585, 900, 240, 60] }, // saat
    { erase: [0, 1680, 1206, 58] }, // grafik tarih ekseni
  ],
  alarm: [{ erase: [228, 795, 240, 62] }], // saat
  takvim: [
    // "3 Aralık Perşembe · 10:00 · Kasım verisi" → "Perşembe · 10:00"
    { erase: [262, 610, 700, 52] },
    { copy: [410, 610, 304, 52, 268, 610] },
    // Gün başlıkları: "4 ARALIK CUMA · 2 GÜN SONRA" → "2 GÜN SONRA"
    { erase: [60, 1108, 720, 58] }, { copy: [418, 1108, 280, 58, 66, 1108] },
    { erase: [60, 1632, 820, 60] }, { copy: [522, 1632, 278, 60, 66, 1632] },
    { erase: [60, 2209, 840, 60] }, { copy: [529, 2209, 280, 60, 66, 2209] },
  ],
  analiz: [
    { erase: [100, 592, 890, 90] }, // "30 Kasım – 6 Aralık 2026"
    { text: { t: 'Bu haftanın görünümü', x: 109, y: 664, font: `800 76px ${SYS}`, color: '#FFFFFF' } },
    { erase: [105, 2465, 360, 60] }, // bozuk etiket "In aşamadığı bölge"
    { text: { t: 'Aşılamayan bölge', x: 112, y: 2507, font: `500 34px ${SYS}`, colorFrom: [110, 2470, 300, 45] } },
  ],
  rapor: [
    { erase: [218, 430, 660, 62] }, // "3 Kasım 2026 Salı 10:00 · Ekim verisi"
    { text: { t: 'TÜİK · Aylık veri', x: 226, y: 473, font: `400 34px ${SYS}`, colorFrom: [222, 436, 400, 45] } },
  ],
  liste: [],
};

for (const [name, ops] of Object.entries(TEMIZLE)) {
  const src = path.join(RAW, `${name}.png`);
  const dst = path.join(CLEAN, `${name}.png`);
  if (!ops.length) { fs.copyFileSync(src, dst); continue; }
  const data = `data:image/png;base64,${fs.readFileSync(src).toString('base64')}`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}canvas{display:block}</style></head><body>
<canvas id="c" width="${W}" height="${H}"></canvas><script>
const OPS = ${JSON.stringify(ops)};
const img = new Image();
img.onload = () => {
  const c = document.getElementById('c'), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const o = document.createElement('canvas'); o.width = ${W}; o.height = ${H};
  const og = o.getContext('2d', { willReadFrequently: true }); og.drawImage(img, 0, 0);
  const darkest = ([x, y, w, h]) => {
    const d = og.getImageData(x, y, w, h).data; let best = 999, rgb = '#000';
    for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; if (l < best) { best = l; rgb = 'rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')'; } }
    return rgb;
  };
  for (const op of OPS) {
    if (op.erase) {
      const [x, y, w, h] = op.erase;
      const top = g.getImageData(x, y - 1, w, 1).data, bot = g.getImageData(x, y + h, w, 1).data;
      const out = g.createImageData(w, h);
      for (let j = 0; j < h; j++) { const t = (j + 1) / (h + 1);
        for (let i = 0; i < w; i++) for (let k = 0; k < 4; k++) out.data[(j * w + i) * 4 + k] = top[i * 4 + k] * (1 - t) + bot[i * 4 + k] * t; }
      g.putImageData(out, x, y);
    }
    if (op.copy) { const [sx, sy, w, h, dx, dy] = op.copy; g.drawImage(o, sx, sy, w, h, dx, dy, w, h); }
    if (op.text) { const t = op.text; g.font = t.font; g.fillStyle = t.color || darkest(t.colorFrom); g.fillText(t.t, t.x, t.y); }
  }
};
img.src = ${JSON.stringify(data)};
</script></body></html>`;
  const htmlPath = path.join(TMP, `clean-${name}.html`);
  fs.writeFileSync(htmlPath, html);
  chrome(htmlPath, dst);
}
const raw = (n) => pathToFileURL(path.join(CLEAN, `${n}.png`)).href;

// ---------- 2) Kompozisyon ----------
const etiket = (tag, side = 'left') =>
  tag ? `<span class="tag" style="${side === 'left' ? 'left:48px' : 'right:48px'}">${tag}</span>` : '';

// Ham ekranın (x,y,w,h) bölgesini z ölçeğiyle büyütüp verilen merkeze (cx,cy) yerleştirir.
const popAt = (shot, { x, y, w, h, z = 0.96, rot = 0 }, cx, cy, tag, side) => {
  const cw = w * z, ch = h * z;
  return `<div class="pop" style="left:${cx - cw / 2}px;top:${cy - ch / 2}px;width:${cw}px;height:${ch}px;transform:rotate(${rot}deg);
    background-image:url(${raw(shot)});background-size:${RAW_W * z}px auto;background-position:${-x * z}px ${-y * z}px">${etiket(tag, side)}</div>`;
};
// Bölgeyi telefondaki kendi yerinin üstüne kaldırır.
const pop = (shot, r, tag, side) =>
  popAt(shot, r, SCREEN_X + (r.x + r.w / 2) * S, PHONE_TOP + PHONE_PAD + (r.y + r.h / 2) * S + (r.dy || 0), tag, side);

const IKON = `<svg viewBox="0 0 24 24" fill="none" color="#8A6428" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><rect width="24" height="24" rx="5.4" fill="#FFF8EC"/><g transform="translate(12 12) scale(.66) translate(-12 -12)"><circle cx="12" cy="12" r="9.8"/><path d="M12 5.05L12 4.1M15.47 5.98L15.95 5.16M18.02 8.52L18.84 8.05M18.95 12L19.9 12M18.02 15.47L18.84 15.95M15.47 18.02L15.95 18.84M12 18.95L12 19.9M8.52 18.02L8.05 18.84M5.98 15.48L5.16 15.95M5.05 12L4.1 12M5.98 8.52L5.16 8.05M8.52 5.98L8.05 5.16"/><circle cx="12" cy="12" r="4.9"/><path fill="currentColor" stroke-width=".5" d="M11.45 12.45A1.35 1.35 0 1 1 12.55 12.45L12.95 14.55H11.05Z"/></g></svg>`;

// Yükselen soluk grafik zemini (sabit tohum → her görselde farklı ama tekrarlanabilir)
const grafik = (tohum) => {
  let x = tohum; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const seri = (n, y0, y1, g) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n; return [W * t, y0 + (y1 - y0) * (t * t * 0.35 + t * 0.65) + (r() - 0.5) * g * (i % 2 ? 1 : -0.6)];
  });
  const yol = (p) => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
  const a = seri(16, 2250, 900, 90), b = seri(12, 2450, 1250, 80);
  let s = `<svg class="grafik" width="${W}" height="${H}" fill="none"><defs>
   <linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9B46A" stop-opacity=".32"/><stop offset="1" stop-color="#D9B46A" stop-opacity="0"/></linearGradient></defs>
   <g stroke="#B8893B" stroke-opacity=".09" stroke-width="2">`;
  for (let y = 120; y < H; y += 200) s += `<line x1="0" x2="${W}" y1="${y}" y2="${y}"/>`;
  for (let xx = 100; xx < W; xx += 200) s += `<line y1="0" y2="${H}" x1="${xx}" x2="${xx}"/>`;
  s += `</g><path d="${yol(b)} L${W} ${H} L0 ${H}Z" fill="url(#d)" opacity=".55"/>
   <path d="${yol(b)}" stroke="#B8893B" stroke-opacity=".2" stroke-width="4"/>
   <path d="${yol(a)} L${W} ${H} L0 ${H}Z" fill="url(#d)"/>
   <path d="${yol(a)}" stroke="#B8893B" stroke-opacity=".55" stroke-width="6" stroke-linejoin="round"/></svg>`;
  return s;
};

const CSS = `
@font-face{font-family:Manrope;src:url(${FONTS}/Manrope.ttf)}
@font-face{font-family:Inter;src:url(${FONTS}/Inter.ttf)}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{font-family:Inter,sans-serif;color:#14181F;position:relative;-webkit-font-smoothing:antialiased;
 background:radial-gradient(900px 900px at 50% 58%,#FFFBF3 0%,rgba(255,251,243,0) 100%),linear-gradient(180deg,#F6F0E4 0%,#EFE6D3 60%,#E7D8B6 100%)}
.grafik{position:absolute;left:0;top:0}
.head{position:absolute;top:150px;left:0;right:0;text-align:center;padding:0 60px;z-index:6}
h1{font:800 112px/1.04 Manrope;letter-spacing:-3.5px}
h1 em{font-style:normal;background:linear-gradient(100deg,#C99A45,#8A6428);-webkit-background-clip:text;color:transparent}
.sub{margin:30px auto 0;max-width:1000px;font:500 44px/1.3 Inter;color:#5C6573;letter-spacing:-.3px}
.phone{position:absolute;left:50%;top:${PHONE_TOP}px;width:${PHONE_W}px;margin-left:-${PHONE_W / 2}px;z-index:3;border-radius:128px;padding:${PHONE_PAD}px;
 background:linear-gradient(145deg,#2A2F38,#0E1116 60%,#20252D);
 box-shadow:0 0 0 3px #3A404A inset,0 80px 160px rgba(80,58,20,.30),0 20px 44px rgba(20,24,31,.18)}
.phone img{display:block;width:100%;border-radius:110px}
.pop{position:absolute;z-index:8;border-radius:44px;background-repeat:no-repeat;background-color:#F3F0EA;
 outline:4px solid #D3A653;outline-offset:0;
 box-shadow:0 50px 100px rgba(80,58,20,.30),0 14px 30px rgba(80,58,20,.16),0 0 0 14px rgba(211,166,83,.18),0 0 140px rgba(217,170,80,.45)}
.tag{position:absolute;top:-34px;z-index:2;display:inline-flex;align-items:center;gap:14px;padding:16px 30px 16px 26px;border-radius:999px;
 background:linear-gradient(135deg,#1C2129,#0E1116);color:#F1D08A;font:800 30px/1 Manrope;letter-spacing:2px;white-space:nowrap;
 box-shadow:0 14px 30px rgba(20,24,31,.30),0 0 0 3px rgba(211,166,83,.55)}
.tag::before{content:"";width:16px;height:16px;border-radius:50%;background:#E3B65C;box-shadow:0 0 0 6px rgba(227,182,92,.25)}
.bildirim{position:absolute;z-index:9;left:70px;right:70px;padding:30px 36px;display:flex;align-items:center;gap:28px;
 border-radius:52px;background:rgba(255,252,247,.97);border:2px solid #E8DCC4;
 box-shadow:0 40px 80px rgba(80,58,20,.22),0 10px 24px rgba(80,58,20,.10)}
.bildirim svg{width:100px;height:100px;flex:none;border-radius:24px;box-shadow:0 0 0 2px #E8D5A8}
.bildirim .ust{display:flex;justify-content:space-between;font:700 28px/1 Inter;color:#8A93A1;letter-spacing:.5px}
.bildirim b{display:block;margin-top:10px;font:800 42px/1.1 Manrope;letter-spacing:-.8px}
.bildirim p{margin-top:6px;font:500 32px/1.2 Inter;color:#5C6573}
`;

// Altın çeşitleri listesinden satırlar (liste.png): gram 24 ayar, çeyrek, 10 gr bilezik.
const SATIR = { gram: { x: 26, y: 511, w: 1040, h: 200 }, ceyrek: { x: 26, y: 1510, w: 1040, h: 200 }, bilezik: { x: 26, y: 911, w: 1040, h: 200 } };

const shots = [
  { file: '01-canli-altin-fiyatlari', raw: 'market', tohum: 7,
    title: 'Altın fiyatları<br><em>anlık</em> cebinde', sub: 'Gram, çeyrek, bilezik: hepsi canlı',
    extra: () =>
      popAt('liste', { ...SATIR.gram, z: 1, rot: -2 }, W / 2 - 14, 1860, 'CANLI FİYAT') +
      popAt('liste', { ...SATIR.ceyrek, z: 1, rot: 1.5 }, W / 2 + 14, 2075) +
      popAt('liste', { ...SATIR.bilezik, z: 1, rot: -1.5 }, W / 2 - 10, 2290) },
  { file: '02-altin-portfoyu-kasa', raw: 'kasa', tohum: 11,
    title: 'Birikimin<br><em>tek bakışta</em>', sub: 'Toplam varlığın ve kârın bir arada',
    extra: () => pop('kasa', { x: 30, y: 630, w: 1146, h: 340, z: 0.98, rot: -1.5, dy: 40 }, 'KÂR / ZARAR ANLIK', 'right') },
  { file: '03-altin-fiyat-alarmi', raw: 'alarm', tohum: 19,
    title: 'Hedef fiyatta<br><em>alarm</em> çalsın', sub: 'İstediğin fiyata gelince anında haber al',
    extra: () => `<div class="bildirim" style="top:${PHONE_TOP + 70}px">${IKON}
        <div style="flex:1"><div class="ust"><span>ALTIN KASAM</span><span>şimdi</span></div>
        <b>Gram Altın ₺6.193,00 oldu</b><p>Satış hedefine ulaştı</p></div></div>` +
      pop('alarm', { x: 30, y: 935, w: 1146, h: 550, z: 0.98, rot: 1.5, dy: 50 }, 'TEK DOKUNUŞLA HEDEF', 'right') },
  { file: '04-fed-tcmb-ekonomik-takvim', raw: 'takvim', tohum: 23,
    title: 'Kritik veriyi<br><em>kaçırma</em>', sub: 'Fed, TCMB ve enflasyon takvimi tek yerde',
    extra: () => pop('takvim', { x: 45, y: 375, w: 1116, h: 625, z: 0.98, rot: -1.5, dy: 50 }, '15 DK ÖNCE HATIRLATMA', 'right') },
  { file: '05-haftalik-altin-analizi', raw: 'analiz', tohum: 29,
    title: 'Haftalık<br><em>altın analizi</em>', sub: 'Altın ve gümüşün yönü, her hafta sade bir dille',
    extra: () => pop('analiz', { x: 45, y: 1110, w: 1116, h: 565, z: 0.98, rot: 1.5, dy: 20 }, 'HER HAFTA YENİ') },
  { file: '06-altin-ve-gumus-etkisi', raw: 'rapor', tohum: 31,
    title: 'Veri altını<br><em>nasıl etkiledi?</em>', sub: 'Her açıklamadan sonra piyasanın tepkisi',
    extra: () => pop('rapor', { x: 40, y: 1370, w: 1126, h: 395, z: 0.98, rot: -1.5, dy: -10 }, 'AÇIKLAMA SONRASI 24 SAAT', 'right') },
];

for (const s of shots) {
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
${grafik(s.tohum)}
<div class="head"><h1>${s.title}</h1><p class="sub">${s.sub}</p></div>
<div class="phone"><img src="${raw(s.raw)}"></div>
${s.extra()}
</body></html>`;
  const htmlPath = path.join(TMP, `${s.file}.html`);
  fs.writeFileSync(htmlPath, html);
  chrome(htmlPath, path.join(OUT, s.file + '.png'));
  console.log('✓', s.file);
}
if (!process.env.KEEP_HTML) fs.rmSync(TMP, { recursive: true, force: true });
