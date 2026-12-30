import { BOMBER, judge, sellerQuestion } from "./engine.js";
import { parseCard } from "./parse.js";
import { DEFAULT_SEARCHES } from "./searches.js";

const DEFAULTS = {
  running: false,
  everyMinutes: 3,
  phoneTopic: "",
  want: BOMBER,
  searches: DEFAULT_SEARCHES,
};
const load = async () => ({ ...DEFAULTS, history: [], seen: {}, finds: [], turn: 0, ...(await chrome.storage.local.get()) });
const save = (o) => chrome.storage.local.set(o);

async function schedule() {
  const s = await load();
  await chrome.alarms.clear("look");
  if (s.running) chrome.alarms.create("look", { delayInMinutes: Math.max(3, s.everyMinutes) });
}

// One tab, one search per look, taking turns.
async function look() {
  const s = await load();
  if (!s.running || !s.searches.length) return;
  const url = s.searches[s.turn % s.searches.length];
  let tab = s.tabId && await chrome.tabs.get(s.tabId).catch(() => null);
  tab ||= await chrome.tabs.create({ url: "about:blank", active: false, pinned: true });
  // If the last look never reported back, say so instead of looking healthy.
  const silent = s.lastLook && !(s.lastResults > s.lastLook);
  await save({ tabId: tab.id, turn: s.turn + 1, lastLook: Date.now(), problem: silent ? "The last look didn't load. Check the pinned Vinted tab." : "" });
  await chrome.tabs.update(tab.id, { url }); // After saving, so a fast page is not ignored.
  await schedule();
}

async function alertPhone(topic, f) {
  await fetch("https://ntfy.sh/", {
    method: "POST",
    body: JSON.stringify({ topic, title: `£${f.total.toFixed(2)} ${f.title}`.slice(0, 120), message: f.reasons.slice(0, 4).join("\n"), click: f.url, attach: f.photo || undefined, priority: 5 }),
  });
}

async function results({ cards }, tabId) {
  const s = await load();
  if (tabId !== s.tabId) return; // Ignore your own browsing.
  await save({ lastResults: Date.now() });
  if (!cards.length) {
    // An empty page usually means Vinted is asking for a human check. Stop, and leave it to the person.
    await save({ running: false, problem: "Vinted showed no results or asked for a check. Open the pinned tab, sort it out, then press Start." });
    await schedule();
    chrome.notifications.create({ type: "basic", iconUrl: "icon.png", title: "Vinted Angel has paused", message: "Open the pinned Vinted tab to see why." });
    return;
  }
  const now = Date.now(), firstLook = !Object.keys(s.seen).length;
  const listings = [...new Map(cards.map(parseCard).filter(Boolean).map((l) => [l.id, l])).values()];
  // Links but no readable prices means Vinted changed its layout. Say so, and keep a sample to fix it with.
  const readable = listings.filter((l) => l.total > 0).length;
  await save({ lastRead: { readable, links: cards.length, at: now }, sample: cards.slice(0, 5).map((c) => c.label),
    ...(readable < listings.length / 2 || !listings.length ? { problem: "I can't read Vinted's page properly. Press Copy details and send them to Claude." } : {}) });
  for (const l of listings.filter((l) => !s.seen[l.id])) {
    s.seen[l.id] = now;
    const r = judge(l, s.want, s.history, now);
    if (r.verdict === "skip") continue;
    s.history.push({ total: l.total, seenAt: now });
    const f = { ...l, ...r, question: sellerQuestion(r.ask), foundAt: now };
    s.finds.unshift(f);
    // The first look finds things that may be days old, so list them without buzzing the phone.
    if (r.verdict === "alert" && !firstLook) {
      chrome.notifications.create(l.url, { type: "basic", iconUrl: "icon.png", title: `£${l.total.toFixed(2)} ${l.title}`, message: r.reasons.slice(0, 3).join(". "), requireInteraction: true });
      if (s.phoneTopic) await alertPhone(s.phoneTopic, f).catch(() => save({ problem: "The phone alert could not be sent." }));
    }
  }
  const cutoff = now - 60 * 86400000;
  await save({
    seen: Object.fromEntries(Object.entries(s.seen).filter(([, t]) => t > cutoff)),
    history: s.history.filter((h) => h.seenAt > cutoff),
    finds: s.finds.slice(0, 100),
  });
}

let queue = Promise.resolve();
chrome.runtime.onMessage.addListener((m, sender) => {
  if (m.type === "results") queue = queue.then(() => results(m, sender.tab?.id)).catch(console.error);
  if (m.type === "start") save({ running: true, problem: "", lastLook: 0 }).then(look);
  if (m.type === "stop") save({ running: false }).then(schedule);
  if (m.type === "test-phone") load().then((s) => s.phoneTopic && alertPhone(s.phoneTopic, { total: 5, title: "Test alert", reasons: ["Your phone alerts work"], url: "https://www.vinted.co.uk/" }));
});
chrome.alarms.onAlarm.addListener((a) => a.name === "look" && look());
chrome.runtime.onStartup.addListener(schedule);
chrome.notifications.onClicked.addListener((id) => id.startsWith("https://www.vinted.co.uk/") && chrome.tabs.create({ url: id }));
