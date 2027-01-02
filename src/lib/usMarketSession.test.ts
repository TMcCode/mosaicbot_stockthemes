import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import {
  isUsEquityMarketClosed,
  isUsPostmarketSession,
  isUsPremarketSession,
  nyseFullHolidayDates,
  withoutSessionOnlyColumnsUnlessActive,
} from "./usMarketSession.ts";

/** Construct a Date whose America/New_York wall time matches the args. */
function etDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): Date {
  const pad = (n: number) => String(n).padStart(2, "0");
  const utcHour = hour + 5; // EST in January
  return new Date(
    `${year}-${pad(month)}-${pad(day)}T${pad(utcHour)}:${pad(minute)}:00.000Z`,
  );
}

test("2027 NYSE full closes include New Year's Day and observed Juneteenth", () => {
  const holidays = nyseFullHolidayDates(2027);
  assert.equal(holidays.has("2027-01-01"), true);
  assert.equal(holidays.has("2027-06-18"), true);
  assert.equal(holidays.has("2027-12-24"), true);
  assert.equal(holidays.has("2027-12-31"), false);
});

test("New Year's Day 2027 hides premarket and postmarket columns", () => {
  const pre = etDate(2027, 1, 1, 7, 0);
  const post = etDate(2027, 1, 1, 17, 30);
  assert.equal(isUsEquityMarketClosed(pre), true);
  assert.equal(isUsPremarketSession(pre), false);
  assert.equal(isUsPostmarketSession(post), false);
  assert.deepEqual(
    withoutSessionOnlyColumnsUnlessActive(["Premarket", "1D", "Postmarket"], pre),
    ["1D"],
  );
  assert.deepEqual(
    withoutSessionOnlyColumnsUnlessActive(["Premarket", "1D", "Postmarket"], post),
    ["1D"],
  );
});

test("regular Friday premarket still shows the Premarket column", () => {
  const pre = etDate(2027, 1, 8, 7, 0);
  assert.equal(isUsEquityMarketClosed(pre), false);
  assert.equal(isUsPremarketSession(pre), true);
  assert.deepEqual(
    withoutSessionOnlyColumnsUnlessActive(["Premarket", "1D"], pre),
    ["Premarket", "1D"],
  );
});
