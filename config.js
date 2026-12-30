// Shared by index.html and dashboard.html.
// Paste the two values from your Supabase project here, once.
// The publishable key is designed to be public, so it is fine to commit.
// NEVER paste a secret key (starts with sb_secret_) into this file.
var SUPABASE_URL = "PASTE_YOUR_PROJECT_URL_HERE";
var SUPABASE_KEY = "PASTE_YOUR_PUBLISHABLE_KEY_HERE";

var isConfigured =
  SUPABASE_URL.indexOf("https://") === 0 &&
  SUPABASE_KEY.indexOf("PASTE_") !== 0 &&
  Boolean(window.supabase);

// "db" is the connection to Supabase. It is null until the values above are filled in.
var db = isConfigured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
