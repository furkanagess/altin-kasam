/**
 * App Store 1.2: uygunsuz içerik filtresi. Küfür, nefret söylemi, cinsel ve şiddet içerikli
 * ifadeler içeren haber/gönderiler akışa hiç alınmaz. Yalnızca açık ifadeler; yanlış eşleşmeyi
 * azaltmak için kelime başı sınırı kullanılır.
 */
const OBJECTIONABLE_TERMS = [
  'amk', 'aq', 'orospu', 'piç', 'siktir', 'sikik', 'yarrak', 'göt\\s?veren', 'ibne', 'pezevenk',
  'porno?', 'erotik', 'escort', 'çıplak',
  'terör\\s?örgütüne\\s?katıl', 'ırkçı\\s?slogan', 'intihara\\s?teşvik',
  'fuck', 'shit', 'bitch', 'nigger', 'porn',
];

const OBJECTIONABLE_RE = new RegExp(`(^|[^\\p{L}])(${OBJECTIONABLE_TERMS.join('|')})`, 'iu');

export function isObjectionable(text: string): boolean {
  return OBJECTIONABLE_RE.test(text.toLocaleLowerCase('tr'));
}

/** Bildir diyaloğundaki nedenler (Android'de bir diyalog en çok 3 düğme gösterir). */
export const REPORT_REASONS = ['Uygunsuz / saldırgan içerik', 'Yanıltıcı / dolandırıcılık'] as const;
