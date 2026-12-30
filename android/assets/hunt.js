// One check: reads the searches, opens promising new listings, and reports the best. No Claude involved.
// Stops for good at the first refusal or human check, and never tries to get around one.
import { brandKind, DAMAGE, judge, norm, sameAs, sellerQuestion, WANTS, WOMENS } from "./engine.js";
import { brandFit, searchName } from "./brands.js";
import { cardsFromHtml, detailsFromHtml, parseCard } from "./parse.js";
import { isStyleSearch, searchLinks } from "./searches.js";

const DAY = 86400000, KEEP_SEEN = 21 * DAY, KEEP_PRICES = 60 * DAY, KEEP_FINDS = 14 * DAY;
const MOST_OPENED = 5, MOST_SHOWN = 2, WORTH_A_LOOK = 45, MOST_FINDS = 80, TROUBLE_LIMIT = 4;
const words = (list) => (list || []).map((w) => norm(w).trim()).filter(Boolean);

/** What an added item can be. The section is the first part of a listing's own category, checked when it is opened. */
export const KINDS = {
  menswear: { label: "Menswear", category: 5, section: "Men", reject: { "a women's listing": WOMENS, "a kids' listing": ["kids", "boys"], "damaged": DAMAGE } },
  electronics: { label: "Electronics", category: 2994, section: "Electronics", reject: { "not working": ["faulty", "broken", "spares", "spares or repair", "for parts", "parts only", "not working", "doesn t work", "does not work", "won t turn on", "needs repair", "cracked"] } },
  anything: { label: "Anything", reject: {} },
};
const kindOf = (s) => KINDS[s.kind] || KINDS.menswear;

/** The items to hunt: the two built-in ones with any changes made in the app, then the ones added in the app. */
export function wants(settings = {}) {
  const brands = settings.brands || [];
  // Only clothes and shoes are kept to the chosen brands. Each brand also gets its own search, which finds listings titled with little else.
  const branded = (w, s) => {
    if (!brands.length || w.section !== "Men" || s.anyBrand) return { ...w, anyBrand: !!s.anyBrand };
    const [first] = w.searches, extra = w.words ? ` ${w.words}` : "";
    return { ...w, brands, unbranded: settings.unbranded !== false, rev: `${w.rev} ${brands.join()} ${settings.unbranded !== false}`,
      searches: [first, ...w.searches.slice(1).filter((x) => x.category === 5), ...brands.map((b) => ({ words: searchName(b) + extra, category: first.category }))] };
  };
  const builtIn = WANTS.map((w) => {
    const s = settings.items?.[w.id] || {}, maxTotal = s.maxTotal || w.maxTotal;
    return branded({ ...w, on: s.on !== false, rev: s.rev || 0, maxTotal, stealTotal: Math.min(w.stealTotal, maxTotal / 2), sizes: s.sizes || w.sizes, conditions: s.conditions || w.conditions, nearSizes: s.sizes && String(s.sizes) !== String(w.sizes) ? [] : w.nearSizes, section: "Men" }, s);
  });
  const added = (settings.added || []).map((s) => branded({
    ...s, on: s.on !== false, rev: s.rev || 0, base: 45, section: kindOf(s).section, stealTotal: s.maxTotal / 2,
    searches: [{ words: s.words, category: kindOf(s).category }],
    want: {}, reject: { ...kindOf(s).reject, "on your avoid list": words(s.avoid) }, must: words(s.must), mustMatch: words(s.words.split(/\s+/)),
  }, s));
  return [...builtIn, ...added];
}

class Refused extends Error {}
class Trouble extends Error {}

export async function check({ settings, state, status, manual, metered, get, save, alert, now = Date.now() }) {
  const hour = new Date(now).getHours();
  if (!manual) {
    if (now - (status.at || 0) < (settings.every || 10) * 60000 - 45000) return { finds: [] }; // Woken twice in a row.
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
      const result = await hunt(want, state, read, now, new Set(settings.blocked));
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

/** Whether every word is there, forgiving a plural on either side. */
const says = (text, list) => (list || []).every((w) => text.includes(` ${w} `) || text.includes(` ${w}s `) || (w.length > 3 && w.endsWith("s") && text.includes(` ${w.slice(0, -1)} `)));
const middle = (sorted) => sorted[Math.floor(sorted.length / 2)];

/** What similar items usually go for, at any price and size. Asked once a day, since it moves slowly. */
async function market(want, mine, read, now) {
  if (now - (mine.market?.at || 0) < DAY) return;
  const any = { ...want, maxTotal: 1e5, sizes: [], nearSizes: [] };
  const cards = cardsFromHtml(await read(searchLinks({ ...want, maxTotal: 0 })[0])).map(parseCard);
  // Vinted pads its results with loosely related things, which would make the usual price meaningless.
  const alike = cards.filter((l) => l?.total > 0 && says(norm(`${l.title} ${l.brand}`), want.mustMatch) && judge(l, any).fits).sort((a, b) => a.total - b.total);
  const brands = {};
  for (const l of alike) if (l.brand) (brands[norm(l.brand)] ||= []).push(l.total);
  mine.market = {
    at: now, count: alike.length, typical: middle(alike)?.total,
    brands: Object.fromEntries(Object.entries(brands).filter(([, p]) => p.length >= 5).map(([b, p]) => [b, middle(p)])),
  };
}

/** The usual price for this brand, or for all similar items when the brand is not one that would sell for less anyway. */
function usual(l, want, m) {
  const same = m?.brands?.[norm(l.brand)];
  if (same) return { price: same, of: l.brand };
  const kind = brandKind(l, want);
  if (!(m?.count >= 12) || kind === "doubtful" || (want.brandMatters && kind === "unknown")) return null;
  return { price: m.typical, of: "similar" };
}
const tagClash = (tag, wanted) => tag && wanted && (!tag.includes(wanted) || /faux|imitation|artificial/.test(tag));

async function hunt(want, state, read, now, blocked) {
  let mine = state.wants[want.id] ||= { seen: {}, history: [], told: {} };
  if ((mine.rev || 0) !== want.rev) { mine.seen = {}; mine.rev = want.rev; mine.market = null; }
  await market(want, mine, read, now); // Changed in the app, so look at everything again.
  const listings = new Map();
  // The first search every time, and the others in turn, to keep the number of pages down.
  const links = searchLinks(want), others = links.slice(1);
  for (const url of [links[0], ...(others.length ? [others[state.turn % others.length]] : [])]) {
    const body = await read(url), cards = cardsFromHtml(body).map(parseCard).filter((l) => l?.total > 0);
    if (!cards.length && !/total_entries\\?":0\b/.test(body)) throw new Refused("Vinted showed a page I can't read: a human check, or a new layout. Checking is off.");
    for (const l of cards) listings.set(l.id, { ...l, inCategory: listings.get(l.id)?.inCategory || isStyleSearch(url) });
  }

  const fresh = [...listings.values()].filter((l) => !mine.seen[l.id]), promising = [], titles = new Set();
  // Searching for a brand by name counts as choosing it.
  const named = (want.mustMatch || []).filter((w) => Object.keys(mine.market.brands).some((b) => b.includes(` ${w} `)));
  const fit = (l) => !want.brands || named.some((w) => norm(l.brand).includes(` ${w} `)) ? "yes" : brandFit(l, want.brands);
  /** The same item, with this listing's brand treated as a good one when it was chosen. */
  const forBrand = (l) => want.brands && fit(l) === "yes" ? { ...want, doubtfulBrands: [], goodBrands: [norm(l.brand || l.title).trim()], brandNote: "One of your brands" } : want;
  for (const l of fresh) {
    if (fit(l) === "other" || (fit(l) === "unstated" && !want.unbranded)) continue;
    const r = judge(l, forBrand(l), mine.history, now), key = sameAs(l);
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
    if (blocked.has(d.seller)) continue;
    if (tagClash(d.material, want.tags?.material) || tagClash(d.colour, want.tags?.colour)) continue;
    const full = { ...l, description: `${d.description} ${d.colour} ${d.material}` };
    const text = norm(`${l.title} ${l.brand} ${full.description} ${d.path.join(" ")}`);
    // Searching for a brand means that brand, not "Barbour style" from another one.
    if (l.brand && named.length && !named.some((w) => norm(l.brand).includes(` ${w} `))) continue;
    if (!says(text, want.must) || !says(text, want.mustMatch)) continue;
    const w = forBrand(l), r = judge(full, w, mine.history, now);
    if (r.verdict === "skip" || r.score < WORTH_A_LOOK) continue;
    const typical = usual(l, w, mine.market), off = typical && l.total < typical.price ? Math.round(100 * (1 - l.total / typical.price)) : 0;
    const kind = brandKind(l, w), sound = !want.tags || (kind !== "doubtful" && !(want.brandMatters && kind === "unknown") && text.includes(` ${want.tags.material} `));
    if (off >= 20) { r.score = Math.min(100, r.score + Math.round(off / 3)); r.reasons.unshift(`${off}% below the usual £${typical.price.toFixed(2)} asked for ${typical.of}`); }
    if (fit(l) === "unstated") r.reasons.unshift("Brand not stated, so check the label");
    if (want.tags && d.material) r.reasons.push(`Material tag says ${d.material}`);
    finds.push({
      seller: d.seller, steal: sound && (off >= 50 || (off >= 30 && l.total <= want.stealTotal) || !!r.price?.lowest),
      id: l.id, url: l.url, title: l.title, brand: l.brand, size: l.size, condition: l.condition, total: l.total, photo: l.photo,
      photos: d.photos.slice(0, 20), description: d.description.slice(0, 600), uploaded: d.uploaded, wantName: want.name, noBrand: fit(l) === "unstated", section: want.section || "", foundAt: now,
      score: r.score, off, reasons: r.reasons, question: r.ask.length ? sellerQuestion(r.ask) : "",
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
