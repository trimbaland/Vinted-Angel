// Turns the text Vinted puts on each search result into a listing.
// Shared by reader.js's output and the tests, so a layout change is a fix in one place.
// Vinted writes prices both ways round: "£5.00" and "5.00 £".
const PRICE = "(?:£\\s?[\\d,]*\\d(?:\\.\\d{1,2})?|\\d[\\d,]*(?:\\.\\d{1,2})?\\s?£)";
const money = (s) => Number(s.replace(/[£,\s]/g, ""));
const FIELD = `,\\s*(?:brand|condition|size|colour|material):|,\\s*${PRICE}`;

/** raw: { href, label, photo } where label is like "Title, brand: X, condition: Y, size: Z, £5.00, £5.95 includes Buyer Protection" */
export function parseCard({ href, label, photo }) {
  const id = /\/items\/(\d+)/.exec(href || "")?.[1];
  if (!id || !label) return null;
  const field = (name) => new RegExp(`,\\s*${name}:\\s*(.*?)(?=${FIELD}|$)`, "i").exec(label)?.[1]?.trim() || "";
  const prices = (label.match(new RegExp(`,\\s*${PRICE}`, "g")) || []).map((p) => money(p.slice(1)));
  const cut = label.search(new RegExp(FIELD, "i"));
  const price = prices[0];
  return {
    id, url: `https://www.vinted.co.uk/items/${id}`, photo: photo || "",
    title: (cut < 0 ? label : label.slice(0, cut)).trim(),
    brand: field("brand"), size: field("size"), condition: field("condition").toLowerCase(),
    price,
    // Without a stated total, add Vinted's usual fee so a listing is never shown as cheaper than it is.
    total: prices.length > 1 ? Math.max(...prices) : price === undefined ? undefined : Math.round((price * 1.05 + 0.7) * 100) / 100,
  };
}

const decode = (s) => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Reads the same cards out of a saved search page, for when there is no browser. */
export function cardsFromHtml(page) {
  const links = new Map([...page.matchAll(/href="([^"]*\/items\/(\d+)[^"]*)"/g)].map((m) => [m[2], decode(m[1])]));
  return [...page.matchAll(/<img\b[^>]*data-testid="product-item-id-(\d+)--image--img"[^>]*>/g)].flatMap(([tag, id]) => {
    const attr = (n) => decode(new RegExp(`\\b${n}="([^"]*)"`).exec(tag)?.[1] || "");
    return links.has(id) ? [{ href: links.get(id), label: attr("alt"), photo: attr("src") }] : [];
  });
}

/** What only the listing's own page says: the seller's description, colour and all photos. */
export function detailsFromHtml(page) {
  const meta = decode(/<meta[^>]*name="description"[^>]*content="([^"]*)"/.exec(page)?.[1] || "");
  const text = decode(page.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "|")).replace(/[\s|]*\|[\s|]*/g, "|");
  const fact = (name) => new RegExp(`\\|${name}\\|([^|]+)\\|`).exec(text)?.[1] || "";
  const photos = [...new Set(page.match(/https:\/\/images\d*\.vinted\.net\/[^"\\ ]+\/f800\/[^"\\ ]+/g) || [])].map(decode);
  // The listing's own place in Vinted, such as Men, Clothing, Outerwear, Jackets.
  const crumbs = /breadcrumbs\\?":\[([^\]]*)/.exec(page)?.[1] || "";
  const path = [...crumbs.matchAll(/title\\?":\\?"([^"\\]+)/g)].map((m) => decode(m[1])), section = path[0] || "";
  const seller = decode(/data-testid="profile-username">([^<]+)</.exec(page)?.[1] || "");
  const total = /aria-label="£([\d.,]+) includes/.exec(page)?.[1], flag = (name) => new RegExp(`"?${name}\\\\?":true`).test(page);
  const title = decode(/property="og:title" content="([^"]*)"/.exec(page)?.[1] || "").replace(/ \| Vinted$/, "");
  return { title, total: total && money(total), sold: flag("is_closed"), reserved: flag("is_reserved"), size: fact("Size"), brand: fact("Brand"), condition: fact("Condition").toLowerCase(), section, path, seller, description: meta, colour: fact("Colour").toLowerCase(), material: fact("Material").toLowerCase(), uploaded: fact("Uploaded"), photos };
}
