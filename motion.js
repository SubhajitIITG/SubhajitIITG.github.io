// Motion for the full designs (Journal, Apple, ...; see DESIGN.md): one opening sequence, a "Latest" ticker band,
// heading rules drawn like pen strokes, and counting citation numbers. Nothing moves when the
// visitor asks for reduced motion, and other themes are left alone.
(() => {
  const root = document.documentElement;
  if (!("design" in root.dataset)) return;  // the full designs only; the colour schemes stay still
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

  // 1. opening sequence: the name rises line by line, the energy map is drawn across (first load only;
  //    the class is removed afterwards so redrawing the map on resize does not replay it)
  if (!still) { root.classList.add("intro"); setTimeout(() => root.classList.remove("intro"), 3200); }

  // 2. "Latest" ticker built from the site's own papers and talks
  fetch("data/site.json", { cache: "no-cache" }).then((r) => r.json()).then((d) => {
    const items = [];
    for (const p of ((d.publications || {}).papers || []).slice(0, 3)) {
      const what = p.status === "accepted" ? (p.note || "Accepted") : p.status === "preprint" ? "New preprint"
        : p.status === "published" ? `Published in ${String(p.journal || "").replace(/<[^>]+>/g, "")}` : (p.note || "Paper");
      items.push({ k: what, t: p.title, u: p.arxiv ? `https://arxiv.org/abs/${p.arxiv}` : "#publications" });
    }
    for (const t of ((d.talks || {}).items || []).slice(0, 2)) items.push({ k: `${t.kind || "Talk"} · ${t.date}`, t: `${t.title} (${t.place})`, u: t.url || "#talks" });
    if (!items.length) return;
    const row = items.map((x) => `<a href="${esc(x.u)}"><b>${esc(x.k)}</b> ${esc(x.t)}</a>`).join('<span class="sep" aria-hidden="true">✦</span>');
    const band = document.createElement("aside");
    band.className = "ticker"; band.setAttribute("aria-label", "Latest news");
    band.innerHTML = `<span class="lab">Latest</span><div class="viewport"><div class="belt">${row}<span class="sep" aria-hidden="true">✦</span></div></div>`;
    const hero = document.querySelector(".hero");
    if (!hero) return;
    hero.after(band);
    const belt = band.querySelector(".belt");
    if (!still) {  // a second copy makes the loop seamless; speed stays the same however long the text is
      const copy = belt.cloneNode(true); copy.setAttribute("aria-hidden", "true"); copy.querySelectorAll("a").forEach((a) => a.tabIndex = -1);
      belt.parentNode.append(copy);
      const set = () => band.style.setProperty("--dur", `${Math.max(30, belt.scrollWidth / 55)}s`);
      set(); addEventListener("resize", set);
    }
    if (window.typeset) window.typeset(band);
  }).catch(() => {});

  // 3. heading rules draw left to right as each section arrives; 4. citation numbers count up
  if (still || !("IntersectionObserver" in window)) { root.classList.add("drawn"); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
  document.querySelectorAll(".sec > header, .cbox").forEach((h) => io.observe(h));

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
})();
