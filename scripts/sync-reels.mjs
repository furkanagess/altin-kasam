#!/usr/bin/env node
/**
 * Reels özetlerini altinkasam-videos klasöründeki video kaynaklarıyla zenginleştirir.
 *
 * Her yayınlanan video `paylasilanlar/<tarih>_<KOD>_<ad>/` klasöründe; buradan okunanlar:
 *   kaynak/kapak.json   → kategori ("Neden oynadı?"); kapaktaki soru yalnızca taslak başlıkta
 *   kaynak/senaryo.json → "Kısaca" cümlesi (ozet) ve videonun adım adım anlatımı
 *   kaynak/timeline.json→ her adımın videodaki saniyesi
 *   *_reels(_hq).mp4    → süre (ffprobe)
 *   aciklama.txt        → kaynak satırı (📌) ve "Sence…?" tartışma sorusu
 *
 * Elle yazılan alanlara (title, points, publishedAt, reelUrl, cover) dokunulmaz; yalnızca video
 * alanları yenilenir. Klasörü olmayan kayıt aynen kalır. reels.json'da olmayan videolar eklenmez
 * (planlanmış ama yayınlanmamış olabilir); listelenir ve `--ekle KOD` ile taslak kayıt açılır.
 *
 * Kullanım:
 *   npm run reels:sync                 # zenginleştir ve yaz
 *   npm run reels:sync -- --kontrol    # yalnızca ne değişeceğini göster
 *   npm run reels:sync -- --ekle TR-14 # yeni videoyu taslak olarak listenin başına ekle
 * Klasör: ALTINKASAM_VIDEOS ortam değişkeni, yoksa ~/Desktop/generated-videos/altinkasam-videos
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.env.ALTINKASAM_VIDEOS || path.join(os.homedir(), 'Desktop/generated-videos/altinkasam-videos');
const SHARED = path.join(ROOT, 'paylasilanlar');
const REELS_FILE = 'firebase/public/reels.json';
const COVER_DIR = 'firebase/public/reels';

const args = process.argv.slice(2);
const dryRun = args.includes('--kontrol');
const addCodes = args.flatMap((a, i) => (a === '--ekle' && args[i + 1] ? [args[i + 1].toLowerCase()] : []));

/** Anlatımda yer almayan bölümler: soru başlıkta, kapanış çağrıları uygulamada anlamsız. */
const SKIP_SEGMENTS = new Set(['kopru', 'sence', 'ozet', 'cta', 'app', 'son']);
/** Anlatımdaki sosyal medya çağrıları ve köprü cümleleri ("Kaydet, ...", "Gelin birlikte inceleyelim") çıkarılır. */
const FILLER_SENTENCE = /^(kaydet|beğen|takip et|arkadaşına gönder|gelin\b|haydi\b|hadi\b)|\byorumlara\b/i;
/** "Kısaca" cümlesinin sonundaki kapanış ekleri ("Ve unutma: ...", "Karar senin; ...") çıkarılır. */
const TAKEAWAY_TAIL = /^(ve unutma|karar senin)\b|^[^a-zçğıöşü]*$/i;

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const readText = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};

// --- Seslendirme metnindeki yazıyla sayıları rakama çevirme ("yirmi üç" → 23, "yüzde on bir buçuk" → %11,5) ---
// Yanlış çeviri ("altın" → "6'n") yazıyla bırakmaktan kötüdür; kurallar bilerek dar tutulur.

const NUMBER_WORDS = {
  bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9,
  on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90,
  yüz: 100, bin: 1000, milyon: 1_000_000,
};
/** Tek başına sayı olmayabilecek sözcükler ("bir gün", "yüz yüze", "bin lira"); dizide ya da "yüzde"den sonra çevrilir. */
const AMBIGUOUS_ALONE = new Set(['bir', 'yüz', 'bin', 'on', 'milyon']);
/** Sayıdan sonra kesme işaretiyle yazılan ekler ("2008'de", "9'unda", "27'si", "4'te"). */
const SUFFIXES = new Set([
  'de', 'da', 'te', 'ta', 'nde', 'nda', 'ında', 'inde', 'unda', 'ünde',
  'ı', 'i', 'u', 'ü', 'sı', 'si', 'su', 'sü', 'ın', 'in', 'un', 'ün', 'nın', 'nin', 'nun', 'nün',
  'sında', 'sinde', 'sunda', 'sünde', 'ına', 'ine', 'una', 'üne',
  'den', 'dan', 'ten', 'tan', 'e', 'a', 'ye', 'ya', 'lık', 'lik', 'luk', 'lük',
]);
const ROOTS = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length);
const WORD = /^([^\s.,;:!?…"'“”]+)([.,;:!?…"'“”]*)$/;

/**
 * "dokuzunda" → { root: "dokuz", suffix: "unda" }. Ekli belirsiz kökler ("ona", "birde") yalnızca
 * dizinin içindeyse sayıdır ("iki bin yirmi birde" → 2021'de, ama "ona" → ona).
 */
function splitNumberWord(word, inSequence) {
  const lower = word.toLocaleLowerCase('tr-TR');
  if (lower in NUMBER_WORDS) return { root: lower, suffix: '' };
  for (const root of ROOTS) {
    if (!lower.startsWith(root)) continue;
    const suffix = lower.slice(root.length);
    if (!SUFFIXES.has(suffix) || (AMBIGUOUS_ALONE.has(root) && !inSequence)) return null;
    // "altın", "altına", "altında": kök altı + n… her zaman sözcüktür.
    if (root === 'altı' && /^n/.test(suffix)) return null;
    return { root, suffix };
  }
  return null;
}

function valueOf(roots) {
  let total = 0;
  let group = 0;
  for (const r of roots) {
    const v = NUMBER_WORDS[r];
    if (v === 100) group = (group || 1) * 100;
    else if (v >= 1000) {
      total += (group || 1) * v;
      group = 0;
    } else group += v;
  }
  return total + group;
}

/**
 * `tokens[i]`den başlayan sayı dizisi; yalnızca son sözcük ek ya da noktalama alabilir.
 * `{ value, roots, next, suffix, trail }` ya da null.
 */
function readSequence(tokens, i, allowAmbiguous) {
  const roots = [];
  let j = i;
  let suffix = '';
  let trail = '';
  while (j < tokens.length) {
    const m = WORD.exec(tokens[j]);
    const part = m && splitNumberWord(m[1], roots.length > 0);
    if (!part) break;
    roots.push(part.root);
    suffix = part.suffix;
    trail = m[2];
    j += 2;
    if (suffix || trail) break;
  }
  if (!roots.length) return null;
  if (roots.length === 1 && AMBIGUOUS_ALONE.has(roots[0]) && !allowAmbiguous) return null;
  return { value: valueOf(roots), next: j, suffix, trail };
}

/** Yıl gibi duran sayı ("2008'de", "2021 yılında") ayraçsız; tutar ("2.000 lira") ayraçlı yazılır. */
const formatInt = (n, yearLike) => (yearLike && n >= 1900 && n <= 2099 ? String(n) : n.toLocaleString('tr-TR'));

function numbersToDigits(text) {
  const tokens = text.split(/(\s+)/);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    const percent = /^yüzde$/i.test(tok);
    const seq = readSequence(tokens, percent ? i + 2 : i, percent);
    if (!seq) {
      out.push(tok);
      i += 1;
      continue;
    }
    let { next, suffix, trail } = seq;
    let digits = formatInt(seq.value, !percent && (!!suffix || /^yıl/i.test(tokens[next] ?? '')));
    if (!suffix && !trail) {
      const after = WORD.exec(tokens[next] ?? '');
      if (after && /^buçuk$/i.test(after[1])) {
        digits += ',5';
        trail = after[2];
        next += 2;
      } else if (after && /^virgül$/i.test(after[1]) && !after[2]) {
        const decimal = readSequence(tokens, next + 2, true);
        if (decimal) {
          digits += ',' + String(decimal.value);
          ({ suffix, trail } = decimal);
          next = decimal.next;
        }
      }
    }
    out.push((percent ? '%' : '') + digits + (suffix ? `'${suffix}` : '') + trail);
    // `next` bir sonraki sözcük; aradaki boşluk (next - 1) olduğu gibi yazılır.
    i = next - 1;
  }
  return out.join('');
}

// --- Video klasöründen özet alanları ---

const stripMarkdown = (s) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const capitalize = (s) => (s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s);
const dropSentences = (s, pattern) =>
  s
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !pattern.test(sentence))
    .join(' ')
    .trim();

function readDuration(dir) {
  const files = fs.readdirSync(dir);
  const video = files.find((f) => f.endsWith('_reels_hq.mp4')) ?? files.find((f) => f.endsWith('_reels.mp4'));
  if (!video) return undefined;
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(dir, video)],
      { encoding: 'utf8' },
    );
    const sec = Math.round(Number(out.trim()));
    return Number.isFinite(sec) && sec > 0 ? sec : undefined;
  } catch {
    return undefined;
  }
}

function readVideo(dir) {
  const cover = readJson(path.join(dir, 'kaynak/kapak.json')) ?? {};
  const script = readJson(path.join(dir, 'kaynak/senaryo.json'));
  const timeline = readJson(path.join(dir, 'kaynak/timeline.json'));
  const caption = readText(path.join(dir, 'aciklama.txt'));
  const starts = new Map((timeline?.segments ?? []).map((s) => [s.id, s.start]));
  const segments = script?.segments ?? [];
  const textOf = (s) => numbersToDigits(stripMarkdown(s.show ?? s.say ?? ''));

  const summary = segments.find((s) => s.id === 'ozet');
  const takeaway = summary
    ? capitalize(dropSentences(textOf(summary).replace(/^(yani\s+)?kısacası\s*[:,]\s*/i, ''), TAKEAWAY_TAIL))
    : undefined;

  const chapters = segments
    .filter((s) => !SKIP_SEGMENTS.has(s.id))
    .map((s) => {
      const text = dropSentences(textOf(s), FILLER_SENTENCE);
      const at = starts.get(s.id);
      return text ? { ...(typeof at === 'number' ? { at: Math.round(at * 10) / 10 } : {}), text } : null;
    })
    .filter(Boolean);

  const sourceLine = caption.match(/📌\s*Kaynak:\s*(.+)/)?.[1]?.trim().replace(/\.$/, '');
  // Instagram sabit yorumundaki "Sence …?" sorusu; yoksa açıklamanın herhangi bir yerindeki.
  const igPinned = caption.split('=== INSTAGRAM (sabit yorum) ===')[1]?.split('===')[0] ?? '';
  const discussion = (igPinned.match(/\bSence\b[^?\n]*\?/) ?? caption.match(/\bSence\b[^?\n]*\?/))?.[0].trim();

  const igTitle = caption
    .split('=== INSTAGRAM (açıklama) ===')[1]
    ?.split('\n')
    .map((l) => l.trim())
    .find(Boolean)
    ?.replace(/[\p{Extended_Pictographic}️]/gu, '')
    .trim();

  return {
    fields: {
      category: isText(cover.etiket) ? cover.etiket.trim() : undefined,
      takeaway: isText(takeaway) ? takeaway : undefined,
      chapters: chapters.length ? chapters : undefined,
      durationSec: readDuration(dir),
      sources: isText(sourceLine) ? sourceLine : undefined,
      discussion: isText(discussion) ? discussion : undefined,
    },
    igTitle,
    question: isText(cover.soru) ? stripMarkdown(cover.soru) : undefined,
  };
}

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const VIDEO_FIELDS = ['category', 'takeaway', 'chapters', 'durationSec', 'sources', 'discussion'];

// --- Çalıştırma ---

if (!fs.existsSync(SHARED)) {
  console.error(`✗ Video klasörü bulunamadı: ${SHARED}\n  ALTINKASAM_VIDEOS ile yolu ver.`);
  process.exit(1);
}

const reels = readJson(REELS_FILE);
if (!Array.isArray(reels)) {
  console.error(`✗ ${REELS_FILE} okunamadı.`);
  process.exit(1);
}

/** Klasör adı "2026-11-26_TR-13_tcmb-yerli-altin-alimi" → "tr-13". */
const folders = new Map(
  fs
    .readdirSync(SHARED, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}_[A-Z]+-\d+/.test(d.name))
    .map((d) => [d.name.split('_')[1].toLowerCase(), path.join(SHARED, d.name)]),
);

const changes = [];
for (const code of addCodes) {
  if (reels.some((r) => r.id === code)) {
    console.log(`• ${code} zaten listede; yalnızca zenginleştirilecek.`);
    continue;
  }
  const dir = folders.get(code);
  if (!dir) {
    console.error(`✗ ${code} için video klasörü yok.`);
    process.exit(1);
  }
  const { fields, igTitle, question } = readVideo(dir);
  const coverPng = fs.readdirSync(dir).find((f) => f.endsWith('_kapak.png'));
  const coverRel = `reels/${code}.jpg`;
  if (coverPng && !dryRun) {
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '--resampleWidth', '360', path.join(dir, coverPng), '--out', path.join(COVER_DIR, `${code}.jpg`)], { stdio: 'ignore' });
  }
  // Öne çıkanlar elle yazılmalı; taslakta anlatımın ilk adımları yer tutar.
  const draftPoints = (fields.chapters ?? []).slice(1, 5).map((c) => c.text);
  reels.unshift({
    id: code,
    title: igTitle || question || code,
    points: draftPoints.length ? draftPoints : [fields.takeaway ?? 'Özet maddesi yazılacak'],
    publishedAt: new Date().toISOString(),
    ...(coverPng ? { cover: coverRel } : {}),
  });
  changes.push(`+ ${code}: taslak eklendi — başlığı, maddeleri, publishedAt ve reelUrl'yi gözden geçir`);
}

for (const reel of reels) {
  const dir = folders.get(reel.id);
  if (!dir) continue;
  const { fields } = readVideo(dir);
  const before = JSON.stringify(VIDEO_FIELDS.map((k) => reel[k]));
  for (const key of VIDEO_FIELDS) {
    if (fields[key] === undefined) delete reel[key];
    else reel[key] = fields[key];
  }
  if (JSON.stringify(VIDEO_FIELDS.map((k) => reel[k])) !== before) {
    changes.push(
      `~ ${reel.id}: ${fields.category ?? '—'} · ${fields.durationSec ?? '?'} sn · ${fields.chapters?.length ?? 0} adım${fields.takeaway ? '' : ' · kısaca yok'}`,
    );
  }
}

const listed = new Set(reels.map((r) => r.id));
const unlisted = [...folders.keys()].filter((code) => !listed.has(code));
const missing = reels.filter((r) => !folders.has(r.id)).map((r) => r.id);

console.log(changes.length ? changes.join('\n') : 'Değişiklik yok.');
if (unlisted.length) console.log(`\nListede olmayan videolar (yayınlandıysa --ekle KOD): ${unlisted.join(', ')}`);
if (missing.length) console.log(`Video klasörü bulunamayan kayıtlar (aynen kalır): ${missing.join(', ')}`);

if (dryRun) {
  console.log('\n--kontrol: dosya yazılmadı.');
} else if (changes.length) {
  fs.writeFileSync(REELS_FILE, JSON.stringify(reels, null, 2) + '\n');
  console.log(`\n✓ ${REELS_FILE} güncellendi. Yayınlamak için: npm run reels:deploy`);
}
