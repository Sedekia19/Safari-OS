import test from "node:test";
import assert from "node:assert/strict";
import { money, time, label, defaultPrompt } from "../src/lib.ts";

test("recorded refunds retain their sign instead of appearing as additional spending", () => {
  assert.match(money(-725, "USD"), /-.*7\.25/);
  assert.match(money(-500000, "TZS"), /-.*5,000/);
});

test("a UTC timestamp crossing midnight is displayed in the Tanzania calendar day", () => {
  assert.equal(time("2026-11-28T22:15:00Z"), "01:15");
  assert.equal(time("2026-11-28T23:59:00Z"), "02:59");
});

test("missing or malformed timing stays recognizable instead of inventing a valid time", () => {
  assert.equal(time("awaiting provider time"), "awaiting provider time");
  assert.ok(time("").length > 0);
  assert.notEqual(time(""), "00:00");
});

test("status wording remains readable while default demo request retains explicit constraints", () => {
  assert.equal(
    label("AWAITING_TRAVELER_APPROVAL"),
    "awaiting traveler approval",
  );
  assert.match(defaultPrompt, /\$100/);
  assert.match(defaultPrompt, /six hours/);
  assert.match(defaultPrompt, /Zanzibar/);
  assert.match(defaultPrompt, /cultural experience/);
  assert.match(defaultPrompt, /sunset/);
});
