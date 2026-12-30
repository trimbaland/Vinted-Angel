// Reads the search results already on the page. It never clicks, messages or buys.
(async () => {
  const cards = () => [...document.querySelectorAll('a[href*="/items/"]')].map((a) => ({
    href: a.href,
    label: a.getAttribute("title") || a.getAttribute("aria-label") || a.querySelector("[title]")?.title || a.querySelector("img")?.alt || "",
    photo: (a.parentElement?.querySelector('img[data-testid$="--image--img"], img') || a.querySelector("img"))?.src || "",
  })).filter((c) => c.label);
  let found = [];
  for (let i = 0; i < 20 && !(found = cards()).length; i++) await new Promise((r) => setTimeout(r, 500));
  chrome.runtime.sendMessage({ type: "results", cards: found, pageTitle: document.title });
})();
