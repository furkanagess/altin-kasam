/** Ortalama hicri (kamerî) yıl: 354 gün 8 saat 48 dakika. */
export const HIJRI_YEAR_MS = 354.367 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const CALENDAR = 'tr-TR-u-ca-islamic-umalqura';

let textFormatter: Intl.DateTimeFormat | null | undefined;
let partsFormatter: Intl.DateTimeFormat | null | undefined;

/** Ümmü'l-Kurâ takvimiyle biçimlendirici; motor hicri takvimi desteklemiyorsa null. */
function create(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat | null {
  try {
    const f = new Intl.DateTimeFormat(CALENDAR, options);
    return f.resolvedOptions().calendar?.startsWith('islamic') ? f : null;
  } catch {
    return null;
  }
}

function text(): Intl.DateTimeFormat | null {
  if (textFormatter === undefined) textFormatter = create({ day: 'numeric', month: 'long', year: 'numeric' });
  return textFormatter;
}

function parts(): Intl.DateTimeFormat | null {
  if (partsFormatter === undefined) partsFormatter = create({ day: 'numeric', month: 'numeric', year: 'numeric' });
  return partsFormatter;
}

/** "Hicri 25 Rebiülahir 1448" gibi; desteklenmiyorsa null (çağıran yalnızca miladi tarihi gösterir). */
export function formatHijri(date: Date | number): string | null {
  const f = text();
  if (!f) return null;
  try {
    const value = f.format(date).replace(/\s*(AH|BH)$/u, '').trim();
    return /^hicri/iu.test(value) ? value : `Hicri ${value}`;
  } catch {
    return null;
  }
}

/** Hicri gün ve ay; desteklenmiyorsa null. */
function hijriDayMonth(time: number): { day: number; month: number } | null {
  const f = parts();
  if (!f) return null;
  try {
    const p = f.formatToParts(time);
    const day = Number(p.find((x) => x.type === 'day')?.value);
    const month = Number(p.find((x) => x.type === 'month')?.value);
    return Number.isFinite(day) && Number.isFinite(month) ? { day, month } : null;
  } catch {
    return null;
  }
}

/**
 * `since`ten `n` hicri yıl sonrası: ortalama yıl uzunluğundan tahmin edilir, sonra takvimde aynı
 * hicri gün ve aya oturtulur (ay 29 çekiyorsa ya da takvim yoksa tahmin kalır).
 */
export function hijriAnniversary(since: number, n: number): number {
  const approx = since + n * HIJRI_YEAR_MS;
  const target = hijriDayMonth(since);
  if (!target || n === 0) return approx;
  for (const offset of [0, -1, 1, -2, 2]) {
    const t = approx + offset * DAY_MS;
    const dm = hijriDayMonth(t);
    if (dm && dm.day === target.day && dm.month === target.month) return t;
  }
  return approx;
}

/**
 * Zekât yılı: nisaba ulaşılan günden itibaren hicri yıllar. `now` anında içinde bulunulan yılın
 * başlangıcı ve bir sonraki zekât günü.
 */
export function zakatYear(since: number, now = Date.now()): { start: number; next: number; years: number } {
  if (now < since) return { start: since, next: hijriAnniversary(since, 1), years: 0 };
  let years = Math.floor((now - since) / HIJRI_YEAR_MS);
  if (hijriAnniversary(since, years) > now) years -= 1;
  if (hijriAnniversary(since, years + 1) <= now) years += 1;
  years = Math.max(years, 0);
  return { start: hijriAnniversary(since, years), next: hijriAnniversary(since, years + 1), years };
}
