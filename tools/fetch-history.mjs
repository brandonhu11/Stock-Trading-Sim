// Downloads daily prices for every investment in tools/tickers.mjs and saves
// them in the data folder, which the game reads. Run it once, from the
// project folder, with your Twelve Data key:
//
//   TWELVE_DATA_KEY=your_key_here node tools/fetch-history.mjs
//
// It takes a little over an hour for the whole S&P 500, because the free plan
// allows 8 lookups a minute. You can stop it (Ctrl + C) and run it again later:
// it remembers what it already downloaded and only fetches what is missing.
// The key is read from the command and is never saved to a file.
//
// What it writes:
//   data/index.json            the list of investments and of trading days
//   data/prices/AAPL.json      one small file of prices per investment
// The game loads the index once, then only the price files it needs.

import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { TICKERS } from "./tickers.mjs";

const KEY = process.env.TWELVE_DATA_KEY;
const API = process.env.TWELVE_DATA_URL || "https://api.twelvedata.com";      // changed only by tests
const YEARS = Number(process.env.YEARS || 10);                                // how far back to go
const PAUSE = Number(process.env.PAUSE_SECONDS || 8);                         // gap between lookups
const DATA = new URL("../data/", import.meta.url);
const CACHE = new URL("./.cache/", import.meta.url);                          // downloads in progress

if (!KEY) {
  console.error("Missing key. Run it like this:\n\n  TWELVE_DATA_KEY=your_key_here node tools/fetch-history.mjs\n");
  process.exit(1);
}
if (typeof fetch !== "function") {
  console.error("This needs Node 18 or newer. Check yours with: node --version");
  process.exit(1);
}

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const today = new Date();
const startDate = new Date(Date.UTC(today.getUTCFullYear() - YEARS, today.getUTCMonth(), today.getUTCDate())).toISOString().slice(0, 10);

// Asks for one investment's daily closing prices, oldest first.
// "adjust=splits" rewrites old prices so a stock split doesn't look like a crash.
async function askFor(symbol) {
  const url = `${API}/time_series?symbol=${encodeURIComponent(symbol)}&interval=1day&start_date=${startDate}` +
    `&outputsize=5000&order=ASC&adjust=splits&apikey=${encodeURIComponent(KEY)}`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(url);
    const data = await response.json().catch(() => ({}));
    if (response.status === 429 || data.code === 429) {
      if (/day/i.test(data.message || "") && !/minute/i.test(data.message || "")) {
        throw new Error("Out of lookups for today. Run this again tomorrow to finish.");
      }
      console.log(`    hit the per-minute limit, waiting a minute (try ${attempt} of 4)`);
      await wait(Number(process.env.RETRY_SECONDS || 61));
      continue;
    }
    if (data.status === "error" || !Array.isArray(data.values)) {
      throw new Error(data.message || `unexpected answer (HTTP ${response.status})`);
    }
    return data.values
      .map((row) => [String(row.datetime).slice(0, 10), Math.round(Number(row.close) * 100) / 100])
      .filter(([day, price]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && price > 0);
  }
  throw new Error("still rate-limited after 4 tries");
}

// A few tickers have a dot in them (BRK.B). Data services disagree on how to
// write those, so if the dotted form isn't found, try it with a slash.
async function fetchSeries(ticker) {
  try {
    return await askFor(ticker);
  } catch (error) {
    if (!ticker.includes(".") || !/not found|invalid/i.test(error.message)) { throw error; }
    await wait(PAUSE);
    return askFor(ticker.replace(".", "/"));
  }
}

// A one-day fall of more than 45% is almost always a stock split that
// wasn't adjusted for, so warn about it.
function suspiciousDrops(rows) {
  const found = [];
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][1] < rows[i - 1][1] * 0.55) { found.push(`${rows[i][0]} (${rows[i - 1][1]} to ${rows[i][1]})`); }
  }
  return found;
}

// ---- 1. Download, saving each investment as soon as it arrives -------
await mkdir(CACHE, { recursive: true });
const done = new Set((await readdir(CACHE)).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)));
const wanted = TICKERS.filter(([ticker]) => !done.has(ticker));
if (done.size) { console.log(`Already downloaded ${done.size}. Fetching only what is missing.`); }
console.log(`Fetching ${wanted.length} of ${TICKERS.length} investments, daily prices since ${startDate}.` +
  (wanted.length ? ` About ${Math.ceil(wanted.length * PAUSE / 60)} minutes.\n` : "\n"));

const failed = [];
const warnings = [];
let stoppedEarly = "";
for (const [index, [ticker]] of wanted.entries()) {
  const label = `  ${String(index + 1).padStart(3)}/${wanted.length}  ${ticker.padEnd(6)}`;
  try {
    const rows = await fetchSeries(ticker);
    if (rows.length < 30) { throw new Error(`only ${rows.length} days came back`); }
    await writeFile(new URL(`${ticker}.json`, CACHE), JSON.stringify(rows));
    const drops = suspiciousDrops(rows);
    if (drops.length) { warnings.push(`${ticker}: ${drops.join(", ")}`); }
    console.log(`${label} ${rows.length} days, ${rows[0][0]} to ${rows.at(-1)[0]}` + (drops.length ? "   WARNING: possible unadjusted split" : ""));
  } catch (error) {
    failed.push(`${ticker}: ${error.message}`);
    console.log(`${label} FAILED: ${error.message}`);
    if (/tomorrow/.test(error.message)) { stoppedEarly = error.message; break; }
  }
  if (index < wanted.length - 1) { await wait(PAUSE); }
}

// ---- 2. Build the game's files from everything downloaded so far -----
const series = new Map();   // ticker -> [[day, price], ...]
for (const [ticker] of TICKERS) {
  try { series.set(ticker, JSON.parse(await readFile(new URL(`${ticker}.json`, CACHE), "utf8"))); } catch { /* not downloaded yet */ }
}
if (series.size === 0) {
  console.error("\nNothing has been downloaded yet, so no game files were written.");
  process.exit(1);
}

// One shared list of trading days. Each investment's prices line up against it,
// starting from its own first day ("first"). A day with no price is null.
const days = [...new Set([...series.values()].flatMap((rows) => rows.map(([day]) => day)))].sort();
const position = new Map(days.map((day, i) => [day, i]));

await rm(new URL("prices/", DATA), { recursive: true, force: true });
await mkdir(new URL("prices/", DATA), { recursive: true });
const list = [];
let bytes = 0;
for (const [ticker, name, sector] of TICKERS) {         // keeps the order from tickers.mjs
  const rows = series.get(ticker);
  if (!rows) { continue; }
  const first = position.get(rows[0][0]);
  const prices = new Array(position.get(rows.at(-1)[0]) - first + 1).fill(null);
  for (const [day, price] of rows) { prices[position.get(day) - first] = price; }
  const text = JSON.stringify({ ticker, first, prices });
  bytes += text.length;
  await writeFile(new URL(`prices/${ticker}.json`, DATA), text);
  list.push({ ticker, name, sector, first });
}
const index = JSON.stringify({
  source: "Twelve Data, daily closing prices adjusted for splits",
  updated: today.toISOString().slice(0, 10),
  days,
  tickers: list
});
await writeFile(new URL("index.json", DATA), index);

console.log(`\nSaved ${list.length} of ${TICKERS.length} investments to the data folder: ${days.length} trading days ` +
  `(${days[0]} to ${days.at(-1)}), ${((bytes + index.length) / 1024 / 1024).toFixed(1)} MB in total.`);
if (warnings.length) { console.log(`\nPossible unadjusted splits (prices fell over 45% in a day):\n  ` + warnings.join("\n  ")); }
if (failed.length) { console.log(`\nNot downloaded (run the command again to retry):\n  ` + failed.join("\n  ")); }
if (stoppedEarly) { console.log("\n" + stoppedEarly); }
if (list.length === TICKERS.length) { console.log("\nEverything is downloaded."); }
