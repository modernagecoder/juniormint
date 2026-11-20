/* Live NSE prices for JuniorMint (free, no API key).
   Fetches all 50 Nifty 50 companies (including the 30 Sensex ones) + the NSE Nifty 50 index from Yahoo Finance's public chart endpoint.
   Vercel's CDN caches the answer (1 min while the market is open, 2 min when closed), so Yahoo is
   asked about once a minute no matter how many students are online. Yahoo's endpoint is unofficial:
   if it fails, the app falls back to its practice prices. Swap the source here for a licensed feed later. */
const SYMBOLS = {
  RELIANCE: "RELIANCE.NS", HDFCBANK: "HDFCBANK.NS", ICICIBANK: "ICICIBANK.NS", INFY: "INFY.NS", TCS: "TCS.NS",
  BHARTIARTL: "BHARTIARTL.NS", ITC: "ITC.NS", LT: "LT.NS", SBIN: "SBIN.NS", TATAMOTORS: "TMPV.NS",
  AXISBANK: "AXISBANK.NS", KOTAKBANK: "KOTAKBANK.NS", HINDUNILVR: "HINDUNILVR.NS", BAJFINANCE: "BAJFINANCE.NS",
  "M&M": "M&M.NS", MARUTI: "MARUTI.NS", SUNPHARMA: "SUNPHARMA.NS", HCLTECH: "HCLTECH.NS", NTPC: "NTPC.NS",
  POWERGRID: "POWERGRID.NS", TITAN: "TITAN.NS", ULTRACEMCO: "ULTRACEMCO.NS", ASIANPAINT: "ASIANPAINT.NS",
  NESTLEIND: "NESTLEIND.NS", TECHM: "TECHM.NS", BAJAJFINSV: "BAJAJFINSV.NS", TATASTEEL: "TATASTEEL.NS",
  ADANIPORTS: "ADANIPORTS.NS", TRENT: "TRENT.NS", ETERNAL: "ETERNAL.NS", NIFTY: "^NSEI",
  // The other 20 Nifty 50 companies
  BEL: "BEL.NS", INDIGO: "INDIGO.NS", SHRIRAMFIN: "SHRIRAMFIN.NS", JSWSTEEL: "JSWSTEEL.NS", HINDALCO: "HINDALCO.NS",
  GRASIM: "GRASIM.NS", EICHERMOT: "EICHERMOT.NS", "BAJAJ-AUTO": "BAJAJ-AUTO.NS", ONGC: "ONGC.NS", JIOFIN: "JIOFIN.NS",
  COALINDIA: "COALINDIA.NS", CIPLA: "CIPLA.NS", SBILIFE: "SBILIFE.NS", HDFCLIFE: "HDFCLIFE.NS", BSE: "BSE.NS",
  TATACONSUM: "TATACONSUM.NS", APOLLOHOSP: "APOLLOHOSP.NS", MAXHEALTH: "MAXHEALTH.NS", DRREDDY: "DRREDDY.NS", ADANIENT: "ADANIENT.NS",
};
const r2 = v => Math.round(v * 100) / 100;

async function quote(y) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(y)}?range=1d&interval=5m`, {
    headers: { "User-Agent": "Mozilla/5.0 (JuniorMint learning app)" },
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const res = (await r.json()).chart.result[0], m = res.meta;
  const closes = ((res.indicators.quote[0] || {}).close || []).filter(v => v != null).map(r2);
  return { p: r2(m.regularMarketPrice), pc: r2(m.chartPreviousClose), t: m.regularMarketTime, s: closes.slice(-80), tp: m.currentTradingPeriod && m.currentTradingPeriod.regular };
}

module.exports = async (req, res) => {
  // Public price data, no cookies: "*" keeps the CDN-cached copy readable from every JuniorMint site.
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.status(204).end();

  const q = {};
  await Promise.all(Object.entries(SYMBOLS).map(async ([k, y]) => { try { q[k] = await quote(y); } catch (e) { console.warn(k, e.message); } }));
  if (Object.keys(q).length < 30) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "Live prices unavailable" });
  }
  const now = Date.now() / 1000, tp = (q.NIFTY && q.NIFTY.tp) || (q.RELIANCE && q.RELIANCE.tp);
  const open = !!(tp && now >= tp.start && now < tp.end);
  Object.values(q).forEach(v => delete v.tp);
  res.setHeader("Cache-Control", open ? "public, s-maxage=60, stale-while-revalidate=120" : "public, s-maxage=120, stale-while-revalidate=600");
  return res.status(200).json({ at: Date.now(), open, source: "Yahoo Finance", q });
};
