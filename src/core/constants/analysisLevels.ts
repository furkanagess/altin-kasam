import { OUNCE_ALARM_ASSET, RATIO_ALARM_ID } from '@/src/core/constants/alarmAssets';
import { MetalSymbol } from '@/src/domain/enums';
import type { WeeklyAnalysis } from '@/src/domain/models';

type Level = WeeklyAnalysis['levels'][number];
export type LevelKind = 'support' | 'resistance' | 'value';

/** Seviyede alarm kurulabilen tek bir fiyat. */
export type LevelTarget = { kind: LevelKind; price: number };

export const LEVEL_KIND_LABELS: Record<LevelKind, string> = {
  support: 'Destek',
  resistance: 'Direnç',
  value: 'Seviye',
};

/**
 * Seviye satırının alarm varlığı; satır adından çıkarılır ("Ons altın 1. kademe alım", "Ons gümüş",
 * "Altın/gümüş rasyosu", "Gram altın"). Tanınmayan satırlarda (ör. dolar endeksi) alarm yoktur.
 */
export function levelAssetId(level: Level): string | undefined {
  const label = level.label.toLocaleLowerCase('tr-TR');
  if (label.includes('rasyo')) return RATIO_ALARM_ID;
  const silver = label.includes('gümüş');
  const gold = !silver && label.includes('altın');
  if (!silver && !gold) return undefined;
  if (label.includes('gram')) return silver ? 'gumus-gram' : 'gram-24';
  const values = [level.support, level.resistance, level.value].join(' ');
  if (label.includes('ons') || values.includes('$')) {
    return OUNCE_ALARM_ASSET[silver ? MetalSymbol.XAG : MetalSymbol.XAU];
  }
  return undefined;
}

/** Metindeki ilk sayı, Türkçe biçimde ("3.850–3.900 $" → 3850, "43,50 $" → 43.5). */
export function parseLevelPrice(text: string | undefined): number | undefined {
  const match = text?.match(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/);
  if (!match) return undefined;
  const value = Number(match[0].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Satırdaki alarm kurulabilen fiyatlar. Güncel fiyatın yarısından küçük ya da iki katından büyük
 * değerler yanlış okunmuş sayılır ve atlanır.
 */
export function levelTargets(level: Level, current: number | undefined): LevelTarget[] {
  const raw: [LevelKind, string | undefined][] = [
    ['support', level.support],
    ['resistance', level.resistance],
    ['value', level.value],
  ];
  return raw.flatMap(([kind, text]) => {
    const price = parseLevelPrice(text);
    if (!price) return [];
    if (current && (price < current / 2 || price > current * 2)) return [];
    return [{ kind, price }];
  });
}

/** Güncel fiyatın seviyeye uzaklığı (%); pozitifse seviye yukarıda. */
export function levelDistancePct(price: number, current: number): number {
  return ((price - current) / current) * 100;
}

/** "3.750 $ (zirveden ~%33)" → ana değer "3.750 $" ve not "zirveden ~%33". Sayı yoksa tamamı not sayılır. */
export function splitLevelText(text: string): { main: string; note?: string } {
  const match = text.match(/^\s*~?\d[\d.,]*(?:\s*[–-]\s*\d[\d.,]*)?\s*\$?/);
  if (!match) return { main: text.trim() };
  const main = match[0].trim();
  const note = text
    .slice(match[0].length)
    .trim()
    .replace(/^\((.*)\)$/, '$1')
    .trim();
  return note ? { main, note } : { main };
}

const ASSET_PREFIX = /^(ons|gram)?\s*(altın|gümüş)(\s*\/\s*gümüş)?\s*/iu;

/**
 * Grup başlığında varlık adı yazdığı için satır adından varlık ön eki atılır ("Ons altın alım eşiği"
 * → "Alım eşiği"). Ad yalnızca varlıktan ibaretse ("Ons gümüş", "Altın/gümüş rasyosu") boş döner.
 */
export function shortLevelLabel(label: string, grouped: boolean): string {
  if (!grouped) return label;
  const rest = label
    .replace(ASSET_PREFIX, '')
    .replace(/^rasyosu\b/iu, '')
    .trim();
  if (!rest) return '';
  return rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1);
}
