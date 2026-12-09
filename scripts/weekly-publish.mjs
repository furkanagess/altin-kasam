#!/usr/bin/env node
/**
 * Repodaki haftalık analizi Firestore'a (`weeklyAnalyses/{id}`) yazar; uygulama canlıda buradan okur.
 * Firebase CLI oturumunu kullanır (`npx firebase-tools login`), ayrıca anahtar gerekmez.
 *
 *   npm run weekly:publish                 # weekly-analyses.json'daki ilk (en yeni) kayıt
 *   npm run weekly:publish -- 2026-w50     # belirli hafta
 *   npm run weekly:publish -- 2026-w50 --draft   # published: false (taslak)
 *
 * Belge tamamen değiştirilir (aynı id varsa üzerine yazılır). Önce `weekly:check` ile denetlenir.
 * Yayımlanan yeni analiz `weeklyAnalysisPush` ile 30 dk içinde Pro abonelere bildirilir.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PROJECT = 'altin-kasam-628d2';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/weeklyAnalyses`;
const FILE = 'firebase/public/weekly-analyses.json';

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

/** Firebase CLI'ın erişim jetonu; süresi yakınsa CLI bir komutla yeniletilir (promo-codes.mjs ile aynı). */
function accessToken() {
  const path = join(homedir(), '.config/configstore/firebase-tools.json');
  const read = () => {
    try {
      return JSON.parse(readFileSync(path, 'utf8')).tokens;
    } catch {
      return null;
    }
  };
  let tokens = read();
  if (!tokens?.access_token || (tokens.expires_at ?? 0) - Date.now() < 5 * 60_000) {
    try {
      execFileSync('npx', ['firebase-tools', 'projects:list'], { stdio: 'ignore' });
    } catch {
      fail('Firebase CLI oturumu yenilenemedi. Önce `npx firebase-tools login` çalıştır.');
    }
    tokens = read();
  }
  if (!tokens?.access_token) fail('Firebase CLI oturumu bulunamadı. Önce `npx firebase-tools login` çalıştır.');
  return tokens.access_token;
}

/** JS değeri → Firestore REST değeri. */
function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
}

const args = process.argv.slice(2);
const draft = args.includes('--draft');
const wanted = args.find((a) => !a.startsWith('--'));

execFileSync('node', ['scripts/check-weekly-analyses.mjs', FILE], { stdio: 'inherit' });

const all = JSON.parse(readFileSync(FILE, 'utf8'));
const entry = wanted ? all.find((a) => a.id === wanted) : all[0];
if (!entry) fail(`${wanted} ${FILE} içinde yok`);

const { id, ...data } = entry;
const fields = Object.fromEntries(Object.entries({ ...data, published: !draft }).map(([k, v]) => [k, toValue(v)]));

const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
  method: 'PATCH',
  headers: { Authorization: `Bearer ${accessToken()}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields }),
});
const json = await res.json().catch(() => ({}));
if (!res.ok) fail(`Firestore: ${json.error?.message ?? `HTTP ${res.status}`}`);
console.log(`✔ weeklyAnalyses/${id} yazıldı (${draft ? 'taslak' : 'yayında'}, ${data.sections.length} bölüm).`);
