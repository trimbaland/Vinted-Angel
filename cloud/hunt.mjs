// One look, no browser needed: reads the searches, opens promising new listings, and prints a short summary
// with one photo sheet per find. Everything here is free to run. Only what it prints and the sheets cost Claude
// credit to read, so it shows at most 2 finds per item wanted and prints NOTHING when there are none.
// Usage: node cloud/hunt.mjs state.json [folder for photo sheets]
// Stops at the first refusal or human check, and never tries to get around one.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { judge, sameAs, sellerQuestion, WANTS } from "../extension/engine.js";
import { cardsFromHtml, detailsFromHtml, parseCard } from "../extension/parse.js";
import { isStyleSearch, searchLinks } from "../extension/searches.js";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const file = process.argv[2], MOST_OPENED = 8, MOST_SHOWN = 2, WORTH_A_LOOK = 45, KEEP = 60 * 86400000, now = Date.now();
let saved = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
if (saved.seen) saved = { [WANTS[0].id]: saved }; // The first version only hunted one item.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const stop = (why) => { console.log(`STOPPED: ${why}`); process.exit(2); };

function get(url) {
  // curl, because it already uses whatever proxy the machine is set up with.
  const out = execFileSync("curl", ["-gsL", "--compressed", "-m", "30", "-w", "\n%{http_code}", url], { maxBuffer: 5e7, encoding: "utf8" });
  const cut = out.lastIndexOf("\n");
  return { code: out.slice(cut + 1), body: out.slice(0, cut) };
}

async function hunt(want) {
  const state = (saved[want.id] ||= { seen: {}, history: [], told: {} });
  const listings = new Map();
  for (const url of searchLinks(want)) {
    const { code, body } = get(url);
    if (code !== "200") stop(`Vinted answered ${code} to a search`);
    const read = cardsFromHtml(body).map(parseCard).filter((l) => l?.total > 0);
    if (!read.length) stop("The search page had no readable listings: a human check, or a new layout");
    for (const l of read) listings.set(l.id, { ...l, inCategory: listings.get(l.id)?.inCategory || isStyleSearch(url) });
    await pause(3000);
}

  const fresh = [...listings.values()].filter((l) => !state.seen[l.id]);
  const promising = [], titles = new Set();
  for (const l of fresh) {
    const r = judge(l, want, state.history, now);
    if (r.verdict !== "skip") {
      const key = sameAs(l), before = state.told[key];
      if (!(before <= l.total) && !titles.has(key)) { titles.add(key); promising.push({ l, r }); }
    }
}
  promising.sort((a, b) => b.r.score - a.r.score);
  const opening = promising.slice(0, MOST_OPENED), left = new Set(promising.slice(MOST_OPENED).map((p) => p.l.id));
  const finds = [];
  for (const { l } of opening) {
    const { code, body } = get(l.url);
    if (code === "404" || code === "410") continue; // Already sold or removed.
    if (code !== "200") stop(`Vinted answered ${code} to a listing`);
    const d = detailsFromHtml(body);
    if (d.section && d.section !== "Men") continue; // Listed under Women or Kids.
    const full = { ...l, description: `${d.description} ${d.colour}` };
    const r = judge(full, want, state.history, now);
    if (r.verdict !== "skip" && r.score >= WORTH_A_LOOK) finds.push({ ...full, uploaded: d.uploaded, photos: d.photos, ...r, question: sellerQuestion(r.ask) });
    await pause(3000);
}

  finds.sort((a, b) => b.score - a.score);
  for (const f of finds.splice(MOST_SHOWN)) left.add(f.id); // These wait for the next look.

  for (const l of fresh) {
    if (left.has(l.id)) continue; // Still new next time.
    state.seen[l.id] = now;
    if (judge(l, want, [], now).verdict !== "skip") state.history.push({ total: l.total, seenAt: now });
}
  for (const f of finds) state.told[sameAs(f)] = f.total;
  state.seen = Object.fromEntries(Object.entries(state.seen).filter(([, t]) => now - t < KEEP));
  state.history = state.history.filter((h) => now - h.seenAt < KEEP);
  return finds;
}

/** Up to 9 photos on one small image, which is far cheaper to look at than 9 images. */
function photoSheet(f) {
  const dir = mkdtempSync(join(process.argv[3] || tmpdir(), "find-"));
  const files = f.photos.slice(0, 9).map((url, i) => {
    const out = join(dir, `${i}.webp`);
    execFileSync("curl", ["-sf", "-m", "20", "-o", out, url]);
    return out;
  });
  const sheet = join(dir, "sheet.jpg");
  execFileSync("montage", [...files, "-tile", "3x", "-geometry", "300x400+3+3", "-quality", "80", sheet]);
  return sheet;
}

let shown = 0;
for (const want of WANTS) {
  for (const f of await hunt(want)) {
    shown++;
    let sheet;
    try { sheet = photoSheet(f); } catch { sheet = "photos could not be loaded"; }
    console.log([`[${want.name}] £${f.total.toFixed(2)} | ${f.title.slice(0, 80)} | ${f.brand || "no brand"} | ${f.size || "no size"} | ${f.condition} | listed ${f.uploaded}`,
      f.url, `Photos: ${sheet}`, `Seller says: ${f.description.replace(/\s+/g, " ").slice(0, 300)}`, f.reasons[0], ...(f.ask.length ? [`Ask: ${f.question}`] : []), ""].join("\n"));
  }
  writeFileSync(file, JSON.stringify(saved)); // After each item, so a stop later loses nothing.
}
if (!shown) console.log("NOTHING");
