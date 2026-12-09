#!/usr/bin/env node
/**
 * Haftalık analizleri, uygulamanın ayrıştırıcısıyla (src/data/datasources/weeklyAnalysisDatasource.ts)
 * aynı kurallarla denetler. Uygulama bozuk kaydı ve eksik alanlı öğeyi sessizce atladığı için
 * hatalar ancak burada görünür.
 *
 *   node scripts/check-weekly-analyses.mjs            # firebase/public/weekly-analyses.json
 *   node scripts/check-weekly-analyses.mjs dosya.json # tek belge ya da dizi
 */
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? 'firebase/public/weekly-analyses.json';
const raw = JSON.parse(readFileSync(file, 'utf8'));
const items = Array.isArray(raw) ? raw : [raw];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const errors = [];
const warnings = [];
const seen = new Set();

items.forEach((a, i) => {
  const where = `#${i} ${a?.id ?? '(id yok)'}`;
  const err = (m) => errors.push(`${where}: ${m}`);
  const warn = (m) => warnings.push(`${where}: ${m}`);
  if (!a || typeof a !== 'object') return err('kayıt nesne değil');

  // Tek belge (Firestore'a girilecek) kimliği belge adından alır; dizide zorunlu.
  if (Array.isArray(raw) && !isText(a.id)) err('id eksik');
  if (isText(a.id)) {
    if (!/^\d{4}-w\d{2}$/.test(a.id)) warn(`id "${a.id}" yıl-hafta (2026-w50) biçiminde değil`);
    if (seen.has(a.id)) err('id tekrar ediyor');
    seen.add(a.id);
  }
  if (!isText(a.weekStart) || !/^\d{4}-\d{2}-\d{2}$/.test(a.weekStart)) err('weekStart YYYY-MM-DD olmalı');
  else if (new Date(`${a.weekStart}T12:00:00Z`).getUTCDay() !== 1) warn('weekStart pazartesi değil');
  if (!isText(a.summary)) err('summary eksik');
  if (a.publishedAt !== undefined && Number.isNaN(Date.parse(a.publishedAt))) err('publishedAt geçerli ISO tarih değil');

  (Array.isArray(a.outlook) ? a.outlook : []).forEach((o, j) => {
    if (o?.metal !== 'gold' && o?.metal !== 'silver') err(`outlook[${j}].metal gold|silver olmalı`);
    if (!['up', 'down', 'neutral'].includes(o?.direction)) err(`outlook[${j}].direction up|down|neutral olmalı`);
  });
  if (!Array.isArray(a.outlook) || a.outlook.length === 0) warn('outlook boş');

  (Array.isArray(a.levels) ? a.levels : []).forEach((l, j) => {
    if (!isText(l?.label)) err(`levels[${j}].label eksik`);
    if (![l?.support, l?.resistance, l?.value].some(isText)) err(`levels[${j}] support/resistance/value'dan en az biri gerekli`);
  });

  (Array.isArray(a.sections) ? a.sections : []).forEach((s, j) => {
    if (s && ('heading' in s || 'body' in s)) err(`sections[${j}] heading/body değil title/comment kullanmalı`);
    else if (!isText(s?.title) || !isText(s?.comment)) err(`sections[${j}] title ve comment gerekli`);
  });
  if (!Array.isArray(a.sections) || a.sections.length === 0) warn('sections boş');
});

warnings.forEach((w) => console.warn(`uyarı  ${w}`));
errors.forEach((e) => console.error(`HATA   ${e}`));
if (errors.length) process.exit(1);
console.log(`${file}: ${items.length} analiz geçerli.`);
