import test from "node:test";
import assert from "node:assert/strict";
import { BOMBER, CHELSEA_BOOTS, judge, measurements, priceContext, sellerQuestion } from "../extension/engine.js";
const now = Date.parse("2026-12-30T09:00:00Z");
const L = (o) => ({ id: "1", title: "Leather bomber jacket black", brand: "", size: "M", condition: "Very good", price: 10, total: 11.2, ...o });
const hist = (prices) => prices.map((total, i) => ({ total, seenAt: now - i * 86400000 }));
const v = (o, w = BOMBER, h) => judge(L(o), w, h, now).verdict;

test("clear steal alerts", () => assert.equal(v({ title: "Genuine leather bomber black", total: 6 }), "alert"));
test("bare title at a steal price still alerts", () => assert.equal(v({ title: "Leather jacket", total: 5.95, condition: "New without tags" }), "alert"));
test("bare title with no material is not thrown away", () => assert.notEqual(v({ title: "Jacket", total: 5 }), "skip"));
test("fake leather is rejected in its many spellings", () => {
  for (const t of ["Faux leather bomber", "Black PU bomber", "Leather-look jacket", "Vegan leather bomber"]) assert.equal(v({ title: t, total: 5 }), "skip", t);
});
test("'not faux' is not mistaken for faux", () => assert.notEqual(v({ title: "Black bomber real leather not faux", total: 9 }), "skip"));
test("black with a red lining is kept, brown is not", () => {
  assert.notEqual(v({ title: "Black leather bomber red lining" }), "skip");
  assert.equal(v({ title: "Brown leather bomber", total: 5 }), "skip");
});
test("budget uses the total with Buyer Protection", () => assert.equal(v({ price: 19.5, total: 21.2 }), "skip"));
test("size: L does not match XL, and a missing size is asked about", () => {
  const w = { ...BOMBER, sizes: ["L"], nearSizes: [] };
  assert.equal(v({ size: "XL" }, w), "skip");
  assert.notEqual(v({ size: "L" }, w), "skip");
  assert.match(sellerQuestion(judge(L({ size: "" }), w, [], now).ask), /What size/);
});
test("a near size is kept but flagged, and scores below an exact size", () => {
  const m = judge(L({ size: "M" }), BOMBER, [], now), l = judge(L({ size: "L" }), BOMBER, [], now);
  assert.ok(l.score < m.score); assert.match(l.reasons.join(), /check the measurements/);
  assert.equal(v({ size: "S" }), "skip");
});
test("worn condition is rejected", () => assert.equal(v({ condition: "Satisfactory" }), "skip"));
test("price claims wait for 20 comparable listings", () => {
  assert.equal(priceContext(5, hist([10, 12]), now).ready, false);
  const p = priceContext(5, hist(Array.from({ length: 25 }, (_, i) => 10 + i)), now);
  assert.equal(p.lowest, true); assert.equal(p.median, 22);
});
test("damage admitted in the description rules it out, and 'no rips or tears' does not", () => {
  assert.equal(v({ total: 7, description: "very scuffed, some rips and tears and zip doesn't work" }), "skip");
  assert.notEqual(v({ total: 7, description: "Great condition, no rips or tears" }), "skip");
  assert.notEqual(v({ total: 7, description: "without any holes" }), "skip");
});
test("written measurements are read in cm or inches, and sleeve length is not mistaken for body length", () => {
  assert.deepEqual(measurements("Pit to pit: 54 Cm • shoulder to Hem: 81 cm • Sleeve length: 64 Cm"), { chest: 54, length: 81 });
  assert.deepEqual(measurements('p2p 22" length 26 inches'), { chest: 56, length: 66 });
  assert.deepEqual(measurements("Sleeve length: 64 cm"), { chest: undefined, length: undefined });
  assert.equal(v({ description: "Pit to pit: 54 cm shoulder to hem: 81 cm" }), "skip");
  assert.notEqual(v({ description: "Pit to pit 55cm, length 66cm" }), "skip");
});
const boot = (o) => judge({ id: "2", title: "Chelsea boots", brand: "Marks & Spencer", size: "7", condition: "Very good", price: 7, total: 8.05, ...o }, CHELSEA_BOOTS, [], now);
test("boots: a barely described M&S pair alerts, wrong sizes and suede do not", () => {
  assert.equal(boot({}).verdict, "alert");
  for (const o of [{ size: "7.5" }, { size: "8" }, { title: "Black suede chelsea boots" }, { title: "Ladies chelsea boots" }]) assert.equal(boot(o).verdict, "skip", JSON.stringify(o));
  assert.match(sellerQuestion(boot({}).ask), /creases/);
});
test("a bare title in the right category counts as the right style", () => {
  assert.equal(boot({ title: "Boots", inCategory: true, total: 5 }).verdict, "alert");
  assert.ok(boot({ title: "Boots", inCategory: true }).score > boot({ title: "Boots" }).score);
});
test("boots: creases rule a pair out, and quality brands and thick soles rank higher", () => {
  assert.equal(boot({ description: "Worn a few times hence the crease" }).verdict, "skip");
  assert.notEqual(boot({ description: "No creases, worn once" }).verdict, "skip");
  assert.ok(boot({ brand: "Dr. Martens", description: "chunky sole" }).score > boot({ brand: "Dr. Martens", description: "nice pair" }).score);
  assert.ok(boot({}).score > boot({ brand: "Fabulous" }).score);
});
