const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const { transpile } = require("./transpile.cjs");

const context = { exports: {} };
vm.runInNewContext(transpile(fs.readFileSync("app/lib/leaderboard-period.ts", "utf8")), context);
const { startOfPeriod } = context.exports;

test("leaderboard periods start at local midnight, including across daylight saving changes", () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = "America/Chicago";
    const now = Date.parse("2026-03-10T18:00:00Z");
    assert.equal(startOfPeriod("day", now), Date.parse("2026-03-10T05:00:00Z"));
    assert.equal(startOfPeriod("week", now), Date.parse("2026-03-08T06:00:00Z"));
    assert.equal(startOfPeriod("month", now), Date.parse("2026-03-01T06:00:00Z"));
    process.env.TZ = "Asia/Tokyo";
    assert.equal(startOfPeriod("day", now), Date.parse("2026-03-10T15:00:00Z"));
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
