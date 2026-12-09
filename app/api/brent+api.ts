/**
 * Brent petrol (USD/varil) geçmişi. Hasfiyat'ta petrol kalemi olmadığı için Yahoo Finance'in
 * Brent vadeli işlem serisinden (`BZ=F`) gelir; anahtar gerekmez.
 */

import { YAHOO_TICKERS, yahooChartHandler } from '@/src/server/yahooChart';

export const GET = yahooChartHandler(YAHOO_TICKERS.brent);
