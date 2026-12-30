// Decides whether a listing is worth interrupting you for. No browser or network code in here.
//
// The main rule: missing information is never held against a listing. Only text that
// contradicts what you want rules it out. What is missing becomes a question to ask the seller.

const DAY = 86400000;
export const norm = (s) => ` ${(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9£%/&.]+/g, " ")} `;
const has = (text, words) => words.find((w) => text.includes(` ${w} `));

// Sellers sometimes file women's clothes under Men, so the words matter as well as the category.
export const WOMENS = ["women", "womens", "women s", "woman", "womans", "woman s", "ladies", "ladies s", "lady", "ladys", "lady s", "female", "females", "wmns", "girls", "girl", "girl s"];

export const DAMAGE = ["peeling", "cracked", "cracking", "ripped", "rips", "rip", "torn", "tears", "tear", "scuffed", "stained", "holes", "faulty", "damaged", "broken", "doesn t work", "needs repair", "hole", "stain", "stains", "flaking", "discoloured", "discolouration", "broken zip", "zip broken", "missing button", "missing buttons"];

export const BOMBER = {
  id: "black-leather-bomber",
  name: "Black leather bomber",
  // Two nets: a precise one, and a broad one for sellers who only typed "leather jacket".
  searches: [{ words: "leather", category: 1223 /* Men > Jackets > Bomber */ }, { words: "leather jacket", category: 5 /* Men */ }],
  styleName: "bomber",
  tags: { material: "leather", colour: "black" }, // What Vinted's own fields must say, when the seller filled them in.
  measure: "what are the pit-to-pit and back length measurements",
  // Item price plus Buyer Protection. Postage is not shown in search results.
  maxTotal: 20,
  stealTotal: 8,
  sizes: ["M"], // Empty means any size, and the alert says so.
  nearSizes: ["L", "42"], // A 42 chest is an L in some brands. Kept, but flagged to measure.
  // Laid flat, in cm. Estimates for a 42 chest, short, fitted. Checked only when the seller writes them down.
  fit: { chest: [51, 59], length: [58, 73] },
  conditions: ["new with tags", "new without tags", "very good"],
  want: {
    material: ["real leather", "genuine leather", "100% leather", "lambskin", "sheepskin", "cowhide", "nappa", "lamb leather", "leather"],
    style: ["bomber", "flight jacket", "blouson", "a2", "a 2", "ma1", "ma 1"],
    colour: ["black"],
  },
  strongMaterial: ["real leather", "genuine leather", "100% leather", "lambskin", "sheepskin", "cowhide", "nappa", "lamb leather"],
  reject: {
    "not real leather": ["faux", "fake", "pu", "pleather", "vegan", "leatherette", "imitation", "synthetic", "polyurethane", "leather look", "leather effect", "leather style", "eco leather", "bonded leather"],
    "wrong colour": ["brown", "tan", "navy", "blue", "red", "green", "burgundy", "beige", "cream", "white", "grey"],
    "wrong cut": ["longer cut", "cropped", "crop", "longline", "trench", "coat", "gilet", "waistcoat", "blazer"],
    "not a men's jacket": [...WOMENS, "boys", "kids", "trousers", "shoes", "boots", "bag", "gloves"],
    // This reseller floods both searches with roomy jackets, and some hide holes. Not worth the credit to look at.
    "bulk reseller": ["over 100 new leather jackets listed everyday"],
    "brown, not black": ["dark brown", "chocolate"], // Applies even when the colour tag also lists black.
    "damaged": DAMAGE,
  },
  // Mostly sell synthetic "leather". Not a rejection, because each has sold real leather too.
  doubtfulBrands: ["boohoo", "boohooman", "shein", "h&m", "zara", "primark", "asos", "bershka", "pull&bear", "new look", "river island", "topman"],
};

export const CHELSEA_BOOTS = {
  id: "black-chelsea-boots",
  name: "Black leather Chelsea boots",
  searches: [{ words: "leather", category: 2661 /* Men > Boots > Chelsea and slip-on */ }, ...["marks spencer", "dr martens", "clarks"].map((words) => ({ words, category: 2661 }))],
  styleName: "Chelsea boot",
  tags: BOMBER.tags,
  measure: "have they been worn, are there any creases, and how thick is the sole",
  maxTotal: 20,
  stealTotal: 10,
  sizes: ["7"],
  nearSizes: [],
  conditions: ["new with tags", "new without tags", "very good"],
  want: {
    material: BOMBER.want.material,
    style: ["chelsea", "chelseas", "dealer boots", "dealer boot"],
    colour: ["black"],
  },
  strongMaterial: ["real leather", "genuine leather", "100% leather", "full grain", "leather uppers", "leather upper", "calf leather", "calfskin"],
  reject: {
    "not real leather": BOMBER.reject["not real leather"],
    "not smooth leather": ["suede", "nubuck", "patent", "rubber", "wellies", "wellington"],
    "wrong colour": BOMBER.reject["wrong colour"],
    "not men's": [...WOMENS, "boys", "kids", "junior"],
    "brown, not black": BOMBER.reject["brown, not black"],
    "work boots": ["steel toe", "safety"],
    "damaged": [...BOMBER.reject.damaged, "worn out", "split", "sole coming"],
    "not like new": ["crease", "creases", "creased", "creasing", "scuffs", "scuff", "well worn", "worn a few times", "worn a handful of times", "signs of wear", "wear and tear"],
  },
  doubtfulBrands: [...BOMBER.doubtfulBrands, "next", "burton", "george", "f&f", "matalan", "everything 5 pounds"],
  goodBrands: ["marks & spencer", "m&s", "m&s collection", "autograph", "clarks", "loake", "barker", "grenson", "church s", "cheaney", "crockett & jones", "r.m. williams", "r.m.williams", "rm williams", "tricker s", "trickers", "sanders", "solovair", "oliver sweeney", "russell & bromley", "jones bootmaker", "john white", "hudson", "h by hudson", "dr. martens", "dr martens", "doc martens", "blundstone", "timberland", "red wing", "ecco", "charles tyrwhitt"],
  brandMatters: true, // Unknown brands need to be new, or otherwise strong, to be shown.
  bonus: { words: ["chunky", "thick sole", "thick soles", "chunky sole", "lug sole", "commando", "commando sole", "cleated", "platform", "bouncing soles", "air wair", "airwair"], why: "Mentions a thicker sole" },
};

export const WANTS = [BOMBER, CHELSEA_BOOTS];

// "not faux leather" is a claim of real leather, so drop negated phrases before looking for bad words.
// "Fits men and women" is not a women's listing either.
const W = "(?:women|womens|women s|woman|ladies|female|girls)", M = "(?:men|mens|men s|man|male|gents|boys)", AND = "(?:and|or|&)";
const EITHER = new RegExp(` (?:${M} ${AND} ${W}|${W} ${AND} ${M})(?= )`, "g");
// "No signs of wear and tear" is good news, so don't trip over the "tear".
const WEAR = / (?:no|without|any|minimal) (?:visible |obvious |real )?(?:signs? of )?(?:wear(?: (?:and|&) tear)?|use)(?= )/g;
const dropNegated = (t) => t.replace(EITHER, " ").replace(WEAR, " ").replace(/ (?:(?:no|without|any) (?:(?:rips|rip|tears|creases|creasing|scuffs|holes|hole|stains|stain|damage|marks|flaws|peeling|cracking|major|visible|obvious)(?: (?:or|and) | )?)+|(?:not|no|isn t|never) (?:a )?(?:faux|fake|pu|imitation|synthetic|cropped|peeling|cracked|cracking|ripped|torn|damaged|faulty|broken|stained|scuffed))(?= )/g, " ");

function sizeMatches(size, wanted) {
  const tokens = norm(size).trim().split(/[ /]+/);
  return wanted.some((w) => tokens.includes(w.toLowerCase()));
}

/** Reads "Pit to pit: 54 cm" or "length 27 inches" and returns cm. */
export function measurements(text = "") {
  const read = (label) => {
    const m = new RegExp(`(?:${label})[^\\d]{0,20}(\\d{2,3}(?:\\.\\d+)?)\\s*(cm|inch|inches|in\\b|")?`, "i").exec(text);
    if (!m) return undefined;
    const n = Number(m[1]), inches = m[2] ? !/cm/i.test(m[2]) : n < 40;
    return Math.round(inches ? n * 2.54 : n);
  };
  return { chest: read("pit\\s*-?\\s*to\\s*-?\\s*pit|p2p|ptp"), length: read("shoulder\\s*to\\s*hem|back\\s*length|(?<!sleeve )(?<!arm )\\blength") };
}

/** Compares a price with everything similar seen in the last `days` days. */
export function priceContext(total, history, now, days = 60) {
  const prices = history.filter((h) => now - h.seenAt <= days * DAY).map((h) => h.total).sort((a, b) => a - b);
  if (prices.length < 20) return { ready: false, count: prices.length };
  const cheaper = prices.filter((p) => p < total).length;
  const oldest = Math.min(...history.filter((h) => now - h.seenAt <= days * DAY).map((h) => h.seenAt));
  return {
    ready: true,
    count: prices.length,
    median: prices[Math.floor(prices.length / 2)],
    cheaperShare: cheaper / prices.length,
    lowest: cheaper === 0,
    daysCovered: Math.max(1, Math.round((now - oldest) / DAY)),
  };
}

/**
 * listing: { id, title, brand, size, condition, price, total, description? }
 * returns: { fits (nothing rules it out, whatever the score), verdict: "alert" | "maybe" | "skip", score, reasons, ask, price }
 */
export function judge(listing, want, history = [], now = Date.now()) {
  const skip = (why) => ({ verdict: "skip", score: 0, reasons: [why], ask: [] });
  const text = dropNegated(norm(`${listing.title} ${listing.description || ""}`));
  const total = listing.total ?? listing.price;

  if (!(total > 0)) return skip("no price");
  if (total > want.maxTotal) return skip(`over £${want.maxTotal}`);
  for (const [why, words] of Object.entries(want.reject)) {
    const hit = has(text, words);
    // A stated wanted colour wins, so "black with red lining" is kept.
    if (hit && !(why === "wrong colour" && has(text, want.want.colour || []))) return skip(`${why} ("${hit}")`);
  }
  const condition = (listing.condition || "").toLowerCase();
  if (condition && !want.conditions.includes(condition)) return skip(`condition is ${condition}`);
  const exact = listing.size && sizeMatches(listing.size, want.sizes);
  const near = listing.size && !exact && sizeMatches(listing.size, want.nearSizes || []);
  if (listing.size && want.sizes.length && !exact && !near) return skip(`size ${listing.size}`);

  const flat = measurements(listing.description);
  for (const part of ["chest", "length"]) {
    const [min, max] = want.fit?.[part] || [0, Infinity];
    if (flat[part] && (flat[part] < min || flat[part] > max)) return skip(`${part} measures ${flat[part]}cm`);
  }

  const reasons = [], ask = [];
  // Items added in the phone app may leave out material, colour and style, so those are only judged when set.
  let score = want.base || 0;

  if (!want.strongMaterial) { /* Any material will do. */ }
  else if (has(text, want.strongMaterial)) { score += 25; reasons.push("Says genuine leather"); }
  else {
    if (has(text, want.want.material)) { score += 15; reasons.push("Says leather, but not that it's genuine"); }
    else reasons.push("Material not mentioned");
    ask.push("is it real leather, and could you send a photo of the inside label");
  }
  if (has(norm(listing.brand), (want.doubtfulBrands || []).map((b) => norm(b).trim()))) {
    score -= 15; reasons.push(`${listing.brand} is often synthetic, so check the label`);
  }
  if (has(`${norm(listing.brand)}${text}`, want.goodBrands || [])) { score += 12; reasons.push(want.brandNote || "A brand known for lasting"); }
  else if (want.brandMatters) { score -= 15; reasons.push("Not a brand on your quality list"); }
  if (has(text, want.bonus?.words || [])) { score += 10; reasons.push(want.bonus.why); }
  if (!want.want.style) { /* Any style will do. */ }
  else if (listing.inCategory || has(text, want.want.style)) { score += 15; reasons.push(`Listed as a ${want.styleName}`); }
  else reasons.push("Style not stated, so look at the photo");
  if (!want.want.colour) { /* Any colour will do. */ }
  else if (has(text, want.want.colour)) score += 5;
  else { reasons.push("Colour not stated, so look at the photo"); }

  if (condition.startsWith("new")) { score += 15; reasons.push(`Condition: ${condition}`); }
  else if (condition) { score += 8; reasons.push(`Condition: ${condition}`); }

  if (!want.sizes.length) { if (listing.size) reasons.push(`Size ${listing.size} (you're hunting any size)`); }
  else if (near) reasons.push(`Size ${listing.size}, not your usual, so check the measurements`);
  else if (exact) { score += 10; reasons.push(`Your size (${listing.size})`); }
  else ask.push("what size is it");
  if (flat.chest && flat.length) { score += 10; reasons.push(`Measures ${flat.chest}cm pit to pit, ${flat.length}cm long`); }
  else if (want.measure) ask.push(want.measure);

  if (total <= want.stealTotal) score += 25;
  else score += Math.round(20 * (want.maxTotal - total) / (want.maxTotal - want.stealTotal));

  const price = priceContext(total, history, now);
  if (!price.ready) reasons.push(`Still learning prices (${price.count} of 20 seen)`);
  else if (price.lowest) { score += 20; reasons.unshift(`Lowest asking price of ${price.count} similar seen in ${price.daysCovered} days`); }
  else if (price.cheaperShare <= 0.1) { score += 12; reasons.unshift(`Cheaper than ${Math.floor(100 * (1 - price.cheaperShare))}% of ${price.count} similar seen`); }

  // A bare listing at a steal price is exactly the kind that goes fast, so look at it now.
  const bare = norm(listing.title).trim().split(" ").length <= 3 && !listing.description;
  if (bare && total <= want.stealTotal) { score += 10; reasons.push("Barely described and very cheap, so be quick"); }

  score = Math.max(0, Math.min(100, score));
  return { fits: true, verdict: score >= 60 ? "alert" : score >= 35 ? "maybe" : "skip", score, reasons, ask, price };
}

export const sellerQuestion = (ask) => `Hi! I'm interested in this. ${ask.map((q) => q[0].toUpperCase() + q.slice(1) + "?").join(" ")} Thanks!`;

/** "good" and "doubtful" brands are listed per item. Anything else is "unknown". */
export function brandKind(listing, want) {
  const brand = norm(listing.brand), known = (list) => has(brand, (list || []).map((b) => norm(b).trim()));
  return known(want.doubtfulBrands) ? "doubtful" : known(want.goodBrands) ? "good" : "unknown";
}

/** Resellers relist one text dozens of times. Alert once per title, unless a later one is cheaper. */
export const sameAs = (l) => `${norm(l.title).trim()}|${(l.size || "").toLowerCase()}`;
