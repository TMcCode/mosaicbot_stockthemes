import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import {
  defaultCompareColumnPrefs,
  moveCompareColumnOrder,
  reconcileCompareColumnPrefs,
  resolveCompareDisplayColumns,
  toggleCompareColumnVisible,
} from "./compareColumnPrefs.ts";

test("defaults hide 1W and show the rest", () => {
  assert.deepEqual(defaultCompareColumnPrefs(["1D", "1W", "3M"]), {
    order: ["1D", "1W", "3M"],
    visible: ["1D", "3M"],
  });
});

test("defaults to all available when 1W is the only column", () => {
  assert.deepEqual(defaultCompareColumnPrefs(["1W"]), {
    order: ["1W"],
    visible: ["1W"],
  });
});

test("does not auto-show new keys once customized", () => {
  const prefs = { order: ["1D", "YTD"], visible: ["1D", "YTD"] };
  const next = reconcileCompareColumnPrefs(["1D", "3M", "YTD"], prefs);
  assert.deepEqual(next.order, ["1D", "YTD", "3M"]);
  assert.deepEqual(next.visible, ["1D", "YTD"]);
  assert.deepEqual(resolveCompareDisplayColumns(["1D", "3M", "YTD"], prefs), ["1D", "YTD"]);
});

test("refuses to hide the last visible column", () => {
  const prefs = { order: ["1D", "3M"], visible: ["1D"] };
  assert.deepEqual(toggleCompareColumnVisible(prefs, "1D"), prefs);
});

test("reorders within the list", () => {
  const prefs = { order: ["1D", "3M", "YTD"], visible: ["1D", "3M", "YTD"] };
  assert.deepEqual(moveCompareColumnOrder(prefs, 0, 2).order, ["3M", "YTD", "1D"]);
});

test("turning 1W on shows it without changing default order", () => {
  const prefs = defaultCompareColumnPrefs(["1D", "1W", "10D"]);
  const next = toggleCompareColumnVisible(prefs, "1W");
  assert.deepEqual(resolveCompareDisplayColumns(["1D", "1W", "10D"], next), ["1D", "1W", "10D"]);
});
