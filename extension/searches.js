import { BOMBER } from "./engine.js";

export const searchLinks = (want) => want.searches.map(({ words, category }) =>
  `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(words).replace(/%20/g, "+")}&price_to=${want.maxTotal}&currency=GBP&order=newest_first${category ? `&catalog[]=${category}` : ""}`);
export const DEFAULT_SEARCHES = searchLinks(BOMBER);
