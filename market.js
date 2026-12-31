// The market: which investments exist, what they cost, and how to search them.
// Used by dashboard.html. Needs config.js loaded first (for FINNHUB_KEY).

var STARTING_CASH = 10000;

// Shown before you search. "fallback" is a placeholder price, used only when
// there is no Finnhub key yet. It is not a real quote.
var STARTERS = [
  { ticker: "SPY",  name: "SPDR S&P 500 ETF",                fallback: 500 },
  { ticker: "QQQ",  name: "Invesco QQQ (Nasdaq-100) ETF",    fallback: 450 },
  { ticker: "BND",  name: "Vanguard Total Bond Market ETF",  fallback: 75 },
  { ticker: "AAPL", name: "Apple",                           fallback: 200 },
  { ticker: "MSFT", name: "Microsoft",                       fallback: 400 },
  { ticker: "NVDA", name: "NVIDIA",                          fallback: 150 },
  { ticker: "AMZN", name: "Amazon",                          fallback: 220 },
  { ticker: "TSLA", name: "Tesla",                           fallback: 300 }
];

// True once a real key has been pasted into config.js.
var hasLiveData = typeof FINNHUB_KEY === "string" && FINNHUB_KEY.length > 0 && FINNHUB_KEY.indexOf("PASTE_") !== 0;
var FINNHUB_URL = "https://finnhub.io/api/v1";

// Turns 1234.5 into "$1,234.50".
function money(amount) {
  return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// A steady colour for each ticker's circle.
function tickerColor(ticker) {
  var total = 0;
  for (var i = 0; i < ticker.length; i++) { total = (total * 31 + ticker.charCodeAt(i)) % 360; }
  return "hsl(" + total + ", 65%, 74%)";
}

// ---- Prices ---------------------------------------------------------
// Prices are remembered for a few minutes so the same stock isn't looked up over and over.
var PRICE_LIFE = 5 * 60 * 1000;
var PRICE_KEY = "tradingSim.prices";
var priceCache = {};   // ticker -> { price, at }
var priceWaiting = {}; // ticker -> lookup already in progress
try { priceCache = JSON.parse(sessionStorage.getItem(PRICE_KEY)) || {}; } catch (error) { priceCache = {}; }

function fallbackPrice(ticker) {
  var starter = STARTERS.find(function (item) { return item.ticker === ticker; });
  return starter ? starter.fallback : null;
}

// The newest price we already have, without asking the internet. May be null.
function knownPrice(ticker, game) {
  if (!hasLiveData) { return fallbackPrice(ticker); }
  if (priceCache[ticker]) { return priceCache[ticker].price; }
  if (game && game.holdings[ticker] && game.holdings[ticker].lastPrice) { return game.holdings[ticker].lastPrice; }
  return null;
}

async function askFinnhub(path) {
  var response = await fetch(FINNHUB_URL + path + "&token=" + encodeURIComponent(FINNHUB_KEY));
  if (response.status === 429) { throw new Error("Too many lookups at once. Wait a minute and try again."); }
  if (response.status === 401 || response.status === 403) { throw new Error("Finnhub did not accept the key in config.js."); }
  if (!response.ok) { throw new Error("The price service answered with error " + response.status + "."); }
  return response.json();
}

// Looks up the current price. Answers null when the stock has no price.
function getPrice(ticker) {
  if (!hasLiveData) { return Promise.resolve(fallbackPrice(ticker)); }
  var cached = priceCache[ticker];
  if (cached && Date.now() - cached.at < PRICE_LIFE) { return Promise.resolve(cached.price); }
  if (!priceWaiting[ticker]) {
    priceWaiting[ticker] = askFinnhub("/quote?symbol=" + encodeURIComponent(ticker))
      .then(function (quote) {
        if (!quote || !(quote.c > 0)) { return null; }   // "c" is the current price
        priceCache[ticker] = { price: quote.c, at: Date.now() };
        try { sessionStorage.setItem(PRICE_KEY, JSON.stringify(priceCache)); } catch (error) { /* not remembered */ }
        return quote.c;
      })
      .finally(function () { delete priceWaiting[ticker]; });
  }
  return priceWaiting[ticker];
}

// ---- Search ---------------------------------------------------------
// Answers up to 8 matches as [{ ticker, name }].
async function searchMarket(words) {
  var query = words.trim();
  if (!query) { return []; }
  if (!hasLiveData) {
    var lower = query.toLowerCase();
    return STARTERS.filter(function (item) {
      return item.ticker.toLowerCase().indexOf(lower) !== -1 || item.name.toLowerCase().indexOf(lower) !== -1;
    });
  }
  var data = await askFinnhub("/search?q=" + encodeURIComponent(query) + "&exchange=US");
  var seen = {};
  return (data.result || [])
    .filter(function (item) {
      // Keep plain US tickers; drop foreign listings such as "AAPL.MX".
      if (!item.symbol || item.symbol.indexOf(".") !== -1 || seen[item.symbol]) { return false; }
      seen[item.symbol] = true;
      return true;
    })
    .slice(0, 8)
    .map(function (item) { return { ticker: item.symbol, name: item.description || item.symbol }; });
}

// ---- The player's game ----------------------------------------------
// A "game" is { cash, holdings }, where holdings is
// { TICKER: { shares, name, lastPrice } } for everything the player owns.

// Older saves stored just a number of shares per ticker. This upgrades them.
function tidyHoldings(holdings) {
  var tidy = {};
  Object.keys(holdings || {}).forEach(function (ticker) {
    var held = holdings[ticker];
    if (typeof held === "number") { held = { shares: held }; }
    if (!held || !(held.shares > 0)) { return; }
    var starter = STARTERS.find(function (item) { return item.ticker === ticker; });
    tidy[ticker] = { shares: held.shares, name: held.name || (starter ? starter.name : ticker), lastPrice: held.lastPrice || null };
  });
  return tidy;
}

function sharesOf(game, ticker) {
  return game.holdings[ticker] ? game.holdings[ticker].shares : 0;
}
function stakeValue(game, ticker) {
  return sharesOf(game, ticker) * (knownPrice(ticker, game) || 0);
}
function investedValue(game) {
  return Object.keys(game.holdings).reduce(function (total, ticker) { return total + stakeValue(game, ticker); }, 0);
}
function netWorth(game) {
  return game.cash + investedValue(game);
}
