const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const { transpile } = require("./transpile.cjs");

const context = { exports: {} };
vm.runInNewContext(transpile(fs.readFileSync("app/lib/home-action.ts", "utf8")), context);
const { homeAction } = context.exports;

test("home action prioritizes installation, then sign-in, then the leaderboard", () => {
  assert.equal(homeAction(null, false, undefined), "loading");
  assert.equal(homeAction(false, false, undefined), "install");
  assert.equal(homeAction(false, true, true), "install");
  assert.equal(homeAction(true, false, undefined), "loading");
  assert.equal(homeAction(true, true, false), "sign-in");
  assert.equal(homeAction(true, true, true), "leaderboard");
});
