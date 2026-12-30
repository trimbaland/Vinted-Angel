// The screen. Vinted's text is only ever added as plain text, never as HTML.
import { KINDS, wants } from "./hunt.js";

const $ = (id) => document.getElementById(id);
const read = (key, fallback) => { try { return JSON.parse(phone.load(key)); } catch { return fallback; } };
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.filter((c) => c || c === 0));
  return e;
};
const button = (text, onclick, className = "") => el("button", { type: "button", onclick, className }, text);
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`;
};
const list = (s) => s.split(",").map((w) => w.trim()).filter(Boolean);

const TABS = ["finds", "saved", "hunting"];
let tab = "finds", editing = null, drawn = "";
const settings = () => read("settings", {});
const saveSettings = (s) => phone.save("settings", JSON.stringify(s));

function drawTop() {
  const on = phone.isOn(), busy = phone.isBusy(), s = read("status", {});
  $("status").textContent = busy ? "Checking Vinted now…"
    : s.at ? `Checked ${ago(s.at)}: ${s.problem || `${s.looked} listings, ${s.found} worth a look`}`
    : on ? "Waiting for the first check" : "Off. Turn it on to start hunting.";
  $("power").textContent = on ? "On" : "Turn on";
  $("power").classList.toggle("on", on);
  $("power").onclick = () => { if (on) phone.turnOff(); else { phone.turnOn(); phone.check(); } };
  $("notices").replaceChildren(...[
    on && !phone.alertsAllowed() && el("div", { className: "notice" }, el("p", {}, "Notifications are blocked, so you won't hear about finds."), button("Fix", () => phone.fixAlerts())),
    on && !phone.batteryAllowed() && el("div", { className: "notice" }, el("p", {}, "Android may delay checks to save battery."), button("Allow", () => phone.fixBattery())),
  ].filter(Boolean));
  for (const t of TABS) $(`tab-${t}`).setAttribute("aria-current", t === tab);
}

const saved = () => read("saved", []);
const setSaved = (items) => phone.save("saved", JSON.stringify(items.slice(0, 50)));
const isSaved = (id) => saved().some((s) => s.id === id);
const save = ({ id, url, title, brand, size, condition, total, photo, photos }) => { if (!isSaved(id)) setSaved([{ id, url, title, brand, size, condition, total, photo: photos?.[0] || photo, at: Date.now() }, ...saved()]); };

function savedCard(s) {
  const w = (read("state", {}).watch || {})[s.id] || {}, item = { ...s, ...Object.fromEntries(Object.entries(w).filter(([, v]) => v)) }, first = w.first ?? s.total;
  const news = w.over === "sold" ? "Sold" : w.over === "gone" ? "No longer on Vinted" : w.reserved ? "Reserved for someone" : item.total < first ? `Down from £${first.toFixed(2)}` : "";
  const card = el("article", { className: "saved" },
    el("div", { className: "pair" }, item.photo && el("img", { src: item.photo, alt: "" }), el("div", {},
      el("strong", { className: "price" }, item.total ? `£${item.total.toFixed(2)}` : "", news && el("span", { className: "steal" }, news)),
      el("h2", {}, item.title || "Shared listing"),
      el("p", {}, [item.brand, item.size && `Size ${item.size}`, item.condition].filter(Boolean).join(" · ")),
      el("p", { className: "quiet" }, w.at ? `Checked ${ago(w.at)}` : "Details appear after the next check"))),
    el("div", { className: "row" }, button("Open on Vinted", () => phone.open(s.url), "main"), button("Remove", () => { setSaved(saved().filter((x) => x.id !== s.id)); card.remove(); if (!saved().length) draw(true); })));
  return card;
}

function drawSaved() {
  const items = saved();
  $("page").replaceChildren(...(items.length ? items.map(savedCard) : [el("p", { className: "empty" }, "Nothing saved yet. Tap Save on a find, or press Share on any listing in the Vinted app and pick Vinted Angel. You'll hear if it gets cheaper or sells.")]));
}

function findCard(f) {
  const urls = f.photos.length ? f.photos : [f.photo];
  const card = el("article", {},
    el("div", { className: "photos" }, ...urls.map((src, i) => el("img", { src, alt: `Photo ${i + 1}`, loading: "lazy", onclick: () => view(urls, i) }))),
    el("div", { className: "row" }, el("strong", { className: "price" }, `£${f.total.toFixed(2)}`, f.steal && el("span", { className: "steal" }, "Steal"), f.cut && el("span", { className: "steal" }, `Was £${f.cut.toFixed(2)}`)), el("span", { className: "quiet" }, `${f.wantName} · ${ago(f.foundAt)}`)),
    el("h2", {}, f.title),
    el("p", {}, [f.noBrand ? "Brand not stated" : f.brand, f.size ? `Size ${f.size}` : "No size given", f.condition, `${urls.length} photo${urls.length > 1 ? "s" : ""}`].filter(Boolean).join(" · ")),
    f.uploaded && el("p", { className: "quiet" }, `Listed ${f.uploaded} when found${f.seller ? `, by ${f.seller}` : ""}`),
    el("details", {}, el("summary", {}, "Why this one"), el("ul", {}, ...f.reasons.map((r) => el("li", {}, r))), f.description && el("p", { className: "quiet" }, f.description)),
    el("div", { className: "row" },
      button("Open on Vinted", () => phone.open(f.url), "main"),
      button(isSaved(f.id) ? "Saved" : "Save", (e) => { save(f); e.target.textContent = "Saved"; }),
      f.question && button("Copy question", (e) => { phone.copy(f.question); e.target.textContent = "Copied"; }),
      button("Hide", () => { phone.save("hidden", JSON.stringify([f.id, ...read("hidden", [])].slice(0, 300))); card.remove(); drawn = ""; }),
      f.seller && button("Block seller", () => { const s = settings(); s.blocked = [...new Set([...(s.blocked || []), f.seller])]; saveSettings(s); draw(true); })));
  return card;
}

function drawFinds() {
  const hidden = new Set(read("hidden", [])), blocked = new Set(settings().blocked), finds = (read("state", {}).finds || []).filter((f) => !hidden.has(f.id) && !blocked.has(f.seller));
  const busy = phone.isBusy();
  $("page").replaceChildren(
    button(busy ? "Checking…" : "Check now", () => phone.check(), "wide"),
    ...(finds.length ? finds.map(findCard) : [el("p", { className: "empty" }, "No finds yet. Good ones are rare, so quiet spells are normal.")]));
  $("page").firstChild.disabled = busy;
}

function drawHunting() {
  if (editing) return drawForm();
  const s = settings();
  const toggle = (key, label, note) => el("label", { className: "toggle" },
    el("input", { type: "checkbox", checked: s[key] !== false, onchange: (e) => { const n = settings(); n[key] = e.target.checked; saveSettings(n); } }),
    el("span", {}, label, el("small", {}, note)));
  const brands = s.brands || [], setBrands = (list) => { const c = settings(); c.brands = list; saveSettings(c); drawHunting(); };
  const add = el("form", { className: "add", onsubmit: (e) => { e.preventDefault(); setBrands([...new Set([...brands, ...list(add.elements.brand.value)])]); } },
    el("input", { name: "brand", placeholder: "Such as Barbour, M&S", autocomplete: "off", ariaLabel: "Brand to add" }), el("button", { className: "main" }, "Add"));
  $("page").replaceChildren(...[
    el("article", {}, el("h2", {}, "My brands"),
      el("p", { className: "quiet" }, brands.length ? "Clothes and shoes are kept to these. Tap one to remove it." : "Add the brands you buy, and clothes and shoes will be kept to them. Until then, every brand counts."),
      brands.length > 0 && el("div", { className: "chips" }, ...brands.map((b) => button(`${b} ×`, () => setBrands(brands.filter((x) => x !== b))))), add,
      brands.length > 0 && toggle("unbranded", "Include listings with no brand", "Often the best bargains. They're marked \"Brand not stated\".")),
    ...wants(s).map((w) => el("article", {},
      el("div", { className: "row" }, el("h2", {}, w.name), button("Edit", () => { editing = w; drawHunting(); scrollTo(0, 0); })),
      el("p", {}, w.on ? [`Up to £${w.maxTotal}`, w.section !== "Men" ? w.section || "Anything" : w.sizes.length ? `Size ${w.sizes.join(" or ")}` : "Any size"].join(" · ") : "Paused"), w.on && el("p", { className: "quiet" }, w.conditions.map((c) => c[0].toUpperCase() + c.slice(1)).join(", ")))),
    button("Add something to hunt for", () => { editing = { isNew: true, id: `added-${Date.now()}`, name: "", words: "", kind: "menswear", maxTotal: 20, sizes: [], must: [], avoid: [], conditions: ["new with tags", "new without tags"], on: true }; drawHunting(); scrollTo(0, 0); }, "wide"),
    el("article", {}, el("h2", {}, "How often to check"), ...[[5, "Every 5 minutes", "Quickest, but Vinted is more likely to refuse"], [10, "Every 10 minutes", "Recommended"], [15, "Every 15 minutes", ""], [30, "Every 30 minutes", ""]].map(([n, label, note]) => el("label", { className: "toggle" },
      el("input", { type: "radio", name: "every", checked: (s.every || 10) === n, onchange: () => { const c = settings(); c.every = n; saveSettings(c); } }), el("span", {}, label, note && el("small", {}, note))))),
    (s.blocked || []).length && el("article", {}, el("h2", {}, "Blocked sellers"), ...s.blocked.map((name) => el("div", { className: "row" }, name, button("Unblock", () => { const c = settings(); c.blocked = c.blocked.filter((b) => b !== name); saveSettings(c); drawHunting(); })))),
    el("article", {}, el("h2", {}, "Alerts"), toggle("roundup", "Only buzz for steals", "Everything else waits for one evening roundup"),
      el("label", { className: "toggle" }, "Roundup at", el("select", { onchange: (e) => { const c = settings(); c.roundupHour = Number(e.target.value); saveSettings(c); } },
        ...[17, 18, 19, 20, 21, 22].map((h) => el("option", { value: h, selected: h === (s.roundupHour || 19) }, `${h - 12}pm`))))),
    el("article", {}, toggle("quiet", "Pause overnight", "No checks from midnight to 7am"), toggle("mobile", "Use mobile data", "About once an hour when you're off Wi-Fi"))].filter(Boolean));
}

function drawForm() {
  const w = editing, builtIn = !!w.styleName;
  const field = (name, label, value, note, props = {}) => el("label", { className: "field" }, label, el("input", { name, value, autocomplete: "off", ...props }), note && el("small", {}, note));
  const conditions = ["new with tags", "new without tags", "very good", "good"];
  const leave = () => { editing = null; draw(true); };
  const form = el("form", {
    onsubmit: (e) => {
      e.preventDefault();
      const v = new FormData(form), s = settings();
      const both = { on: v.has("on"), maxTotal: Number(v.get("maxTotal")), sizes: list(v.get("sizes")), rev: (parseInt(w.rev) || 0) + 1, anyBrand: !!form.elements.myBrands && !v.has("myBrands"), conditions: v.getAll("condition") };
      if (!both.conditions.length) both.conditions = conditions;
      if (builtIn) (s.items ||= {})[w.id] = both;
      else {
        const item = { id: w.id, ...both, kind: v.get("kind"), name: v.get("words").trim(), words: v.get("words").trim(), must: list(v.get("must")), avoid: list(v.get("avoid")) };
        s.added = [...(s.added || []).filter((a) => a.id !== w.id), item];
      }
      saveSettings(s); leave();
    },
  },
  el("h2", {}, builtIn ? w.name : w.isNew ? "Add something" : `Edit ${w.name}`),
  !builtIn && el("fieldset", {}, el("legend", {}, "Look in"), ...Object.entries(KINDS).map(([kind, k]) => el("label", { className: "toggle" }, el("input", { type: "radio", name: "kind", value: kind, checked: kind === (w.kind || "menswear") }), k.label))),
  !builtIn && field("words", "What to search for", w.words, "As you'd type it into Vinted, such as barbour jacket or sony headphones", { required: true }),
  field("maxTotal", "Most you'd pay (£)", w.maxTotal, "Includes Buyer Protection but not postage", { type: "number", min: 1, step: "any", required: true, inputMode: "decimal" }),
  field("sizes", "Sizes", w.sizes.join(", "), "Separate with commas. Leave empty for any size."),
  !builtIn && field("must", "Must say", w.must.join(", "), "Optional extra words. Your search words are always checked."),
  !builtIn && field("avoid", "Must not say", w.avoid.join(", "), "Optional, such as faux or case. Women's and kids' clothes, and faulty electronics, are already left out."),
  el("fieldset", {}, el("legend", {}, "Condition"), ...conditions.map((c) => el("label", { className: "toggle" }, el("input", { type: "checkbox", name: "condition", value: c, checked: w.conditions.includes(c) }), c[0].toUpperCase() + c.slice(1)))),
  (settings().brands || []).length > 0 && (!w.section || w.section === "Men") && el("label", { className: "toggle" }, el("input", { type: "checkbox", name: "myBrands", checked: !w.anyBrand }), el("span", {}, "Only my brands", el("small", {}, "Clothes and shoes only"))),
  el("label", { className: "toggle" }, el("input", { type: "checkbox", name: "on", checked: w.on }), "Hunt for this"),
  el("div", { className: "row" }, el("button", { className: "main" }, "Save"), button("Cancel", leave),
    !builtIn && !w.isNew && button("Delete", () => { const s = settings(); s.added = s.added.filter((a) => a.id !== w.id); saveSettings(s); leave(); })));
  $("page").replaceChildren(form);
}

function view(urls, at) {
  $("viewer").replaceChildren(el("div", { className: "strip" }, ...urls.map((src) => el("img", { src, alt: "" }))), button("Close", close));
  $("viewer").hidden = false;
  $("viewer").firstChild.scrollLeft = at * innerWidth;
}
const close = () => { $("viewer").hidden = true; };

function draw(force) {
  drawTop();
  // Redrawing resets scrolling and half-typed forms, so only do it when something changed.
  const now = tab + phone.isBusy() + JSON.stringify(read("status", {}));
  if (!force && (now === drawn || tab === "hunting")) return;
  drawn = now;
  ({ finds: drawFinds, saved: drawSaved, hunting: drawHunting })[tab]();
}
for (const t of TABS) $(`tab-${t}`).onclick = () => { tab = t; editing = null; draw(true); scrollTo(0, 0); };
window.refresh = () => {
  const shared = phone.shared(); // A listing sent over from another app's Share button.
  const id = /vinted\.[a-z.]+\/items\/(\d+)/.exec(shared)?.[1];
  if (id) { save({ id, url: `https://www.vinted.co.uk/items/${id}` }); tab = "saved"; editing = null; draw(true); scrollTo(0, 0); }
  else if (shared) { tab = "saved"; draw(true); $("page").prepend(el("p", { className: "notice" }, "That didn't include a link to a Vinted listing, so nothing was saved.")); }
  else draw();
};
window.goBack = () => {
  if (!$("viewer").hidden) close();
  else if (editing) { editing = null; draw(true); }
  else if (tab !== "finds") { tab = "finds"; draw(true); }
  else return false;
  return true;
};
setInterval(drawTop, 30000);
draw(true);
refresh();
