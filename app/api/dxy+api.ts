/**
 * Dolar endeksi (DXY) geçmişi. Hasfiyat'ta endeks kalemi olmadığı için Yahoo Finance'in ICE dolar
 * endeksi serisinden (`DX-Y.NYB`) gelir; anahtar gerekmez. Değer birimsiz bir endekstir.
 */

import { YAHOO_TICKERS, yahooChartHandler } from '@/src/server/yahooChart';

export const GET = yahooChartHandler(YAHOO_TICKERS.dxy);
