// Matches the brands someone types ("M&S", "Levis") with the ones sellers pick ("Marks & Spencer", "Levi's").
const plain = (s) => ` ${(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’.]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;
const SAME = [["m and s", "mands", "marks and spencer", "marks spencer", "marks and spencers"], ["dr martens", "doc martens", "dr marten", "doc marten", "docs"], ["rm williams", "r m williams"], ["tnf", "the north face", "north face"]];
// Sellers put these in the brand box when they mean "none".
const NONE = ["", "no brand", "no label", "unbranded", "none", "unknown", "other", "vintage", "leather", "real leather", "genuine leather", "handmade"];

const names = (brand) => { const b = plain(brand).trim(); return SAME.find((group) => group.includes(b)) || [b]; };

/** What to type into Vinted for a brand. Its search doesn't know "M&S". */
export const searchName = (brand) => names(brand).includes("m and s") ? "marks spencer" : brand;

/** "yes" for one of the brands, "unstated" when the listing doesn't say, or "other". */
export function brandFit(listing, brands) {
  const all = brands.flatMap(names).filter(Boolean), mentions = (s) => all.some((b) => plain(s).includes(` ${b} `));
  if (!NONE.includes(plain(listing.brand).trim())) return mentions(listing.brand) ? "yes" : "other";
  return mentions(listing.title) ? "yes" : "unstated";
}
