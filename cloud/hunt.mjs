// One look, no browser needed: reads the searches, opens the few promising new listings, prints the finds.
// Usage: node cloud/hunt.mjs state.json
// Stops at the first refusal or human check, and never tries to get around one.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { BOMBER, judge, sameAs, sellerQuestion } from "../extension/engine.js";
import { cardsFromHtml, detailsFromHtml, parseCard } from "../extension/parse.js";
import { DEFAULT_SEARCHES } from "../extension/searches.js";
import { execFileSync } from "node:child_process";

const file = process.argv[2], MOST_OPENED = 8, KEEP = 60 * 86400000, now = Date.now();
const state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { seen: {}, history: [], told: {} };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const stop = (why) => { console.log(JSON.stringify({ stopped: why })); process.exit(2); };

function get(url) {
  // curl, because it already uses whatever proxy the machine is set up with.
  const out = execFileSync("curl", ["-sL", "--compressed", "-m", "30", "-w", "\n%{http_code}", url], { maxBuffer: 5e7, encoding: "utf8" });
  const cut = out.lastIndexOf("\n");
  return { code: out.slice(cut + 1), body: out.slice(0, cut) };
}

const listings = new Map();
for (const url of DEFAULT_SEARCHES) {
  const { code, body } = get(url);
  if (code !== "200") stop(`Vinted answered ${code} to a search`);
  const read = cardsFromHtml(body).map(parseCard).filter((l) => l?.total > 0);
  if (!read.length) stop("The search page had no readable listings: a human check, or a new layout");
  for (const l of read) listings.set(l.id, l);
  await pause(3000);
}

const fresh = [...listings.values()].filter((l) => !state.seen[l.id]);
const promising = [], titles = new Set();
for (const l of fresh) {
  const r = judge(l, BOMBER, state.history, now);
  if (r.verdict !== "skip") {
    const key = sameAs(l), before = state.told[key];
    if (!(before <= l.total) && !titles.has(key)) { titles.add(key); promising.push({ l, r }); }
  }
}
promising.sort((a, b) => b.r.score - a.r.score);
const opening = promising.slice(0, MOST_OPENED), left = new Set(promising.slice(MOST_OPENED).map((p) => p.l.id));
const finds = [], ruledOut = [];
for (const { l } of opening) {
  const { code, body } = get(l.url);
  if (code === "404" || code === "410") continue; // Already sold or removed.
  if (code !== "200") stop(`Vinted answered ${code} to a listing`);
  const d = detailsFromHtml(body);
  const full = { ...l, description: `${d.description} ${d.colour}` };
  const r = judge(full, BOMBER, state.history, now);
  if (r.verdict === "skip") ruledOut.push({ url: l.url, title: l.title, why: r.reasons[0] });
  else {
    finds.push({ ...full, uploaded: d.uploaded, photos: d.photos, ...r, question: sellerQuestion(r.ask) });
    state.told[sameAs(l)] = l.total;
  }
  await pause(3000);
}

for (const l of fresh) {
  if (left.has(l.id)) continue; // Not opened yet, so it stays new for the next look.
  state.seen[l.id] = now;
  if (judge(l, BOMBER, [], now).verdict !== "skip") state.history.push({ total: l.total, seenAt: now });
}
state.seen = Object.fromEntries(Object.entries(state.seen).filter(([, t]) => now - t < KEEP));
state.history = state.history.filter((h) => now - h.seenAt < KEEP);
writeFileSync(file, JSON.stringify(state));
finds.sort((a, b) => b.score - a.score);
console.log(JSON.stringify({ looked: listings.size, fresh: fresh.length, waiting: left.size, finds, ruledOut }, null, 1));
