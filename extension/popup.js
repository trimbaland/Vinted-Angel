import { BOMBER } from "./engine.js";
import { DEFAULT_SEARCHES } from "./searches.js";
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const s = await chrome.storage.local.get();
const want = s.want || BOMBER;

$("toggle").textContent = s.running ? "Stop" : "Start";
$("toggle").onclick = async () => { await chrome.runtime.sendMessage({ type: s.running ? "stop" : "start" }).catch(() => {}); window.close(); };
$("status").textContent = s.running ? `Watching for: ${want.name}. ${(s.history || []).length} similar prices learned.` : "Not watching.";
$("problem").textContent = s.problem || "";
if (s.lastRead) $("status").textContent += ` Last look: read ${s.lastRead.readable} listings at ${new Date(s.lastRead.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`;
$("details").onclick = () => navigator.clipboard.writeText(JSON.stringify({ problem: s.problem, lastRead: s.lastRead, sample: s.sample }, null, 1)).then(() => ($("details").textContent = "Copied"));
$("topic").value = s.phoneTopic || `vinted-angel-${crypto.randomUUID()}`;
$("sizes").value = want.sizes.join(", ");
$("max").value = want.maxTotal;
$("every").value = s.everyMinutes || 3;
$("searches").value = (s.searches || DEFAULT_SEARCHES).join("\n");
const store = () => chrome.storage.local.set({
  phoneTopic: $("topic").value.trim(), everyMinutes: Math.max(3, Number($("every").value) || 3),
  want: { ...want, maxTotal: Number($("max").value) || want.maxTotal, sizes: $("sizes").value.split(",").map((x) => x.trim()).filter(Boolean) },
  searches: $("searches").value.split("\n").map((x) => x.trim()).filter((x) => x.startsWith("https://www.vinted.co.uk/catalog")),
});
$("save").onclick = async () => { await store(); $("save").textContent = "Saved"; };
$("test").onclick = async () => { await store(); chrome.runtime.sendMessage({ type: "test-phone" }); };

for (const f of s.finds || []) {
  const copy = el("button", { textContent: "Copy question for seller" });
  copy.onclick = () => navigator.clipboard.writeText(f.question).then(() => (copy.textContent = "Copied"));
  $("finds").append(el("div", { className: `find ${f.verdict}` }, el("img", { src: f.photo, alt: "" }),
    el("div", {}, el("span", { className: "price", textContent: `£${f.total.toFixed(2)}` }), " ",
      el("a", { href: f.url, target: "_blank", textContent: f.title }),
      el("ul", {}, ...f.reasons.map((r) => el("li", { textContent: r }))), copy)));
}
