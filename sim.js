// The time machine: moves the game through past months and decides when the
// player's home is upgraded. It knows nothing about the screen or about where
// prices come from, so it can be tested on its own (see tests/sim.test.js).
//
// Months are written as text like "2021-03" (year, then month).

// The homes, from the bottom to the top. "profitNeeded" is the profit the
// player must make in ONE game year to move up into that home.
// The first two targets are the ones the game was designed around.
// The rest are placeholders to tune later.
var HOMES = [
  { name: "Shack",     profitNeeded: 0 },
  { name: "Apartment", profitNeeded: 500 },
  { name: "House",     profitNeeded: 1000 },
  { name: "Big house", profitNeeded: 2000 },
  { name: "Villa",     profitNeeded: 4000 },
  { name: "Mansion",   profitNeeded: 8000 }
];

// ---- Months ---------------------------------------------------------
function addMonths(month, count) {
  var parts = month.split("-");
  var total = Number(parts[0]) * 12 + (Number(parts[1]) - 1) + count;
  var year = Math.floor(total / 12);
  var number = total % 12 + 1;
  return year + "-" + (number < 10 ? "0" : "") + number;
}

// How many months from "from" to "to". Negative if "to" is earlier.
function monthsBetween(from, to) {
  var a = from.split("-"), b = to.split("-");
  return (Number(b[0]) - Number(a[0])) * 12 + (Number(b[1]) - Number(a[1]));
}

// "2021-03" becomes "Mar 2021".
function monthLabel(month) {
  var names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var parts = month.split("-");
  return names[Number(parts[1]) - 1] + " " + parts[0];
}

// ---- Prices ---------------------------------------------------------
// A "series" is one investment's history: a list like
// [{ month: "2021-01", price: 132.05 }, { month: "2021-02", price: 121.26 }, ...]
// sorted from oldest to newest.
//
// Answers the price in the given month. This is the rule that stops the game
// from seeing the future: it only ever looks at that month or earlier.
// - Before the investment existed: null (it can't be bought yet).
// - A month with no entry: the most recent earlier price.
// KNOWN GAP: a company that later disappeared keeps its last price forever.
function priceIn(series, month) {
  var found = null;
  for (var i = 0; i < series.length; i++) {
    if (series[i].month > month) { break; }
    found = series[i].price;
  }
  return found;
}

// ---- The game clock -------------------------------------------------
// Starts a run. "endMonth" is the newest month there is price data for.
function newSim(startMonth, endMonth, startingWorth) {
  return {
    startMonth: startMonth,
    month: startMonth,            // where the player is in time right now
    endMonth: endMonth,
    home: 0,                      // position in HOMES
    yearStartWorth: startingWorth,
    years: []                     // one entry per finished game year
  };
}

// Which game year the player is in: 1 for the first twelve months, then 2...
function gameYear(sim) {
  return Math.floor(monthsBetween(sim.startMonth, sim.month) / 12) + 1;
}

function isOver(sim) {
  return sim.month >= sim.endMonth;
}

// Moves time forward by up to "months" months, stopping at the end of the data.
// "worthAt(month)" must answer the player's net worth in that month.
// Answers a list of the game years that finished along the way, for example
// [{ year: 1, profit: 640, movedUp: true, home: "Apartment" }].
function advance(sim, months, worthAt) {
  var finished = [];
  for (var step = 0; step < months && !isOver(sim); step++) {
    sim.month = addMonths(sim.month, 1);
    if (monthsBetween(sim.startMonth, sim.month) % 12 !== 0) { continue; }

    // Twelve months have passed: close the game year.
    var worth = worthAt(sim.month);
    var profit = Math.round((worth - sim.yearStartWorth) * 100) / 100;
    var next = HOMES[sim.home + 1];
    var movedUp = Boolean(next) && profit >= next.profitNeeded;
    if (movedUp) { sim.home += 1; }
    var result = { year: sim.years.length + 1, profit: profit, movedUp: movedUp, home: HOMES[sim.home].name };
    sim.years.push(result);
    finished.push(result);
    sim.yearStartWorth = worth;   // next year's profit is measured from here
  }
  return finished;
}

// Lets tests/sim.test.js load this file. Browsers skip this line.
if (typeof module !== "undefined") {
  module.exports = { HOMES: HOMES, addMonths: addMonths, monthsBetween: monthsBetween, monthLabel: monthLabel, priceIn: priceIn, newSim: newSim, gameYear: gameYear, isOver: isOver, advance: advance };
}
