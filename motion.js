// Motion and the "Latest" bar. Every switch here is set in the admin panel (Site → Animations and
// Latest bar) and stored in data/site.json as "motion" and "latest":
//   motion: { intro, rules, counters }            each true unless set to false
//   latest: { on, pin, label, papers, talks, speed, items: [{ tag, text, url }] }
// The animations run in the full designs (Journal, Apple, ...); the Latest bar can show in every theme.
// Nothing moves when the visitor's device asks for reduced motion.
(() => {
  const root = document.documentElement;
  const design = "design" in root.dataset;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const plain = (h) => String(h ?? "").replace(/<[^>]+>/g, "");

  // 1. opening sequence, started at once so it does not flash; the published page carries
  //    data-intro="off" when it is switched off in the admin
  if (design && !still && root.dataset.intro !== "off") { root.classList.add("intro"); setTimeout(() => root.classList.remove("intro"), 3200); }

  // the same data the page uses: the admin's unpublished draft with ?draft, otherwise the published file
  const load = () => {
    if (new URLSearchParams(location.search).has("draft")) {
      try { const d = JSON.parse(localStorage.getItem("skSiteDraft") || "null"); if (d) return Promise.resolve(d); } catch (e) { /* fall through */ }
    }
    return fetch("data/site.json", { cache: "no-cache" }).then((r) => r.json());
  };

  load().then((d) => {
    const M = d.motion || {}, L = d.latest || {};
    if (M.intro === false) root.classList.remove("intro");
    latest(d, L);
    if (design) scrollMotion(M);
  }).catch(() => { if (design) scrollMotion({}); });

  // 2. the Latest bar: your own items first, then the newest papers and talks
  function latest(d, L) {
    if (L.on === false) return;
    const nP = Number.isFinite(L.papers) ? L.papers : 3, nT = Number.isFinite(L.talks) ? L.talks : 2;
    const items = (L.items || []).filter((x) => x && x.text).map((x) => ({ k: x.tag || "", t: x.text, u: x.url || "" }));
    for (const p of ((d.publications || {}).papers || []).slice(0, Math.max(0, nP))) {
      const what = p.status === "accepted" ? (p.note || "Accepted") : p.status === "preprint" ? "New preprint"
        : p.status === "published" ? `Published in ${plain(p.journal)}` : (p.note || "Paper");
      items.push({ k: what, t: plain(p.title), u: p.arxiv ? `https://arxiv.org/abs/${p.arxiv}` : "#publications" });
    }
    for (const t of ((d.talks || {}).items || []).slice(0, Math.max(0, nT))) items.push({ k: `${t.kind || "Talk"} · ${t.date}`, t: `${plain(t.title)} (${plain(t.place)})`, u: t.url || "#talks" });
    if (!items.length) return;
    const one = (x) => { const inner = `${x.k ? `<b>${esc(x.k)}</b> ` : ""}${esc(x.t)}`; return x.u ? `<a href="${esc(x.u)}">${inner}</a>` : `<span class="it">${inner}</span>`; };
    const sep = '<span class="sep" aria-hidden="true">✦</span>';
    const band = document.createElement("aside");
    band.className = "ticker" + (L.pin === false ? "" : " pin"); band.setAttribute("aria-label", "Latest news");
    band.innerHTML = `<span class="lab">${esc(L.label || "Latest")}</span><div class="viewport"><div class="belt">${items.map(one).join(sep)}${sep}</div></div>`;
    const hero = document.querySelector(".hero");
    if (!hero) return;
    hero.after(band);
    const belt = band.querySelector(".belt");
    const pace = { slow: 35, normal: 55, fast: 85 }[L.speed] || 55;  // pixels per second
    if (!still) {  // a second copy makes the loop seamless; the speed stays the same however long the text is
      const copy = belt.cloneNode(true); copy.setAttribute("aria-hidden", "true"); copy.querySelectorAll("a").forEach((a) => a.tabIndex = -1);
      belt.parentNode.append(copy);
      const set = () => band.style.setProperty("--dur", `${Math.max(20, belt.scrollWidth / pace)}s`);
      set(); addEventListener("resize", set);
    }
    // pinned: it stays under the menu bar once you scroll past it; the side headings make room for it
    if (band.classList.contains("pin")) {
      const bar = document.querySelector(".bar");
      const size = () => { root.style.setProperty("--bar-h", `${bar ? bar.offsetHeight : 0}px`); root.style.setProperty("--tk-h", `${band.offsetHeight}px`); };
      size(); addEventListener("resize", size);
      if ("ResizeObserver" in window && bar) new ResizeObserver(size).observe(bar);
      const probe = document.createElement("div"); probe.className = "ticker-probe"; band.before(probe);
      let tick = 0;  // checked on scroll (cheap: one measurement per frame), so a fast scroll can't skip it
      const check = () => { tick = 0; const on = probe.getBoundingClientRect().top < (bar ? bar.offsetHeight : 0); band.classList.toggle("stuck", on); root.classList.toggle("tk-stuck", on); };
      addEventListener("scroll", () => { if (!tick) tick = requestAnimationFrame(check); }, { passive: true }); check();
    }
    if (window.typeset) window.typeset(band);
  }

  // 3. heading rules draw left to right as each section arrives; 4. the ring numbers count up
  function scrollMotion(M) {
    if (still || !("IntersectionObserver" in window) || M.rules === false) root.classList.add("drawn");
    else {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
      document.querySelectorAll(".sec > header, .cbox").forEach((h) => io.observe(h));
    }
    if (still || !("IntersectionObserver" in window) || M.counters === false) return;
    const count = (b) => {
      const to = Number(b.textContent);
      if (!Number.isInteger(to) || to < 2 || b.dataset.counted) return;
      b.dataset.counted = "1";
      const t0 = performance.now(), dur = 1100;
      const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); b.textContent = String(Math.round(to * e)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    // the rings are (re)built by site.js when INSPIRE counts arrive, so each number is watched on its own
    const ringIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { count(e.target); ringIO.unobserve(e.target); } }), { threshold: 1 });
    const watch = () => document.querySelectorAll(".ring b:not([data-watched])").forEach((b) => { b.dataset.watched = "1"; ringIO.observe(b); });
    new MutationObserver(watch).observe(document.body, { childList: true, subtree: true }); watch();
  }
})();
