import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// The app packs these files into one folder, so do the same here.
const dir = mkdtempSync(join(tmpdir(), "app-"));
writeFileSync(join(dir, "package.json"), '{"type":"module"}');
for (const f of ["extension/engine.js", "extension/parse.js", "extension/searches.js", "android/assets/hunt.js"]) cpSync(f, join(dir, f.split("/").pop()));
const { check } = await import(join(dir, "hunt.js"));

const card = (id, label) => `<a href="https://www.vinted.co.uk/items/${id}-x"></a><img alt="${label}" data-testid="product-item-id-${id}--image--img" src="https://images1.vinted.net/${id}">`;
const page = (section, text) => `breadcrumbs":[{"title":"${section}" <meta name="description" content="${text}">`;
const noon = new Date(2026, 5, 1, 12).getTime();
const off = { items: { "black-leather-bomber": { on: false }, "black-chelsea-boots": { on: false } } };
const barbour = { ...off, added: [{ id: "a", name: "Barbour", words: "barbour", maxTotal: 20, sizes: ["M"], must: ["wax"], avoid: ["Ripped"], conditions: ["very good"] }] };
async function run(over, answers) {
  const saved = {}, alerts = [], asked = [];
  const r = await check({ settings: barbour, state: {}, status: {}, manual: false, metered: false, now: noon, save: (k, v) => { saved[k] = v; }, alert: (f) => alerts.push(f),
    get: async (url) => { asked.push(url); const a = answers(url); return typeof a === "number" ? { code: a, body: "" } : { code: 200, body: a }; }, ...over });
  return { ...r, saved, alerts, asked };
}
const shop = (url) => url.includes("/catalog") ? card(1, "Barbour jacket, brand: Barbour, condition: Very good, size: M, 5.00 £, 5.95 £") + card(2, "Barbour ripped, brand: Barbour, condition: Very good, size: M, 5.00 £, 5.95 £")
  + card(3, "Barbour coat, brand: Barbour, condition: Very good, size: XL, 5.00 £, 5.95 £") + card(4, "Barbour top, brand: Barbour, condition: Very good, size: M, 5.00 £, 5.95 £")
  : page("Men", url.endsWith("/1") ? "Lovely wax jacket" : "Cotton");

test("an added item alerts once, and respects size, must say and must not say", async () => {
  const first = await run({}, shop);
  assert.deepEqual(first.alerts.map((f) => f.id), ["1"]);
  assert.equal(first.asked.length, 3); // One search, and the two listings that could fit.
  const again = await run({ state: first.saved.state }, shop);
  assert.equal(again.alerts.length, 0);
  assert.equal(again.asked.length, 1);
});
test("stops at a refusal or an unreadable page, not at no results or a lost connection", async () => {
  assert.ok((await run({}, () => 403)).stopped);
  assert.ok((await run({}, () => "are you human")).stopped);
  assert.ok(!(await run({}, () => 'x\\"total_entries\\":0,')).stopped);
  assert.ok(!(await run({ status: { fails: 9 } }, () => 598)).stopped);
  assert.ok(!(await run({}, () => 502)).stopped);
  assert.ok((await run({ status: { fails: 3 } }, () => 502)).stopped);
});
test("rests overnight and goes easy on mobile data", async () => {
  assert.equal((await run({ now: new Date(2026, 5, 1, 3).getTime() }, shop)).asked.length, 0);
  assert.equal((await run({ metered: true, status: { at: noon - 60000 } }, shop)).asked.length, 0);
  assert.equal((await run({ manual: true, metered: true, status: { at: noon - 60000 } }, shop)).asked.length, 3);
});

test("menswear leaves out women's listings, and electronics are allowed", async () => {
  const items = (labels) => labels.map((l, i) => card(i + 1, `${l}, condition: Very good, 5.00 £, 5.95 £`)).join("");
  const hunt = (kind, sections) => run({ settings: { ...off, added: [{ id: "a", name: "x", words: "x", kind, maxTotal: 20, sizes: [], conditions: ["very good"] }] } },
    (url) => url.includes("/catalog") ? items(["Ladies coat", "Woman's coat", "Coat for men and women", "Plain coat"]) : page(sections, "Nice"));
  assert.deepEqual((await hunt("menswear", "Men")).alerts.map((f) => f.id).sort(), ["3", "4"]);
  assert.equal((await hunt("menswear", "Women")).alerts.length, 0);
  assert.equal((await hunt("electronics", "Electronics")).alerts.length, 2);
  assert.equal((await hunt("electronics", "Men")).alerts.length, 0);
});
test("drops women's finds saved by the first version", async () => {
  const finds = [{ id: "8", title: "Womens jacket", description: "", foundAt: noon }, { id: "9", title: "Jacket", description: "", foundAt: noon }];
  assert.deepEqual((await run({ state: { finds } }, () => 'x\\"total_entries\\":0,')).saved.state.finds.map((f) => f.id), ["9"]);
});

test("the built-in searches use the conditions chosen in the app", async () => {
  const chosen = (conditions) => run({ settings: { items: { ...off.items, "black-leather-bomber": { conditions } } } },
    (url) => url.includes("/catalog") ? card(1, "Black real leather bomber, condition: Very good, size: M, 5.00 £, 5.95 £") : page("Men", "Nice"));
  assert.equal((await chosen(["very good"])).alerts.length, 1);
  assert.equal((await chosen(["new with tags"])).alerts.length, 0);
});
