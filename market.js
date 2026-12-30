// The investments in the game, used by dashboard.html.

var STARTING_CASH = 10000;

// PLACEHOLDER PRICES: round numbers for building the screen.
// They are not real quotes, and they do not move yet.
var ASSETS = [
  { ticker: "MKT",  name: "Total market fund", price: 100, color: "#8AB8FF" },
  { ticker: "BOND", name: "Bond fund",         price: 50,  color: "#7FD1B9" },
  { ticker: "AAPL", name: "Apple",             price: 200, color: "#D5DAE3" },
  { ticker: "MSFT", name: "Microsoft",         price: 400, color: "#9CC2F5" },
  { ticker: "NVDA", name: "NVIDIA",            price: 150, color: "#B5E08A" },
  { ticker: "AMZN", name: "Amazon",            price: 220, color: "#F5C27A" },
  { ticker: "TSLA", name: "Tesla",             price: 300, color: "#F2A0A0" }
];

// Turns 1234.5 into "$1,234.50".
function money(amount) {
  return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// A "game" is { cash: number, holdings: { TICKER: number of shares } }.
function sharesOf(game, asset) {
  return game.holdings[asset.ticker] || 0;
}
function stakeValue(game, asset) {
  return sharesOf(game, asset) * asset.price;
}
function investedValue(game) {
  return ASSETS.reduce(function (total, asset) { return total + stakeValue(game, asset); }, 0);
}
function netWorth(game) {
  return game.cash + investedValue(game);
}
