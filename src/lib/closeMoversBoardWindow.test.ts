import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import {
  isCloseMoversBoardWindow,
  isSessionCloseMoversAsOfReady,
  isWeekdayCloseMoversBoardWindow,
  isWeekendCloseMoversBoardWindow,
  weekdayCloseBoardSessionDay,
} from "./closeMoversBoardWindow.ts";

/** Construct a Date whose America/New_York wall time matches the args. */
function etDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): Date {
  const pad = (n: number) => String(n).padStart(2, "0");
  // America/New_York is UTC-4 (EDT) for these October fixtures.
  const utcHour = hour + 4;
  return new Date(
    `${year}-${pad(month)}-${pad(day)}T${pad(utcHour)}:${pad(minute)}:00.000Z`,
  );
}

/** ISO as_of for an ET wall clock (EDT = UTC-4). */
function etAsOf(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): string {
  return etDate(year, month, day, hour, minute).toISOString();
}

test("hidden mid-session weekday", () => {
  // Wed 2026-10-28 12:00 ET
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 28, 12)), false);
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 28, 12)), false);
});

test("open after weekday close", () => {
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 28, 16, 5)), true);
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 28, 16, 5)), true);
});

test("open Tue early morning from Mon close", () => {
  // Tue 2026-10-27 02:00 ET
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 27, 2)), true);
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 27, 2)), true);
});

test("Mon early morning is weekend board (not weekday overnight)", () => {
  // Mon 2026-10-26 02:00 ET
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 26, 2)), false);
  assert.equal(isWeekendCloseMoversBoardWindow(etDate(2026, 10, 26, 2)), true);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 26, 2)), true);
});

test("Mon overnight weekend board stays through 6:59a; hidden at 7a until close", () => {
  assert.equal(isWeekendCloseMoversBoardWindow(etDate(2026, 10, 26, 6, 59)), true);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 26, 6, 59)), true);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 26, 7)), false);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 26, 12)), false);
});

test("Tue overnight 1D board stays through 6:59a; hidden at 7a", () => {
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 27, 6, 59)), true);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 27, 6, 59)), true);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 27, 7)), false);
});

test("Fri close open; Sat weekday overnight through 6:59a; weekend at 7a", () => {
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 30, 17)), true); // Fri
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 31, 2)), true); // Sat early
  assert.equal(isWeekendCloseMoversBoardWindow(etDate(2026, 10, 31, 2)), false);
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 31, 6, 59)), true);
  assert.equal(isWeekendCloseMoversBoardWindow(etDate(2026, 10, 31, 6, 59)), false);
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 31, 6, 59)), true);
  assert.equal(isWeekdayCloseMoversBoardWindow(etDate(2026, 10, 31, 7)), false);
  assert.equal(isWeekendCloseMoversBoardWindow(etDate(2026, 10, 31, 7)), true); // Sat 7a
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 10, 31, 7)), true);
  assert.equal(isWeekendCloseMoversBoardWindow(etDate(2026, 11, 1, 2)), true); // Sun
  assert.equal(isCloseMoversBoardWindow(etDate(2026, 11, 1, 14)), true); // Sun afternoon
});

test("midday as_of does not unlock weekday close board after 4pm", () => {
  const now = etDate(2026, 10, 28, 16, 5);
  assert.equal(weekdayCloseBoardSessionDay(now), "2026-10-28");
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 28, 14, 24), now), false);
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 28, 16, 10), now), true);
});

test("date-only as_of cannot prove post-close", () => {
  const now = etDate(2026, 10, 28, 16, 5);
  assert.equal(isSessionCloseMoversAsOfReady("2026-10-28", now), false);
});

test("overnight board requires prior session post-close as_of", () => {
  const now = etDate(2026, 10, 27, 2); // Tue early → Mon session
  assert.equal(weekdayCloseBoardSessionDay(now), "2026-10-26");
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 26, 14, 24), now), false);
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 26, 16, 20), now), true);
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 27, 16, 20), now), false);
});

test("overnight board accepts next-morning as_of after Pages/slim rebuild", () => {
  const now = etDate(2026, 10, 27, 5, 30); // Tue 5:30a still inside 7a hide
  assert.equal(weekdayCloseBoardSessionDay(now), "2026-10-26");
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 27, 5, 10), now), true);
  assert.equal(isSessionCloseMoversAsOfReady(etAsOf(2026, 10, 26, 14, 24), now), false);
});
