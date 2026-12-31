// Tests for sim.js. Run them from the project folder with:
//
//   node tests/sim.test.js
//
// The prices in here are made up for testing. They are not real market data.

var assert = require("assert");
var sim = require("../sim.js");

var passed = 0;
function test(name, body) {
  body();
  passed += 1;
  console.log("  ok  " + name);
}

test("adding months rolls over the year", function () {
  assert.strictEqual(sim.addMonths("2020-12", 1), "2021-01");
  assert.strictEqual(sim.addMonths("2021-01", 11), "2021-12");
  assert.strictEqual(sim.addMonths("2021-01", 24), "2023-01");
  assert.strictEqual(sim.addMonths("2021-03", -3), "2020-12");
});

test("counting months between two dates", function () {
  assert.strictEqual(sim.monthsBetween("2020-12", "2026-12"), 72);
  assert.strictEqual(sim.monthsBetween("2021-05", "2021-02"), -3);
});

test("month labels read naturally", function () {
  assert.strictEqual(sim.monthLabel("2021-03"), "Mar 2021");
});

var series = [
  { month: "2021-01", price: 100 },
  { month: "2021-02", price: 110 },
  { month: "2021-04", price: 90 },   // March is missing on purpose
  { month: "2021-05", price: 500 }
];

test("an investment has no price before it existed", function () {
  assert.strictEqual(sim.priceIn(series, "2020-12"), null);
});

test("the price for a month is that month's price", function () {
  assert.strictEqual(sim.priceIn(series, "2021-02"), 110);
});

test("a missing month uses the most recent earlier price", function () {
  assert.strictEqual(sim.priceIn(series, "2021-03"), 110);
});

test("the game can never see a future price", function () {
  // In April the price is 90, even though May's 500 is sitting in the data.
  assert.strictEqual(sim.priceIn(series, "2021-04"), 90);
});

test("the example run: $500 in year 1, then $1,000 in year 2", function () {
  var run = sim.newSim("2020-12", "2026-12", 10000);
  var worthByMonth = { "2021-12": 10500, "2022-12": 11500 };
  var worthAt = function (month) { return worthByMonth[month]; };

  assert.strictEqual(sim.gameYear(run), 1);
  var year1 = sim.advance(run, 12, worthAt);
  assert.deepStrictEqual(year1, [{ year: 1, profit: 500, movedUp: true, home: "Apartment" }]);
  assert.strictEqual(sim.gameYear(run), 2);

  var year2 = sim.advance(run, 12, worthAt);
  assert.deepStrictEqual(year2, [{ year: 2, profit: 1000, movedUp: true, home: "House" }]);
  assert.strictEqual(run.month, "2022-12");
});

test("profit is counted per year, not since the start", function () {
  // Year 1 makes $3,000. Year 2 makes only $200, so there is no second upgrade.
  var run = sim.newSim("2020-12", "2026-12", 10000);
  var worthByMonth = { "2021-12": 13000, "2022-12": 13200 };
  var results = sim.advance(run, 24, function (month) { return worthByMonth[month]; });
  assert.strictEqual(results[0].home, "Apartment");
  assert.strictEqual(results[1].movedUp, false);
  assert.strictEqual(results[1].home, "Apartment");
});

test("a bad year never moves the player down", function () {
  var run = sim.newSim("2020-12", "2026-12", 10000);
  var worthByMonth = { "2021-12": 10600, "2022-12": 9000 };
  var results = sim.advance(run, 24, function (month) { return worthByMonth[month]; });
  assert.strictEqual(results[1].profit, -1600);
  assert.strictEqual(results[1].home, "Apartment");
});

test("only one upgrade per year, however large the profit", function () {
  var run = sim.newSim("2020-12", "2026-12", 10000);
  var results = sim.advance(run, 12, function () { return 1000000; });
  assert.strictEqual(results[0].home, "Apartment");
});

test("nothing happens part-way through a year", function () {
  var run = sim.newSim("2020-12", "2026-12", 10000);
  assert.deepStrictEqual(sim.advance(run, 5, function () { return 99999; }), []);
  assert.strictEqual(run.month, "2021-05");
});

test("time stops at the end of the price data", function () {
  var run = sim.newSim("2025-12", "2026-12", 10000);
  sim.advance(run, 60, function () { return 10000; });
  assert.strictEqual(run.month, "2026-12");
  assert.strictEqual(sim.isOver(run), true);
  assert.strictEqual(run.years.length, 1);
});

test("six strong years reach the mansion", function () {
  var run = sim.newSim("2020-12", "2026-12", 10000);
  var worth = 10000;
  sim.advance(run, 72, function () { worth += 10000; return worth; });
  assert.strictEqual(sim.HOMES[run.home].name, "Mansion");
});

test("a run with real holdings: shares times that month's price", function () {
  var holdings = { TEST: 50 };                      // 50 shares bought at $100
  var cash = 5000;
  var history = { TEST: [{ month: "2020-12", price: 100 }, { month: "2021-12", price: 112 }] };
  var worthAt = function (month) {
    return cash + Object.keys(holdings).reduce(function (total, ticker) {
      return total + holdings[ticker] * sim.priceIn(history[ticker], month);
    }, 0);
  };
  var run = sim.newSim("2020-12", "2026-12", worthAt("2020-12"));
  var results = sim.advance(run, 12, worthAt);
  assert.strictEqual(results[0].profit, 600);       // 50 shares gained $12 each
  assert.strictEqual(results[0].home, "Apartment");
});

console.log("\n" + passed + " tests passed");
