// Only these two public settings may be copied into the browser bundle.
const fs = require("node:fs");
const dotenv = require("dotenv");
const local = fs.existsSync(".env") ? dotenv.parse(fs.readFileSync(".env")) : {};
for (const key of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"]) {
  const target = "REACT_APP_" + key;
  const source = "VITE_" + key;
  const value = process.env[source] || local[source];
  if (!process.env[target] && !local[target] && value) process.env[target] = value;
}
