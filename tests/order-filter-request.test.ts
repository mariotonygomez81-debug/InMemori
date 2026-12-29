import test from "node:test";
import assert from "node:assert/strict";
import { shouldRequestOrderFilter } from "../src/lib/order-filter-request";

test("a failed order search can be retried with the same filters", () => {
  const selection = { status: "pending", query: "plan" } as const;
  assert.equal(shouldRequestOrderFilter(selection, selection, false, true), true);
});
test("unchanged searches and searches already loading are not repeated", () => {
  const selection = { status: "pending", query: "plan" } as const;
  assert.equal(shouldRequestOrderFilter(selection, selection, false), false);
  assert.equal(shouldRequestOrderFilter(selection, selection, true, true), false);
});
test("a changed search requests a new page", () => {
  assert.equal(shouldRequestOrderFilter({ status: "all", query: "" }, { status: "pending", query: "plan" }, false), true);
});
