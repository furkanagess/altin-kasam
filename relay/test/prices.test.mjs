import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PriceBook, normalizeTitle, parseTrNumber } from '../src/prices.mjs';

test('parseTrNumber: Türkçe biçim', () => {
  assert.equal(parseTrNumber('6.253,84'), 6253.84);
  assert.equal(parseTrNumber('10.687'), 10687);
  assert.equal(parseTrNumber('49,851'), 49.851);
  assert.ok(Number.isNaN(parseTrNumber(undefined)));
});

const rest = {
  lastUpdate: '2026-12-07T08:00:00.000Z',
  data: [
    {
      title: 'KÜLÇE ALTIN',
      buy: '6.200,00',
      sell: '6.280,00',
      stats: { open: { buy: 6100 }, high: { buy: 6260 }, low: { buy: 6090 }, previousClose: { buy: 6000 }, changePercent: { buy: 3.33 } },
    },
    { title: 'GRAM ALTIN', buy: '6.190,00', sell: '6.290,00', stats: null },
    { title: 'ONS', buy: '4.200,00', sell: '4.201,00', stats: null },
    { title: 'GÜMÜŞ ONS', buy: '60,00', sell: '60,02', stats: null },
  ],
};

test('REST ilk görüntü: fiyat, gün istatistiği, türetilmiş oran', () => {
  const book = new PriceBook();
  const changed = book.applyRest(rest, { includePrices: true });
  assert.ok(changed.has(normalizeTitle('KÜLÇE ALTIN')));
  const kulce = book.items.get(normalizeTitle('KÜLÇE ALTIN'));
  assert.equal(kulce.bid, 6200);
  assert.equal(kulce.changePercent, 3.33);
  assert.deepEqual(kulce.day, { open: 6100, high: 6260, low: 6090, previousClose: 6000 });
  assert.ok(book.items.has(normalizeTitle('GRAM ALTIN')));
  assert.equal(book.items.get(normalizeTitle('ALTIN/GÜMÜŞ')).bid, 70);
});

test('akış: fiyatı günceller, yüzdeyi önceki kapanıştan hesaplar, REST-only kalemi düşürür', () => {
  const book = new PriceBook();
  book.applyRest(rest, { includePrices: true });
  const changed = book.applyStream([
    { title: 'KÜLÇE ALTIN', buy: '6.300,00', sell: '6.380,00' },
    { title: 'ONS', buy: '4.200,00', sell: '4.201,00' },
    { title: 'GÜMÜŞ ONS', buy: '60,00', sell: '60,02' },
  ]);
  const kulce = book.items.get(normalizeTitle('KÜLÇE ALTIN'));
  assert.equal(kulce.bid, 6300);
  assert.equal(kulce.changePercent, 5);
  assert.deepEqual(kulce.day?.previousClose, 6000);
  assert.ok(!book.items.has(normalizeTitle('GRAM ALTIN')));
  assert.ok(changed.has(normalizeTitle('GRAM ALTIN')));
  assert.ok(!changed.has(normalizeTitle('ONS')), 'değişmeyen kalem yamaya girmez');
});

test('akış canlıyken REST fiyatı ezmez, yalnızca istatistiği günceller', () => {
  const book = new PriceBook();
  book.applyStream([{ title: 'KÜLÇE ALTIN', buy: '6.300,00', sell: '6.380,00' }]);
  book.applyRest(rest, { includePrices: false });
  const kulce = book.items.get(normalizeTitle('KÜLÇE ALTIN'));
  assert.equal(kulce.bid, 6300);
  assert.equal(kulce.changePercent, 5);
  assert.ok(!book.items.has(normalizeTitle('GRAM ALTIN')));
});

test('yama ve görüntü filtreye uyar; yalın yamada gün yok', () => {
  const book = new PriceBook();
  book.applyRest(rest, { includePrices: true });
  const filter = new Set([normalizeTitle('KÜLÇE ALTIN')]);
  assert.equal(book.snapshot({ filter }).items.length, 1);
  const patch = book.patch([normalizeTitle('KÜLÇE ALTIN'), normalizeTitle('ONS')], { filter, withDay: false });
  assert.equal(patch.items.length, 1);
  assert.equal(patch.items[0].day, undefined);
  const removed = new PriceBook().patch(['YOK'], { withDay: false });
  assert.deepEqual(removed.items, [{ title: 'YOK', removed: true }]);
});
