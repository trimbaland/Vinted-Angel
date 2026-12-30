import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// The app packs these files into one folder, so do the same here.
const dir = mkdtempSync(join(tmpdir(), "app-"));
writeFileSync(join(dir, "package.json"), '{"type":"module"}');
for (const f of ["extension/engine.js", "extension/parse.js", "extension/searches.js", "android/assets/hunt.js", "android/assets/brands.js"]) cpSync(f, join(dir, f.split("/").pop()));
const { check } = await import(join(dir, "hunt.js"));

const card = (id, label) => `<a href="https://www.vinted.co.uk/items/${id}-x"></a><img alt="${label}" data-testid="product-item-id-${id}--image--img" src="https://images1.vinted.net/${id}">`;
const page = (section, text) => `breadcrumbs":[{"title":"${section}" <meta name="description" content="${text}">`;
const noon = new Date(2026, 5, 1, 12).getTime();
const off = { items: { "black-leather-bomber": { on: false }, "black-chelsea-boots": { on: false } } };
const barbour = { ...off, added: [{ id: "a", name: "Barbour", words: "barbour", maxTotal: 20, sizes: ["M"], must: ["wax"], avoid: ["Ripped"], conditions: ["very good"] }] };
async function run(over, answers) {
  const saved = {}, alerts = [], asked = [], notices = [], roundups = [];
  over = { ...over, settings: { roundup: false, ...(over.settings || barbour) } };
  const r = await check({ settings: barbour, state: {}, status: {}, manual: false, metered: false, now: noon, save: (k, v) => { saved[k] = v; }, alert: (f) => alerts.push(f), notice: (n) => notices.push(n), roundup: (l) => roundups.push(l),
    get: async (url) => { asked.push(url); const a = answers(url); return typeof a === "number" ? { code: a, body: "" } : { code: 200, body: a }; }, ...over, state: structuredClone(over.state || {}) });
  return { ...r, saved, alerts, asked, notices, roundups };
}
const shop = (url) => url.includes("/catalog") ? card(1, "Barbour jacket, brand: Barbour, condition: Very good, size: M, 5.00 £, 5.95 £") + card(2, "Barbour ripped, brand: Barbour, condition: Very good, size: M, 5.00 £, 5.95 £")
  + card(3, "Barbour coat, brand: Barbour, condition: Very good, size: XL, 5.00 £, 5.95 £") + card(4, "Barbour top, brand: Barbour, condition: Very good, size: M, 5.00 £, 5.95 £")
  : page("Men", url.endsWith("/1") ? "Lovely wax jacket" : "Cotton");

test("an added item alerts once, and respects size, must say and must not say", async () => {
  const first = await run({}, shop);
  assert.deepEqual(first.alerts.map((f) => f.id), ["1"]);
  assert.equal(first.asked.length, 5); // The daily price look, one search, one page of the sweep, and the two listings that could fit.
  const again = await run({ state: first.saved.state, now: noon + 300000 }, shop);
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
  assert.equal((await run({ manual: true, metered: true, status: { at: noon - 60000 } }, shop)).asked.length, 5);
});

test("menswear leaves out women's listings, and electronics are allowed", async () => {
  const items = (labels) => labels.map((l, i) => card(i + 1, `${l}, condition: Very good, 5.00 £, 5.95 £`)).join("");
  const hunt = (kind, sections) => run({ settings: { ...off, added: [{ id: "a", name: "x", words: "coat", kind, maxTotal: 20, sizes: [], conditions: ["very good"] }] } },
    (url) => url.includes("/catalog") ? items(["Ladies coat", "Woman's coat", "Coat for men and women", "Plain coat"]) : page(sections, "Nice"));
  assert.deepEqual((await hunt("menswear", "Men")).alerts.map((f) => f.id).sort(), ["3", "4"]);
  assert.equal((await hunt("menswear", "Women")).alerts.length, 0);
  assert.equal((await hunt("electronics", "Electronics")).alerts.length, 4);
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

test("uses the material and colour tags, the usual price, and blocked sellers", async () => {
  const jackets = [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60].map((p, i) => card(100 + i, `Leather jacket black, condition: Very good, size: M, ${p}.00 £, ${p}.00 £`)).join("");
  const hunt = (facts, more = {}) => run({ settings: { items: { ...off.items, "black-leather-bomber": {} }, ...more } }, (url) =>
    !url.includes("/catalog") ? `${page("Men", "Nice, no signs of wear and tear")}<b data-testid="profile-username">sam</b>${facts}` : url.includes("price_to") ? card(1, "Leather jacket, condition: Very good, size: M, 14.00 £, 15.00 £") : jackets);
  const good = (await hunt("<i>Material</i><i>Leather</i><i>Colour</i><i>Black</i>")).alerts[0];
  assert.equal(good.off, 75);
  assert.ok(good.steal);
  assert.equal(good.seller, "sam");
  assert.equal((await hunt("<i>Material</i><i>Faux leather</i>")).alerts.length, 0);
  assert.equal((await hunt("<i>Material</i><i>Polyester</i>")).alerts.length, 0);
  assert.equal((await hunt("<i>Colour</i><i>Khaki</i>")).alerts.length, 0);
  assert.equal((await hunt("", { blocked: ["sam"] })).alerts.length, 0);
});

test("an added item must match the words searched for, in the text or Vinted's own category", async () => {
  const hunt = (label, path) => run({ settings: { ...off, added: [{ id: "a", name: "x", words: "barbour jackets", maxTotal: 20, sizes: [], conditions: ["very good"] }] } },
    (url) => url.includes("/catalog") ? card(1, `${label}, condition: Very good, 5.00 £, 5.95 £`) : `breadcrumbs":[{"title":"Men"},{"title":"${path}"}]`);
  assert.equal((await hunt("Bargain, brand: Barbour", "Jackets")).alerts.length, 1);
  assert.equal((await hunt("Barbour top, brand: Barbour", "T-shirts")).alerts.length, 0);
  assert.equal((await hunt("Rain jacket, brand: Next", "Jackets")).alerts.length, 0);
});

test("searching for a brand skips other brands that only mention it", async () => {
  const real = [1, 2, 3, 4, 5].map((i) => card(i, `Barbour jacket, brand: Barbour, condition: Good, 60.00 £, 60.00 £`)).join("");
  const hunt = (brand) => run({ settings: { ...off, added: [{ id: "a", name: "x", words: "barbour jacket", maxTotal: 20, sizes: [], conditions: ["very good", "good"] }] } },
    (url) => url.includes("price_to") ? card(9, `Barbour style jacket, brand: ${brand}, condition: Very good, 5.00 £, 5.95 £`) : url.includes("/catalog") ? real : page("Men", "Nice"));
  assert.equal((await hunt("Next")).alerts.length, 0);
  assert.equal((await hunt("Barbour International")).alerts.length, 1);
});

test("keeps clothes to the chosen brands, and marks listings with no brand", async () => {
  const labels = ["Coat one, brand: Marks & Spencer", "Coat two, brand: Next", "Coat three", "Levis coat four", "Coat five, brand: Levi's"];
  const hunt = async (more, item = {}) => (await run({ settings: { ...off, brands: ["M&S", "levis"], ...more, added: [{ id: "a", name: "x", words: "coat", maxTotal: 20, sizes: [], conditions: ["very good"], ...item }] } },
    (url) => url.includes("/catalog") ? labels.map((l, i) => card(i + 1, `${l}, condition: Very good, 5.00 £, 5.95 £`)).join("") : page(item.kind === "electronics" ? "Electronics" : "Men", "Nice"))).saved.state;
  // Two are shown per check and the rest wait, so look at which were ruled out for good.
  const waiting = (s) => [1, 2, 3, 4, 5].filter((i) => !s.wants.a.seen[i] || s.finds.some((f) => f.id === String(i))).join();
  assert.equal(waiting(await hunt({})), "1,3,4,5");
  assert.equal(waiting(await hunt({ unbranded: false })), "1,4,5");
  assert.equal(waiting(await hunt({}, { anyBrand: true })), "1,2,3,4,5");
  assert.equal(waiting(await hunt({}, { kind: "electronics" })), "1,2,3,4,5");
});

test("a reduced listing is judged again, and the first versions' memory still works", async () => {
  const priced = (p) => (url) => url.includes("/catalog") ? card(1, `Barbour coat, brand: Barbour, condition: Very good, size: M, ${p}.00 £, ${p}.00 £`) : page("Men", "Lovely wax jacket");
  const first = await run({}, priced(18));
  assert.equal(first.alerts.length, 1);
  const same = await run({ state: first.saved.state, now: noon + 6e5 }, priced(18));
  assert.equal(same.alerts.length, 0);
  const cut = await run({ state: same.saved.state, now: noon + 12e5 }, priced(8));
  assert.equal(cut.alerts[0].cut, 18);
  assert.equal(cut.saved.state.finds.length, 1);
  const old = await run({ state: { wants: { a: { seen: { 1: noon }, history: [], told: {} } } } }, priced(8));
  assert.equal(old.alerts.length, 0);
  assert.deepEqual(old.saved.state.wants.a.seen[1], [noon, 8]);
});
test("the sweep walks up through the prices, then rests", async () => {
  const many = (from) => Array.from({ length: 96 }, (_, i) => card(1000 + from * 100 + i, `Hat, brand: X, condition: Good, ${from + 1}.00 £, ${from + 2}.00 £`)).join("");
  let state = {}; const pages = [];
  for (let i = 0; i < 50; i++) {
    const r = await run({ state, now: noon + i * 6e5 }, (url) => many(Number(/price_from=(\d+)/.exec(url)?.[1] || 0)));
    state = r.saved.state; pages.push(...r.asked.filter((u) => u.includes("low_to_high")));
  }
  assert.equal(pages.length, 20);
  assert.ok(pages[19].includes("price_from=19"));
});
test("ordinary finds wait for one evening roundup", async () => {
  const on = { ...barbour, roundup: true }, at = (h) => new Date(2026, 5, 1, h).getTime();
  const day = await run({ settings: on }, shop);
  assert.equal(day.alerts.length, 0);
  assert.equal(day.saved.state.finds[0].pending, true);
  const eve = await run({ settings: on, state: day.saved.state, now: at(19) }, () => 598); // Even with no connection.
  assert.equal(eve.roundups[0].length, 1);
  assert.equal((await run({ settings: on, state: eve.saved.state, now: at(20) }, shop)).roundups.length, 0);
});
test("watches saved listings for price cuts and sales", async () => {
  const saved = [{ id: "7", url: "https://www.vinted.co.uk/items/7", title: "Coat", total: 20 }];
  const item = (price, more = "") => (url) => url.includes("/catalog") ? 'x\\"total_entries\\":0,' : `<meta property="og:title" content="Coat | Vinted"/><button aria-label="£${price} includes Vinted fee">${more}`;
  const go = (state, hours, answer) => run({ saved, state, now: noon + hours * 36e5 }, answer);
  const same = await go({}, 0, item("20.00"));
  assert.equal(same.notices.length, 0);
  const cut = await go(same.saved.state, 3, item("15.00"));
  assert.equal(cut.notices[0].heading, "Price cut: £20.00 to £15.00");
  const soon = await go(cut.saved.state, 4, item("10.00"));
  assert.equal(soon.notices.length, 0); // Too soon to look again.
  const sold = await go(soon.saved.state, 6, item("15.00", '\\"is_closed\\":true'));
  assert.match(sold.notices[0].heading, /^Sold/);
  assert.equal((await go(sold.saved.state, 9, (url) => url.includes("/items/") ? 404 : item("1.00")(url))).notices.length, 0); // Already told.
  assert.match((await go(cut.saved.state, 9, (url) => url.includes("/items/") ? 404 : 'x\\"total_entries\\":0,')).notices[0].heading, /No longer/);
});

test("an old steal waits for the roundup, a new one doesn't", async () => {
  const hunt = (uploaded) => run({ settings: { items: { ...off.items, "black-leather-bomber": {} }, roundup: true } }, (url) =>
    url.includes("/catalog") ? card(1, "Leather jacket, condition: Very good, size: M, 5.00 £, 5.95 £") : `${page("Men", "Nice")}<i>Material</i><i>Leather</i><i>Uploaded</i><i>${uploaded}</i>`);
  assert.equal((await hunt("3 minutes ago")).alerts.length, 1);
  const old = await hunt("a year ago");
  assert.equal(old.alerts.length, 0);
  assert.equal(old.saved.state.finds.length, 1);
});
