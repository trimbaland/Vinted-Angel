import { BOMBER } from "./engine.js";

// Asking Vinted for the right conditions means all 96 results on the page are ones that could count.
const STATUS = { "new with tags": 6, "new without tags": 1, "very good": 2, "good": 3 };
const statuses = (want) => (want.conditions || []).map((c) => STATUS[c]).filter(Boolean).map((n) => `&status_ids[]=${n}`).join("");

/** Without a maxTotal, the search is for every price. */
export const searchLinks = (want) => want.searches.map(({ words, category }) =>
  `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(words).replace(/%20/g, "+")}${want.maxTotal ? `&price_to=${want.maxTotal}` : ""}&currency=GBP&order=newest_first${category ? `&catalog[]=${category}` : ""}${statuses(want)}`);
export const DEFAULT_SEARCHES = searchLinks(BOMBER);

/** One page of everything in budget, cheapest first, starting from a price. Finds older listings that were reduced. */
export const sweepLink = (want, { from, page }) => searchLinks(want)[0].replace("order=newest_first", "order=price_low_to_high") + (from ? `&price_from=${from}` : "") + (page > 1 ? `&page=${page}` : "");

/** True for a search inside one style's own category, such as bombers, but not all of Men. */
export const isStyleSearch = (url) => /catalog\[\]=(?!5\b)\d/.test(url);
