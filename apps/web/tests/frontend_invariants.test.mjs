import test from "node:test";
import assert from "node:assert/strict";
import { money, time, isConfirmed, progress } from "../src/lib.ts";

test("USD display interprets integer minor units without multiplying the budget", () => {
  assert.match(money(10000, "USD"), /100\.00/);
  assert.match(money(7350, "USD"), /73\.50/);
  assert.match(money(0, "USD"), /0\.00/);
});

test("TZS uses recorded minor units without implying an exchange conversion", () => {
  assert.match(money(25000000, "TZS"), /250,000/);
  assert.match(money(8000000, "TZS"), /80,000/);
});

test("journey times are shown in Tanzania time regardless of the device timezone", () => {
  assert.equal(time("2026-11-28T07:30:00Z"), "10:30");
  assert.equal(time("2026-11-28T16:30:00+03:00"), "16:30");
});

test("pending, canceled, declined, and approved requests never look confirmed", () => {
  for (const state of [
    "DRAFT",
    "REQUESTED",
    "PENDING_PROVIDER",
    "DECLINED",
    "EXPIRED",
    "CANCELLATION_REQUESTED",
    "CANCELED",
    "FAILED",
    "APPROVED",
    "AWAITING_PROVIDER",
  ]) {
    assert.equal(
      isConfirmed(state),
      false,
      `${state} must not imply provider confirmation`,
    );
  }
  assert.equal(isConfirmed("CONFIRMED"), true);
  assert.equal(isConfirmed("COMPLETED"), true);
});

test("recovery progress cannot finish while waiting for either approval or provider", () => {
  const recovered = progress("RECOVERED");
  assert.ok(progress("AWAITING_TRAVELER_APPROVAL") < recovered);
  assert.ok(progress("AWAITING_PROVIDER") < recovered);
  assert.ok(progress("RECOVERY_FAILED") < recovered);
});
