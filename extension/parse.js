// Turns the text Vinted puts on each search result into a listing.
// Shared by reader.js's output and the tests, so a layout change is a fix in one place.
const money = (s) => { const m = /£\s?([\d,]+(?:\.\d{1,2})?)/.exec(s || ""); return m ? Number(m[1].replace(/,/g, "")) : undefined; };

/** raw: { href, label, photo } where label is like "Title, brand: X, condition: Y, size: Z, £5.00, £5.95 includes Buyer Protection" */
export function parseCard({ href, label, photo }) {
  const id = /\/items\/(\d+)/.exec(href || "")?.[1];
  if (!id || !label) return null;
  const field = (name) => new RegExp(`,\\s*${name}:\\s*(.*?)(?=,\\s*(?:brand|condition|size|colour|material):|,\\s*£|$)`, "i").exec(label)?.[1]?.trim() || "";
  const prices = label.match(/£\s?[\d,]+(?:\.\d{1,2})?/g)?.map(money) || [];
  const cut = label.search(/,\s*(?:brand|condition|size|colour|material):|,\s*£/i);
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
