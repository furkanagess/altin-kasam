#!/usr/bin/env node
/**
 * Reels özet dosyasını Firebase'e yüklemeden önce denetler. Uygulama hatalı kaydı sessizce atlar
 * (`RemoteReelSummaryDatasource`); burada aynı kurallar hatayla bildirilir.
 *
 * Kullanım: npm run reels:check [-- dosya.json]
 *
 * Yeni reels için listenin BAŞINA ekle:
 * {
 *   "id": "2026-11-27-gram-altin",
 *   "title": "Gram altında haftanın kritik seviyeleri",
 *   "points": ["Birinci madde", "İkinci madde", "Üçüncü madde"],
 *   "publishedAt": "2026-11-27T18:00:00.000Z",
 *   "reelUrl": "https://www.instagram.com/reel/XXXXXXXX/",
 *   "cover": "reels/2026-11-27-gram-altin.jpg"
 * }
 * Video alanları (category, takeaway, chapters, durationSec, sources, discussion) elle yazılmaz:
 * `npm run reels:sync` altinkasam-videos klasöründen doldurur.
 * Kapak: 9:16 görseli 360 px genişliğe küçültüp firebase/public/reels/ altına koy, ör.
 *   sips -s format jpeg -s formatOptions 72 --resampleWidth 360 kapak.png --out firebase/public/reels/<id>.jpg
 */
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2] ?? 'firebase/public/reels.json';
const REQUIRED = ['id', 'title', 'publishedAt'];
const MAX_POINTS = 4;

const errors = [];
const warnings = [];
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

let data;
try {
  data = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`✗ ${file} okunamadı ya da geçerli JSON değil:\n  ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(data)) {
  console.error('✗ Dosya bir liste olmalı: [ { ...reels... }, { ... } ]');
  process.exit(1);
}

const ids = new Set();
data.forEach((r, i) => {
  const where = `${i + 1}. kayıt${r && isText(r.id) ? ` (${r.id})` : ''}`;
  if (!r || typeof r !== 'object') return errors.push(`${where}: nesne değil`);
  for (const key of REQUIRED) if (!isText(r[key])) errors.push(`${where}: "${key}" boş ya da eksik`);
  if (isText(r.publishedAt) && Number.isNaN(Date.parse(r.publishedAt))) {
    errors.push(`${where}: "publishedAt" tarih değil (ör. 2026-11-27T18:00:00.000Z)`);
  }
  if (isText(r.id)) {
    if (ids.has(r.id)) errors.push(`${where}: "id" başka bir kayıtta da var`);
    ids.add(r.id);
  }
  const points = Array.isArray(r.points) ? r.points.filter(isText) : [];
  if (!points.length) errors.push(`${where}: "points" en az bir madde içermeli`);
  if (points.length > MAX_POINTS) warnings.push(`${where}: ${points.length} madde var; kartta ilk ${MAX_POINTS} görünür`);
  if (r.reelUrl !== undefined && !/^https:\/\/(www\.)?instagram\.com\//.test(r.reelUrl ?? '')) {
    errors.push(`${where}: "reelUrl" https://www.instagram.com/... ile başlamalı`);
  }
  if (r.cover !== undefined) {
    if (!isText(r.cover) || r.cover.includes('..') || r.cover.startsWith('/')) {
      errors.push(`${where}: "cover" reels/<dosya>.jpg biçiminde olmalı`);
    } else if (!/^https:\/\//.test(r.cover) && !fs.existsSync(path.join(path.dirname(file), r.cover))) {
      errors.push(`${where}: kapak dosyası yok: ${path.join(path.dirname(file), r.cover)}`);
    }
  } else warnings.push(`${where}: "cover" yok; şeritte başlıklı yer tutucu görünür`);
  if (r.reelUrl === undefined) warnings.push(`${where}: "reelUrl" yok; kart profile götürür`);
  // Video alanları (npm run reels:sync); bozuksa uygulama yalnızca o alanı gizler.
  for (const key of ['category', 'takeaway', 'sources', 'discussion']) {
    if (r[key] !== undefined && !isText(r[key])) errors.push(`${where}: "${key}" boş olmamalı`);
  }
  if (r.chapters !== undefined && (!Array.isArray(r.chapters) || r.chapters.some((c) => !c || !isText(c.text)))) {
    errors.push(`${where}: "chapters" [{ "at": 4.6, "text": "..." }] biçiminde olmalı`);
  }
  if (r.durationSec !== undefined && !(typeof r.durationSec === 'number' && r.durationSec > 0 && r.durationSec <= 180)) {
    errors.push(`${where}: "durationSec" 1-180 arası saniye olmalı`);
  }
  if (r.takeaway === undefined) warnings.push(`${where}: "takeaway" yok; "Kısaca" kartı çıkmaz (npm run reels:sync)`);
});

for (const w of warnings) console.warn(`! ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`);
  console.error(`\n${errors.length} hata. Düzeltmeden yüklersen bu kayıtlar uygulamada görünmez.`);
  process.exit(1);
}
const latest = [...data].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))[0];
console.log(`✓ ${data.length} reels özeti geçerli${latest ? `; en güncel: ${latest.title}` : ''}`);
