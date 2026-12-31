// Used by dashboard.html: works out who is playing,
// then loads and saves their game. Needs config.js and market.js loaded first.

// Guests arrive with "?guest=1" in the address.
var isGuest = new URLSearchParams(window.location.search).get("guest") === "1";
var currentUser = null;
var GUEST_KEY = "tradingSim.guestGame";

function freshGame() {
  return { cash: STARTING_CASH, holdings: {} };
}

// Answers "guest", "user" (logged in) or "none" (not logged in).
async function findPlayer() {
  if (isGuest) { return "guest"; }
  if (!db) { return "none"; }
  var result = await db.auth.getSession();
  currentUser = result.data && result.data.session ? result.data.session.user : null;
  return currentUser ? "user" : "none";
}

async function loadGame() {
  if (isGuest) {
    // A guest's game lasts only until the browser tab is closed.
    try {
      var saved = sessionStorage.getItem(GUEST_KEY);
      if (saved) {
        var guestGame = Object.assign(freshGame(), JSON.parse(saved));
        guestGame.holdings = tidyHoldings(guestGame.holdings);
        return guestGame;
      }
    } catch (error) { /* start fresh */ }
    return freshGame();
  }
  var result = await db
    .from("progress")
    .select("cash, holdings")
    .eq("user_id", currentUser.id)
    .maybeSingle();
  if (result.error) { throw result.error; }
  if (!result.data) { return freshGame(); } // first visit
  return { cash: Number(result.data.cash), holdings: tidyHoldings(result.data.holdings) };
}

async function saveGame(game) {
  if (isGuest) {
    try { sessionStorage.setItem(GUEST_KEY, JSON.stringify(game)); } catch (error) { /* not saved */ }
    return;
  }
  var result = await db.from("progress").upsert({
    user_id: currentUser.id,
    cash: game.cash,
    holdings: game.holdings,
    updated_at: new Date().toISOString()
  });
  if (result.error) { throw result.error; }
}

async function leave() {
  if (!isGuest && db) { await db.auth.signOut(); } // the game stays in the database for next time
  window.location.replace("index.html");
}
