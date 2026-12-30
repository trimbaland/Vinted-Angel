// One check: reads the searches, opens promising new listings, and reports the best. No Claude involved.
// Stops for good at the first refusal or human check, and never tries to get around one.
import { judge, norm, sameAs, sellerQuestion, WANTS, WOMENS } from "./engine.js";
import { cardsFromHtml, detailsFromHtml, parseCard } from "./parse.js";
import { isStyleSearch, searchLinks } from "./searches.js";

const DAY = 86400000, KEEP_SEEN = 21 * DAY, KEEP_PRICES = 60 * DAY, KEEP_FINDS = 14 * DAY;
const MOST_OPENED = 5, MOST_SHOWN = 2, WORTH_A_LOOK = 45, MOST_FINDS = 80, TROUBLE_LIMIT = 4;
const words = (list) => (list || []).map((w) => norm(w).trim()).filter(Boolean);

/** What an added item can be. The section is the first part of a listing's own category, checked when it is opened. */
export const KINDS = {
  menswear: { label: "Menswear", category: 5, section: "Men", reject: { "a women's listing": WOMENS, "a kids' listing": ["kids", "boys"] } },
  electronics: { label: "Electronics", category: 2994, section: "Electronics", reject: { "not working": ["faulty", "broken", "spares", "spares or repair", "for parts", "parts only", "not working", "doesn t work", "does not work", "won t turn on", "needs repair", "cracked"] } },
  anything: { label: "Anything", reject: {} },
};
const kindOf = (s) => KINDS[s.kind] || KINDS.menswear;

/** The items to hunt: the two built-in ones with any changes made in the app, then the ones added in the app. */
export function wants(settings = {}) {
  const builtIn = WANTS.map((w) => {
    const s = settings.items?.[w.id] || {}, maxTotal = s.maxTotal || w.maxTotal;
    return { ...w, on: s.on !== false, rev: s.rev || 0, maxTotal, stealTotal: Math.min(w.stealTotal, maxTotal / 2), sizes: s.sizes || w.sizes, conditions: s.conditions || w.conditions, nearSizes: s.sizes && String(s.sizes) !== String(w.sizes) ? [] : w.nearSizes, section: "Men" };
  });
  const added = (settings.added || []).map((s) => ({
    ...s, on: s.on !== false, rev: s.rev || 0, base: 45, section: kindOf(s).section, stealTotal: s.maxTotal / 2,
    searches: [{ words: s.words, category: kindOf(s).category }],
    want: {}, reject: { ...kindOf(s).reject, "on your avoid list": words(s.avoid) }, must: words(s.must),
  }));
  return [...builtIn, ...added];
}

class Refused extends Error {}
class Trouble extends Error {}

export async function check({ settings, state, status, manual, metered, get, save, alert, now = Date.now() }) {
  const hour = new Date(now).getHours();
  if (!manual) {
    if (settings.quiet !== false && hour < 7) return { finds: [] };
    // Each search page is about half a megabyte, so go easy on a mobile allowance.
    if (metered && settings.mobile === false) return { finds: [] };
    if (metered && now - (status.at || 0) < 55 * 60000) return { finds: [] };
  }
  const read = async (url, { missingIsFine } = {}) => {
    const { code, body } = await get(url);
    if (code === 200) return body;
    if (missingIsFine && (code === 404 || code === 410)) return null;
    if (code >= 500) throw new Trouble(code === 598 ? "No connection to Vinted" : `Vinted had a problem (${code})`);
    throw new Refused(`Vinted refused a page (${code}). Checking is off. If you turn it back on and this repeats, leave it off.`);
  };

  state.wants ||= {}; state.finds ||= [];
  // Finds saved before the section was recorded were all meant to be menswear.
  state.finds = state.finds.filter((f) => f.section !== undefined || !WOMENS.some((w) => norm(`${f.title} ${f.description}`).includes(` ${w} `)));
  state.turn = (state.turn || 0) + 1;
  const list = wants(settings).filter((w) => w.on), finds = [];
  let stopped = "", problem = "", looked = 0;
  try {
    for (const want of list) {
      const result = await hunt(want, state, read, now);
      looked += result.looked;
      for (const f of result.finds) { state.finds.unshift(f); finds.push(f); }
      state.finds = state.finds.filter((f) => now - f.foundAt < KEEP_FINDS).slice(0, MOST_FINDS);
      save("state", state); // After each item, so a stop later loses nothing.
      result.finds.forEach(alert);
    }
  } catch (e) {
    if (e instanceof Trouble) problem = e.message;
    else if (e instanceof Refused) stopped = e.message;
    else { problem = "Something in the app went wrong"; console.error(e); }
  }
  // A dropped connection is normal on a phone, but trouble every time is a reason to stop.
  const fails = problem && !problem.startsWith("No connection") ? (status.fails || 0) + 1 : 0;
  if (fails >= TROUBLE_LIMIT) stopped = `${problem}, ${fails} times in a row. Checking is off.`;
  save("status", { at: now, looked, found: finds.length, problem: stopped || problem, stopped: !!stopped, fails });
  return { finds, stopped };
}

async function hunt(want, state, read, now) {
  let mine = state.wants[want.id] ||= { seen: {}, history: [], told: {} };
  if ((mine.rev || 0) !== want.rev) { mine.seen = {}; mine.rev = want.rev; } // Changed in the app, so look at everything again.
  const listings = new Map();
  // The first search every time, and the others in turn, to keep the number of pages down.
  const links = searchLinks(want), others = links.slice(1);
  for (const url of [links[0], ...(others.length ? [others[state.turn % others.length]] : [])]) {
    const body = await read(url), cards = cardsFromHtml(body).map(parseCard).filter((l) => l?.total > 0);
    if (!cards.length && !/total_entries\\?":0\b/.test(body)) throw new Refused("Vinted showed a page I can't read: a human check, or a new layout. Checking is off.");
    for (const l of cards) listings.set(l.id, { ...l, inCategory: listings.get(l.id)?.inCategory || isStyleSearch(url) });
  }

  const fresh = [...listings.values()].filter((l) => !mine.seen[l.id]), promising = [], titles = new Set();
  for (const l of fresh) {
    const r = judge(l, want, mine.history, now), key = sameAs(l);
    if (r.verdict === "skip" || mine.told[key]?.total <= l.total || titles.has(key)) continue;
    titles.add(key); promising.push({ l, r });
  }
  promising.sort((a, b) => b.r.score - a.r.score);
  const waiting = new Set(promising.slice(MOST_OPENED).map((p) => p.l.id));
  const finds = [];
  for (const { l } of promising.slice(0, MOST_OPENED)) {
    const body = await read(l.url, { missingIsFine: true });
    if (body === null) continue; // Already sold or removed.
    const d = detailsFromHtml(body);
    if (!d.section && !d.photos.length) continue; // Not a listing page after all.
    if (want.section && d.section !== want.section) continue; // Such as clothes listed under Women or Kids.
    const full = { ...l, description: `${d.description} ${d.colour}` };
    const text = norm(`${l.title} ${l.brand} ${full.description}`);
    if (want.must?.some((w) => !text.includes(` ${w} `))) continue;
    const r = judge(full, want, mine.history, now);
    if (r.verdict === "skip" || r.score < WORTH_A_LOOK) continue;
    finds.push({
      id: l.id, url: l.url, title: l.title, brand: l.brand, size: l.size, condition: l.condition, total: l.total, photo: l.photo,
      photos: d.photos.slice(0, 20), description: d.description.slice(0, 600), uploaded: d.uploaded, wantName: want.name, section: want.section || "", foundAt: now,
      score: r.score, reasons: r.reasons, question: r.ask.length ? sellerQuestion(r.ask) : "",
    });
  }
  finds.sort((a, b) => b.score - a.score);
  for (const f of finds.splice(MOST_SHOWN)) waiting.add(f.id); // These wait for the next check.

  for (const l of fresh) {
    if (waiting.has(l.id)) continue;
    mine.seen[l.id] = now;
    if (judge(l, want, [], now).verdict !== "skip") mine.history.push({ total: l.total, seenAt: now });
  }
  for (const f of finds) mine.told[sameAs(f)] = { total: f.total, at: now };
  const recent = (o, time, keep) => Object.fromEntries(Object.entries(o).filter(([, v]) => now - time(v) < keep));
  mine.seen = recent(mine.seen, (t) => t, KEEP_SEEN);
  mine.told = recent(mine.told, (t) => t.at, KEEP_PRICES);
  mine.history = mine.history.filter((h) => now - h.seenAt < KEEP_PRICES).slice(-3000);
  return { finds, looked: listings.size };
}
