/* santehnikisolaine.lv - phone menu (owner rule 12), jump to the form, the home jobs that fill the order slip, the floating
   phone button, lead route. No dependencies. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* header and form heights for anchors, the menu and the sticky slip */
  const head = $(".site-head"), slip = $(".formrail");
  if ("ResizeObserver" in window) {
    if (head) new ResizeObserver(() => root.style.setProperty("--head-h", `${head.offsetHeight}px`)).observe(head);
    if (slip) new ResizeObserver(() => root.style.setProperty("--form-h", `${slip.offsetHeight}px`)).observe(slip);
  }

  /* phone menu: unrolls under the header, dims and blurs the page, stops it scrolling behind */
  const toggle = $(".burger"), nav = $("#nav"), backdrop = $(".nav-backdrop");
  if (toggle && nav) {
    const openLabel = toggle.getAttribute("aria-label"), closeLabel = toggle.dataset.close || openLabel;
    const setOpen = (open) => {
      root.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? closeLabel : openLabel);
    };
    toggle.addEventListener("click", () => setOpen(!root.classList.contains("menu-open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("menu-open")) { setOpen(false); toggle.focus(); } });
    matchMedia("(min-width: 1101px)").addEventListener("change", (m) => { if (m.matches) setOpen(false); });
  }
  /* desktop dropdown: Escape closes it */
  $$(".has-sub").forEach((li) => {
    li.addEventListener("keydown", (e) => { if (e.key === "Escape") { li.classList.add("is-shut"); $("a", li).focus(); } });
    li.addEventListener("mouseleave", () => li.classList.remove("is-shut"));
    li.addEventListener("focusout", (e) => { if (!li.contains(e.relatedTarget)) li.classList.remove("is-shut"); });
  });

  /* the floating phone button steps aside while a lead form or the hero button is on screen */
  const sticky = $(".mcta"), zones = $$("[data-form-zone], .hero .actions");
  if (sticky && zones.length) {
    const seen = new Set();
    let focused = false;
    const update = () => sticky.classList.toggle("is-away", focused || seen.size > 0);
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => (en.isIntersecting ? seen.add(en.target) : seen.delete(en.target)));
        update();
      });
      zones.forEach((f) => io.observe(f));
    }
    zones.forEach((f) => {
      f.addEventListener("focusin", () => { focused = true; update(); });
      f.addEventListener("focusout", () => { setTimeout(() => { focused = zones.some((x) => x.contains(document.activeElement)); update(); }, 0); });
    });
  }

  /* jump to the form and focus its first empty field */
  const toForm = () => {
    const zone = $("#forma");
    if (!zone) return false;
    zone.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
    const first = $$("input:not([type=hidden]), select, textarea", zone).find((el) => el.tabIndex !== -1 && el.offsetParent !== null && !el.value);
    setTimeout(() => first && first.focus({ preventScroll: true }), 450);
    return true;
  };
  $$("[data-to-form]").forEach((a) => a.addEventListener("click", (e) => { if (toForm()) e.preventDefault(); }));

  /* home: a job in one of the two homes writes its problem type into the order slip */
  $$("[data-problem]").forEach((a) => a.addEventListener("click", (e) => {
    const select = $('#forma select[name="problem"]');
    if (!select) return;
    e.preventDefault();
    select.value = a.dataset.problem;
    select.classList.add("is-set");
    toForm();
  }));
})();

/* Lead route (owner rule 6; kit submit sequence). The inline form script builds the old form's own data object and calls
   window.leadSend(data, proxy, webhook): the site's own Pages Function first (/api/forma/pieteikums saves the lead in KV and
   forwards it to Activepieces with retries), twice, 1.5 s apart; then the original webhook directly as the last resort; after
   a direct success a fire-and-forget {action:"direct_ok"} tells the proxy. Resolves true only when one leg answered 2xx. */
window.leadSend = async (data, proxy, webhook) => {
  const post = (url, body, ms) => {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), ms);
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal })
      .catch(() => ({ ok: false }))                                             // network error counts as a failed attempt
      .finally(() => clearTimeout(timer));
  };
  const id = (window.crypto && typeof crypto.randomUUID === "function") ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  const pause = () => new Promise((r) => setTimeout(r, 1500));
  let res = { ok: false };
  if (proxy) {
    res = await post(proxy, { ...data, client_id: id, attempt: "proxy-1" }, 35000);
    if (!res.ok) { await pause(); res = await post(proxy, { ...data, client_id: id, attempt: "proxy-2" }, 35000); }
  }
  if (!res.ok && webhook) {
    if (proxy) await pause();
    res = await post(webhook, { ...data, via: "direct-fallback", record_id: id }, 20000);
    if (res.ok && proxy) post(proxy, { action: "direct_ok", id }, 8000);
  }
  return !!res.ok;
};
