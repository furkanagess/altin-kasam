#!/usr/bin/env node
/**
 * Hediye kodlarını Firestore'da (`promoCodes`) yönetir. Firebase CLI oturumunu kullanır
 * (`firebase login` yapılmış olmalı); ayrıca anahtar gerekmez.
 *
 *   npm run promo -- create --months 1 --max 100 --expires 2026-12-31 [--code ALTIN2026] [--days 7] [--note "..."]
 *   npm run promo -- list
 *   npm run promo -- disable --code ALTIN2026
 *   npm run promo -- enable --code ALTIN2026
 *
 * `--code` verilmezse tahmin edilmesi zor rastgele bir kod üretilir (ör. AK-7KQ3-M9XT).
 * `--count 20` ile aynı ayarlarda birden çok kod üretilir (her biri ayrı belge).
 */
import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PROJECT = 'altin-kasam-628d2';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/promoCodes`;
const CODE_RE = /^[A-Z0-9-]{4,32}$/;
// Karışabilecek karakterler (0/O, 1/I/L) yok.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i];
    if (!key.startsWith('--')) fail(`Beklenmeyen argüman: ${key}`);
    const next = rest[i + 1];
    if (next === undefined || next.startsWith('--')) opts[key.slice(2)] = true;
    else {
      opts[key.slice(2)] = next;
      i++;
    }
  }
  return { command, opts };
}

/** Firebase CLI'ın erişim jetonu; süresi yakınsa CLI bir komutla yeniletilir. */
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

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${accessToken()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error?.message ?? `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

function randomCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `AK-${part()}-${part()}`;
}

function positiveInt(value, name) {
  if (value === undefined) return 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) fail(`--${name} pozitif tam sayı olmalı`);
  return n;
}

/** `2026-12-31` → o günün sonu (İstanbul, 23:59:59). Tam ISO tarih de verilebilir. */
function parseExpiry(value) {
  if (value === undefined || value === true) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T23:59:59+03:00` : value;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) fail(`--expires tarihi okunamadı: ${value} (ör. 2026-12-31)`);
  if (ms < Date.now()) fail('--expires geçmiş bir tarih');
  return new Date(ms).toISOString();
}

async function create(opts) {
  const months = positiveInt(opts.months, 'months');
  const days = positiveInt(opts.days, 'days');
  if (!months && !days) fail('--months ya da --days gerekli (ör. --months 1)');
  const maxUses = opts.max === undefined ? null : positiveInt(opts.max, 'max');
  if (maxUses === 0) fail('--max en az 1 olmalı');
  const expiresAt = parseExpiry(opts.expires);
  const count = opts.count === undefined ? 1 : positiveInt(opts.count, 'count');
  if (opts.code && count > 1) fail('--code ile --count birlikte kullanılamaz');

  const fields = {
    months: { integerValue: String(months) },
    days: { integerValue: String(days) },
    usedCount: { integerValue: '0' },
    active: { booleanValue: true },
    createdAt: { timestampValue: new Date().toISOString() },
  };
  if (maxUses !== null) fields.maxUses = { integerValue: String(maxUses) };
  if (expiresAt) fields.expiresAt = { timestampValue: expiresAt };
  if (typeof opts.note === 'string') fields.note = { stringValue: opts.note };

  const created = [];
  for (let i = 0; i < count; i++) {
    const code = opts.code ? String(opts.code).replace(/\s+/g, '').toUpperCase() : randomCode();
    if (!CODE_RE.test(code)) fail(`Geçersiz kod: ${code} (A-Z, 0-9, "-", 4-32 karakter)`);
    try {
      await api('PATCH', `${BASE}/${encodeURIComponent(code)}?currentDocument.exists=false`, { fields });
      created.push(code);
    } catch (e) {
      if (e.status === 400 || e.status === 409) fail(`${code} zaten var`);
      throw e;
    }
  }

  const period = [months && `${months} ay`, days && `${days} gün`].filter(Boolean).join(' ');
  console.log(`✔ ${created.length} kod oluşturuldu · ${period} Pro · ` +
    `${maxUses === null ? 'sınırsız kullanım' : `${maxUses} kullanım`} · ` +
    `${expiresAt ? `son gün ${opts.expires}` : 'süresiz'}`);
  for (const code of created) console.log(`  ${code}`);
}

function value(field) {
  if (!field) return undefined;
  return field.integerValue ?? field.booleanValue ?? field.timestampValue ?? field.stringValue ?? field.doubleValue;
}

async function list() {
  const rows = [];
  let pageToken;
  do {
    const json = await api('GET', `${BASE}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`);
    for (const doc of json.documents ?? []) {
      const f = doc.fields ?? {};
      const expires = value(f.expiresAt);
      const expired = expires && Date.parse(expires) < Date.now();
      const active = value(f.active) !== false;
      const months = Number(value(f.months) ?? 0);
      const days = Number(value(f.days) ?? 0);
      rows.push({
        kod: doc.name.split('/').pop(),
        süre: [months && `${months} ay`, days && `${days} gün`].filter(Boolean).join(' ') || '-',
        kullanım: `${value(f.usedCount) ?? 0}/${value(f.maxUses) ?? '∞'}`,
        'son gün': expires ? new Date(expires).toLocaleDateString('tr-TR') : 'süresiz',
        durum: !active ? 'kapalı' : expired ? 'süresi doldu' : 'açık',
        not: value(f.note) ?? '',
      });
    }
    pageToken = json.nextPageToken;
  } while (pageToken);
  if (!rows.length) console.log('Henüz kod yok.');
  else console.table(rows);
}

async function setActive(opts, active) {
  if (!opts.code) fail('--code gerekli');
  const code = String(opts.code).toUpperCase();
  try {
    await api('PATCH', `${BASE}/${encodeURIComponent(code)}?updateMask.fieldPaths=active&currentDocument.exists=true`, {
      fields: { active: { booleanValue: active } },
    });
  } catch (e) {
    if (e.status === 404 || e.status === 400) fail(`${code} bulunamadı`);
    throw e;
  }
  console.log(`✔ ${code} ${active ? 'açıldı' : 'kapatıldı'}`);
}

const { command, opts } = parseArgs(process.argv.slice(2));
const commands = {
  create: () => create(opts),
  list: () => list(),
  disable: () => setActive(opts, false),
  enable: () => setActive(opts, true),
};
if (!commands[command]) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\*?/, '').replace(/^ \* ?/gm, ''));
  process.exit(command ? 1 : 0);
}
commands[command]().catch((e) => fail(e.message));
