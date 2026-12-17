import test from "node:test";
import assert from "node:assert/strict";
import { getCommercialPlan, planIncludesVideo } from "../src/lib/commercial";

test("video is included only in Homenaje and Legado by explicit catalog features", () => {
  assert.equal(planIncludesVideo("esencial"), false);
  assert.equal(planIncludesVideo("homenaje"), true);
  assert.equal(planIncludesVideo("legado"), true);
  assert.equal(planIncludesVideo("unknown"), false);
  assert.equal(getCommercialPlan("esencial")?.priceArs, 35000);
  assert.equal(getCommercialPlan("homenaje")?.priceArs, 50000);
  assert.equal(getCommercialPlan("legado")?.priceArs, 70000);
});
