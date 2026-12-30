import test from "node:test";
import assert from "node:assert/strict";
import { cardsFromHtml, parseCard } from "../extension/parse.js";
const href = "https://www.vinted.co.uk/items/123-leather?referrer=catalog";
test("reads a full card", () => {
  const l = parseCard({ href, label: "Leather jacket, black, brand: All Saints, condition: Very good, size: M, £5.00, £5.95 includes Buyer Protection" });
  assert.deepEqual([l.id, l.title, l.brand, l.condition, l.size, l.price, l.total], ["123", "Leather jacket, black", "All Saints", "very good", "M", 5, 5.95]);
});
test("reads a bare card and estimates the fee", () => {
  const l = parseCard({ href, label: "Jacket, £10.00" });
  assert.deepEqual([l.title, l.brand, l.size, l.price, l.total], ["Jacket", "", "", 10, 11.2]);
});
test("ignores links that are not listings", () => assert.equal(parseCard({ href: "/member/1", label: "x" }), null));
test("reads the real page's layout and price format", () => {
  const page = '<img src="https://images1.vinted.net/a.webp?s=1" alt="Jacket &amp; belt – Size L, brand: Vintage Dressing, condition: Very good, size: L, 12.00 £, 13.30 £" class="x" data-testid="product-item-id-77--image--img"/><a href="/items/77-jacket?referrer=catalog" class="y">';
  const l = parseCard(cardsFromHtml(page)[0]);
  assert.deepEqual([l.id, l.title, l.brand, l.condition, l.size, l.price, l.total], ["77", "Jacket & belt – Size L", "Vintage Dressing", "very good", "L", 12, 13.3]);
});
