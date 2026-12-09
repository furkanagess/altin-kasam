/**
 * Sunucu tarafı alarm kontrolü için fiyat ucu (Cloud Functions çağırır). Yalnızca alarm kimlikleri ve
 * sayılar döner; `ALARM_SERVER_SECRET` ile korunur. Hasfiyat önbelleği `/api/prices` ile ortaktır;
 * DXY ve Brent Yahoo'dan eklenir.
 */

import { NO_STORE_HEADERS } from '@/src/core/constants/hasfiyatCache';
import { alarmValuesFromItems } from '@/src/core/constants/hasfiyatPriceMap';
import { MARKET_ALARM_ASSET } from '@/src/core/constants/alarmAssets';
import { loadPrices } from '@/src/server/hasfiyatPrices';
import { YAHOO_TICKERS, yahooLatest } from '@/src/server/yahooChart';

export async function GET(request: Request): Promise<Response> {
  // Değerlerdeki baştaki/sondaki boşluk ve satır sonu (kopyalama artığı) eşleşmeyi bozmasın.
  const secret = process.env.ALARM_SERVER_SECRET?.trim();
  // Anahtar sunucuya hiç ulaşmadıysa 503: yanlış anahtarla (401) karışmasın.
  if (!secret) return Response.json({ error: 'not_configured' }, { status: 503, headers: NO_STORE_HEADERS });
  if (request.headers.get('x-alarm-secret')?.trim() !== secret) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const [result, dxy, brent] = await Promise.all([
    loadPrices(),
    yahooLatest(YAHOO_TICKERS.dxy),
    yahooLatest(YAHOO_TICKERS.brent),
  ]);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers: NO_STORE_HEADERS });
  const values = alarmValuesFromItems(result.body.items);
  // DXY ve Brent Hasfiyat'ta yok; Yahoo'dan (alınamazsa bu turda o alarmlar kontrol edilmez).
  if (dxy) values[MARKET_ALARM_ASSET.dxy] = dxy;
  if (brent) values[MARKET_ALARM_ASSET.brent] = brent;
  return Response.json({ lastUpdate: result.body.lastUpdate, stale: result.body.stale, values }, { headers: NO_STORE_HEADERS });
}
