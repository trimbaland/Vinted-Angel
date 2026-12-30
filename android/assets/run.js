// Joins the hunt to the phone. See Hunter.java for the other side.
import { check } from "./hunt.js";
const read = (key) => { try { return JSON.parse(phone.load(key)); } catch { return {}; } };
try {
  const { stopped } = await check({
    settings: read("settings"), state: read("state"), status: read("status"),
    manual: phone.manual(), metered: phone.metered(),
    get: async (url) => {
      const r = await fetch(`/vinted?u=${encodeURIComponent(url)}`);
      return { code: r.status, body: await r.text() };
    },
    save: (key, value) => phone.save(key, JSON.stringify(value)),
    alert: (f) => phone.alert(f.id, `${f.steal ? "Steal: " : ""}£${f.total.toFixed(2)} · ${f.wantName}`,
      [f.noBrand ? "Brand not stated" : f.brand, f.title, f.size && `Size ${f.size}`, f.condition].filter(Boolean).join(" · ") + `\n${[f.uploaded && `Listed ${f.uploaded}`, f.reasons[0]].filter(Boolean).join(" · ")}`, f.url, f.photos[0] || f.photo, f.steal),
  });
  if (stopped) phone.stopped(stopped);
} finally { phone.finish(); }
