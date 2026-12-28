import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schema = readFileSync("./db/schema.sql", "utf8");
const seed = readFileSync("./db/seed.sql", "utf8");

// 1. Balanced $$ dollar-quoting and transaction boundaries
const dollarQuotes = schema.match(/\$\$/g) ?? [];
assert.equal(dollarQuotes.length % 2, 0, "Unbalanced $$ dollar-quote blocks in schema.sql");
assert.ok(/\bBEGIN;/.test(schema) && /\bCOMMIT;/.test(schema), "Missing BEGIN/COMMIT in schema.sql");
assert.ok(/\bBEGIN;/.test(seed) && /\bCOMMIT;/.test(seed), "Missing BEGIN/COMMIT in seed.sql");

// 2. Every required table exists
const requiredTables = [
  "staff", "customer", "contact", "account_link", "app_user", "holiday",
  "room", "layout", "job", "slot", "asset", "assignment",
  "quote", "line", "cash", "eo", "task", "history",
  "archive", "outbox", "exports",
];
for (const tbl of requiredTables) {
  assert.match(schema, new RegExp(`CREATE TABLE ${tbl}\\b`), `Missing table: ${tbl}`);
}

// 3. Key Web App + Excel additions & bug fixes
assert.match(schema, /state IN \('pending','approved','rejected','cancelled','done'\)/, "job.state must include rejected");
assert.match(schema, /coalesce\(sum\(amount\),\s*0\)/, "balances view must coalesce empty subtotal");
assert.match(schema, /deposit_due_date date/, "quote must include deposit_due_date");
assert.match(schema, /qty int NOT NULL DEFAULT 1 CHECK \(qty>0\)/, "assignment must include qty");
assert.match(schema, /CREATE VIEW all_events AS/, "bridge.all_events view required for total trend");
assert.match(schema, /'room_utilization'/, "bridge.stats must return room_utilization (0-100%)");
assert.match(schema, /'trend_all'/, "bridge.stats must return trend_all");
assert.match(schema, /'trend_confirmed'/, "bridge.stats must return trend_confirmed");

// 4. Every explicitly granted mt_user / mt_staff function exists in schema
const grantedFuncs = [
  "my_bookings", "request_room", "available_rooms", "busy_periods", "holidays_in",
  "list_users", "upsert_user", "delete_user", "agenda", "decide", "issue", "publish",
  "ingest", "stats", "review_list", "claim", "finish", "queue_status",
];
for (const fn of grantedFuncs) {
  assert.match(schema, new RegExp(`CREATE FUNCTION ${fn}\\(`), `Missing function: ${fn}`);
}

// 5. Seed covers Thai holiday, SCIENCE STONE, and Fedir Davydov
assert.match(seed, /วันขึ้นปีใหม่/, "Seed must include วันขึ้นปีใหม่");
assert.match(seed, /SCIENCE_STONE/, "Seed must include SCIENCE_STONE room");
assert.match(seed, /Fedir Davydov/, "Seed must include Fedir Davydov admin");

console.log("All SQL schema & seed integrity checks passed (" + requiredTables.length + " tables, " + grantedFuncs.length + " functions).");
