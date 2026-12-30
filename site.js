const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
const KX_SRI = { css: "sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+", js: "sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg", auto: "sha384-43gviWU0YVjaDtb/GhzOouOXtZMP/7XUzwPTstBeZFe/+rCMvRwr4yROQP43s0Xk" };
let kxLoad;
// LaTeX between $…$ or $$…$$ (both inline, inside the sentence); \[…\] for an equation on its own line; KaTeX is fetched only when some text uses it
function loadKatex() {
  if (kxLoad) return kxLoad;
  const add = (tag, attrs) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), attrs, { crossOrigin: "anonymous", onload: ok, onerror: no }); document.head.append(e); });
  kxLoad = add("link", { rel: "stylesheet", href: KATEX + "katex.min.css", integrity: KX_SRI.css })
    .then(() => add("script", { src: KATEX + "katex.min.js", integrity: KX_SRI.js }))
    .then(() => add("script", { src: KATEX + "contrib/auto-render.min.js", integrity: KX_SRI.auto }));
  return kxLoad;
}
const KX_OPTS = { delimiters: [{ left: "$$", right: "$$", display: false }, { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false }, { left: "\\[", right: "\\]", display: true }], ignoredClasses: ["map", "no-tex"], throwOnError: false };
const hasTex = (s) => /\$[^$\n]+\$|\\\(|\\\[/.test(s || "");
let texObs; const texDone = new WeakMap();
function typeset(el) {
  if (!el || !hasTex(el.textContent) || texDone.get(el) === el.textContent) return;
  loadKatex().then(() => {
    if (!el.isConnected) return;
    window.renderMathInElement(el, KX_OPTS);
    texDone.set(el, el.textContent); // a formula left half-written (unmatched $) is not retried forever
    if (texObs) texObs.takeRecords(); // our own changes are not new content
  }).catch(() => {});
}

// Builds the whole page from data/site.json (edited in /admin/).
(async () => {
  const qs = new URLSearchParams(location.search);
  let data = null, draft = false;
  if (qs.has("draft")) {
    try { data = JSON.parse(localStorage.getItem("skSiteDraft") || "null"); draft = !!data; } catch (e) { data = null; }
  }
  if (!data) {
    const r = await fetch("data/site.json?t=" + Date.now(), { cache: "no-store" });
    data = await r.json();
  }
  const root = document.documentElement;
  const ROT = data.rotate || {}, rotPick = ROT.on ? window.pickTheme(ROT.every || "day", ROT.themes || []) : null;
  if (!qs.has("theme") && (rotPick || data.theme)) root.dataset.theme = rotPick || data.theme;
  if (window.applyDesign) window.applyDesign();
  // logo in the menu bar, chosen in the admin (Colours and fonts): the SK monogram is in the page already
  { const b = document.querySelector(".bar .brand");
    if (b && data.brand === "iitg") b.outerHTML = '<img class="brand round" src="img/iitg-logo-round.png" width="40" height="40" alt="IIT Guwahati logo" title="IIT Guwahati">';
    else if (b && data.brand === "none") b.remove(); }
  if (rotPick) { const NIGHTS = { wine: "#4a1023", olive: "#2f3a1c", navy: "#0b1636", teal: "#0f3a3c", charcoal: "#262422", slate: "#2a3442", midnight: "#141a3c", plum: "#3a1d38", ocean: "#0c2f45", cosmic: "#120e1f", sage: "#34413a", espresso: "#2b1d17", journal: "#ffffff", apple: "#ffffff", spotify: "#121212", ibm: "#ffffff", vercel: "#ffffff", notion: "#0a1530", spacex: "#000000" }; const tc = document.querySelector('meta[name="theme-color"]'); if (tc && NIGHTS[rotPick]) tc.content = NIGHTS[rotPick]; }
  // design options from the admin: hero background and light/dark
  const hero = qs.get("hero") || data.hero; if (["grid", "tracks", "plain"].includes(hero)) root.dataset.hero = hero;
  const mode = qs.get("mode") || data.mode;
  if (mode === "light" || mode === "dark") {
    // turn the "follow the device" dark-mode rules off, or on for everyone
    for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (let i = rules.length - 1; i >= 0; i--) { const r = rules[i];
        if (r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText)) { if (mode === "light") sh.deleteRule(i); else r.media.mediaText = "all"; } } }
    root.style.colorScheme = mode;
  }
  if (draft) document.getElementById("draft-note").hidden = false;
  // typeface pairing chosen in the admin panel (or ?font= to preview)
  const FONTS = {
    classic: null,
    garamond: ["EB+Garamond:ital,wght@0,400;0,500;1,400", "Source+Sans+3:wght@400;500;600", '"EB Garamond"', '"Source Sans 3"'],
    fraunces: ["Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300;1,9..144,400", "Figtree:wght@400;500;600", '"Fraunces"', '"Figtree"'],
    cormorant: ["Cormorant:ital,wght@0,400;0,500;1,400", "Mulish:wght@400;500;600", '"Cormorant"', '"Mulish"'],
  };
  const fontKey = qs.get("font") || data.font || "classic", F2 = FONTS[fontKey];
  // the full designs (Journal, Apple, ...) bring their own typefaces, so the pairing applies only to colour schemes
  if (F2 && !("design" in root.dataset)) {
    const l = document.createElement("link"); l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${F2[0]}&family=${F2[1]}&display=swap`; document.head.append(l);
    root.style.setProperty("--serif", `${F2[2]}, Georgia, serif`); root.style.setProperty("--sans", `${F2[3]}, -apple-system, "Segoe UI", sans-serif`);
  }

  const $ = (id) => document.getElementById(id);
  const att = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const link = (url, inner, cls) => url ? `<a${cls ? ` class="${cls}"` : ""} href="${att(url)}">${inner}</a>` : inner;
  const P = data.profile;

  // ---------- hero ----------
  const fullName = `${P.firstName} ${P.lastName}`;
  document.title = fullName;
  $("name").innerHTML = `${P.firstName} <span>${P.lastName}</span>`;
  $("bar-name").textContent = $("sig").textContent = fullName;
  document.getElementById("static-copy")?.remove();
  $("lead").innerHTML = P.lead;
  { const av = $("avail"); if (av) { av.innerHTML = String(P.availability || "").split(/\s+·\s+/).map((x) => `<span>${x}</span>`).join('<span class="sep">·</span>'); av.hidden = !P.availability; } }
  if (P.affBadge === false) document.querySelectorAll(".pf .aff, .pf .aff-strip").forEach((e) => e.remove());
  else if ($("aff")) {  // the badge opens a strip with the affiliation; a second tap (or Esc, or a tap elsewhere) closes it
    if (P.affSince) $("aff-since").textContent = P.affSince;
    if (P.affRole) $("aff-role").textContent = P.affRole;
    if (P.affPlace) $("aff-place").textContent = P.affPlace;
    const pf = $("aff").parentElement, set = (on) => { pf.classList.toggle("open", on); $("aff").setAttribute("aria-expanded", on); };
    $("aff").onclick = (e) => { e.stopPropagation(); set(!pf.classList.contains("open")); };
    document.addEventListener("click", (e) => { if (!pf.contains(e.target)) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    // first visit only: once the opening animation is over, the strip opens by itself for a moment and closes again,
    // so visitors see that the badge opens; after that it is theirs to tap (admin: Profile)
    let touched = false; $("aff").addEventListener("click", () => { touched = true; });
    const seen = (() => { try { return localStorage.getItem("skAffDemo"); } catch (e) { return "1"; } })();
    if (P.affDemo !== false && !seen && !draft) {
      const start = "design" in document.documentElement.dataset && document.documentElement.dataset.intro !== "off" ? 3600 : 2400;
      setTimeout(() => {
        const r = pf.getBoundingClientRect();
        if (touched || document.hidden || r.bottom < 0 || r.top > innerHeight) return;
        try { localStorage.setItem("skAffDemo", "1"); } catch (e) { /* private mode: it may show again */ }
        set(true);
        setTimeout(() => { if (!touched && !pf.matches(":hover")) set(false); }, 3000);
      }, start);
    }
  }
  // light haptics on phones (admin: Animations): a short tick on Android; on iPhone (iOS 18+) the tick a settings
  // switch gives, by tapping a hidden switch. Touch screens only; desktops never vibrate.
  if ((data.motion || {}).haptics !== false && matchMedia("(pointer: coarse)").matches) {
    let ios = null;
    if (!("vibrate" in navigator)) {
      ios = document.createElement("label"); ios.setAttribute("aria-hidden", "true");
      ios.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      ios.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.append(ios);
      ios.addEventListener("click", (e) => e.stopPropagation());
    }
    const tick = () => { if (ios) ios.click(); else navigator.vibrate(8); };
    const TAPPABLE = "#aff, .nav, .dots button, #hl-pages button, #lb-prev, #lb-next, #lb-close, .chip, .topic, #filter-clear, .themes button";
    document.addEventListener("click", (e) => { if (e.isTrusted && e.target.closest(TAPPABLE)) tick(); }, true);
  }
  if (P.photo) { const im = $("portrait"); im.src = P.photo; im.alt = fullName; im.style.objectPosition = P.photoPos || ""; im.hidden = false; }
  $("links").innerHTML = (P.cv ? `<li><a class="cv" href="${att(P.cv)}" target="_blank" rel="noopener">Curriculum vitae</a></li>` : "") +
    P.links.map((l) => `<li><a href="${att(l.url)}">${l.label}</a></li>`).join("");
  $("map-caption").innerHTML = P.mapCaption || "";
  $("updated").textContent = data.updated || "";
  document.querySelectorAll("[data-blurb]").forEach((el) => { el.innerHTML = (data[el.dataset.blurb] || {}).blurb || ""; el.hidden = !el.innerHTML.trim(); });

  // ---------- research ----------
  $("research-intro").innerHTML = data.research.intro;
  $("areas").innerHTML = data.research.areas.map((a) => `<li><b>${a.title}</b><span>${a.text}</span></li>`).join("");

  // ---------- publications (newest first, numbered so the newest has the highest number) ----------
  const papers = data.publications.papers, N = papers.length;
  papers.forEach((p, i) => { p.n = N - i; });
  const TOPICS = data.topics.map((t) => ({ ...t, papers: papers.filter((p) => (p.topics || []).includes(t.id)).map((p) => p.n) }))
    .filter((t) => t.papers.length);
  const groups = [];
  papers.forEach((p) => { const g = groups[groups.length - 1]; if (g && g.year == p.year) g.items.push(p); else groups.push({ year: p.year, items: [p] }); });
  const authors = (s) => s.replace(new RegExp(`(${P.firstName[0]}\\. ${P.lastName})`, "g"), "<b>$1</b>");
  const statusOf = (p) => {
    if (p.status === "published") return p.doi ? `<a class="jr" href="https://doi.org/${att(p.doi)}">${p.journal}</a>` : `<span class="jr">${p.journal}</span>`;
    if (p.status === "accepted") return `<span class="pill acc">${p.note || "Accepted"}</span>`;
    if (p.status === "conference") return `<span class="pill conf">${p.note || "Conference proceedings"}</span>` + (p.journal ? (p.doi ? `<a class="jr" href="https://doi.org/${att(p.doi)}">${p.journal}</a>` : `<span class="jr">${p.journal}</span>`) : "");
    return `<span class="pill pre">${p.note || "Preprint"}</span>`;
  };
  $("years").innerHTML = groups.map((g) => `<div class="year"><div class="y">${g.year}</div><ol class="papers">${g.items.map((p) => `
    <li class="paper" data-n="${p.n}"><span class="n">${p.n}</span>
      <div class="ti">${p.title}</div>
      <div class="au">${authors(p.authors)}</div>
      <div class="meta">${statusOf(p)}${p.arxiv ? `<a href="https://arxiv.org/abs/${att(p.arxiv)}">arXiv:${p.arxiv}</a><a href="https://arxiv.org/pdf/${att(p.arxiv)}">PDF</a>` : ""}${p.extraUrl ? `<a href="${att(p.extraUrl)}">${p.extraLabel || "Link"}</a>` : ""}
      <span class="chips">${TOPICS.filter((t) => t.papers.includes(p.n)).map((t) => `<button type="button" class="chip" data-id="${t.id}" aria-pressed="false">${t.chip}</button>`).join("")}</span></div></li>`).join("")}</ol></div>`).join("");

  // ---------- talks ----------
  const T = data.talks;
  $("talk-list").innerHTML = T.items.map((t, i) => `<li${i === 0 ? ' class="now"' : ""}><div class="when">${t.date}</div><div class="what">${link(t.url, t.title)}</div><div class="where">${t.flag ? t.flag + " " : ""}${t.place}${t.kind ? ` <span class="pill k kind">${t.kind}</span>` : ""}</div></li>`).join("");
  $("schools-h").hidden = !T.schools.length;
  $("school-list").innerHTML = T.schools.map((t) => `<li><div class="when">${t.date}</div><div class="what">${link(t.url, t.title)}</div><div class="where">${t.place}</div></li>`).join("");

  // ---------- photos: highlights, gallery, group (each hidden until it has something) ----------
  const LB = [];  // every enlargeable picture, in page order
  let lbGroup = 0;  // pictures that belong together (one highlight card, the gallery, the group photos)
  const lbBtn = (src, cap, cls, desc) => { LB.push({ src, cap, desc, g: lbGroup }); return `<button type="button" class="${cls || ""}" data-lb="${LB.length - 1}" aria-label="Enlarge: ${att(words(cap))}"><img data-src="${att(src)}" alt="${att(words(cap))}" decoding="async"></button>`; };
  const plain = (h) => String(h ?? "").replace(/<[^>]+>/g, "");
  // shorten without cutting a $…$ formula in half
  const short = (h, n) => { const t = plain(h); if (t.length <= n) return t; let c = t.slice(0, n); const re = /\$\$[^$]+\$\$|\$[^$]+\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g; let end = 0; while (re.exec(c)) end = re.lastIndex; const rest = c.slice(end).search(/\$|\\[[(]/); if (rest >= 0) c = c.slice(0, end + rest); return c.trimEnd() + "…"; };
  // words for alt text and tooltips: $Z/\gamma$ becomes Z/γ
  const GK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", nu: "ν", pi: "π", sigma: "σ", tau: "τ", phi: "φ", chi: "χ", psi: "ψ", omega: "ω", Lambda: "Λ", Gamma: "Γ", Delta: "Δ", ell: "ℓ" };
  const words = (h) => plain(h).replace(/\$([^$]*)\$/g, (m, x) => x.replace(/\\([A-Za-z]+)\s?/g, (m2, w) => GK[w] || w).replace(/[{}^_]/g, ""));
  const H = (data.highlights || {}).items || [];
  if (H.length) {
    $("highlights").hidden = false; document.querySelector('a[href="#highlights"]').hidden = false;
    const HD = data.highlights || {};
    if (HD.perRow) $("highlights").style.setProperty("--hl-want", Math.min(4, Math.max(2, +HD.perRow)));
    const plotMs = Math.max(3, Number(HD.delay) || 10) * 1000, rowMs = Math.max(5, Number(HD.rowDelay) || 12) * 1000;
    $("hl-list").innerHTML = H.map((h) => {
      lbGroup++;
      const p = papers.find((x) => x.arxiv && x.arxiv === h.arxiv);
      const S = (h.slides && h.slides.length ? h.slides : [{ image: h.image, title: h.title, text: h.text }]).filter((x) => x.image || x.title);
      const many = S.length > 1;
      return `<li class="hl-card"><div class="hl-stage"><div class="hl-track">${S.map((x) => `<div class="hl-slide">${x.image ? lbBtn(x.image, x.title, "pic", x.text) : ""}</div>`).join("")}</div>${many ? `<button type="button" class="nav prev" aria-label="Previous plot">‹</button><button type="button" class="nav next" aria-label="Next plot">›</button>` : ""}</div>
        <div class="tx"><div class="hl-caps" aria-live="polite">${S.map((x, i) => `<div class="cap"${i ? ' aria-hidden="true"' : ""}><h3>${x.title || ""}</h3><p>${x.text || ""}</p></div>`).join("")}</div>
        ${many ? `<div class="dots">${S.map((_, i) => `<button type="button" aria-label="Show plot ${i + 1}"></button>`).join("")}</div>` : ""}
        ${p ? `<a class="from" href="#publications" data-paper="${p.n}">From paper [${p.n}]: ${short(p.title, 70)}</a>` : ""}</div></li>`;
    }).join("");
    // everything here moves on its own (no manual sliding); it waits while the mouse is over the section
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches || HD.auto === false, sec = $("highlights");
    // pause only while the mouse is on a card (to read it), not anywhere over the section
    let hover = null; document.querySelectorAll(".hl-card").forEach((c) => { c.addEventListener("mouseenter", () => hover = c); c.addEventListener("mouseleave", () => { if (hover === c) hover = null; }); });
    const onScreen = () => { const r = sec.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
    const idle = (card) => (card ? hover !== card : !hover) && !document.hidden && onScreen() && !$("lb").open;
    // photos inside each card
    document.querySelectorAll(".hl-card").forEach((card, k) => {
      const caps = [...card.querySelectorAll(".cap")], dots = [...card.querySelectorAll(".dots button")], track = card.querySelector(".hl-track");
      let at = 0, held = 0;
      const go = (i) => {
        at = (i + caps.length) % caps.length; track.style.transform = `translateX(-${at * 100}%)`;
        caps.forEach((c, j) => { c.classList.toggle("on", j === at); c.setAttribute("aria-hidden", j !== at); });
        dots.forEach((d, j) => d.toggleAttribute("aria-current", j === at));
      };
      go(0);
      dots.forEach((d, j) => d.onclick = () => { go(j); held = Date.now(); });
      if (caps.length > 1) { card.querySelector(".nav.prev").onclick = () => { go(at - 1); held = Date.now(); }; card.querySelector(".nav.next").onclick = () => { go(at + 1); held = Date.now(); }; }  // after a click, wait a full interval before moving on
      if (caps.length > 1 && !still) setTimeout(() => setInterval(() => { if (idle(card) && Date.now() - held >= plotMs) go(at + 1); }, plotMs), (k % 3) * 1500);
    });
    // the row of cards: newest first, moves one card along, then back to the start
    const row = $("hl-list"), n = H.length;
    let first = 0;
    const perView = () => Math.max(1, Math.round(row.clientWidth / row.children[0].getBoundingClientRect().width));
    const pages = $("hl-pages");
    const marks = () => { const m = Math.max(1, n - perView() + 1); if (pages.querySelectorAll(".pg").length !== m) { pages.innerHTML = `<button type="button" class="step" aria-label="Previous highlights">‹</button>` + Array.from({ length: m }, (_, i) => `<button type="button" class="pg" aria-label="Show highlight ${i + 1}"></button>`).join("") + `<button type="button" class="step" aria-label="Next highlights">›</button>`;
      const pg = [...pages.querySelectorAll(".pg")], st = pages.querySelectorAll(".step");
      pg.forEach((d, i) => d.onclick = () => { first = i; place(); held = Date.now(); });
      st[0].onclick = () => { first = first > 0 ? first - 1 : m - 1; place(); held = Date.now(); };
      st[1].onclick = () => { first = first < m - 1 ? first + 1 : 0; place(); held = Date.now(); }; }
      pages.hidden = m < 2; [...pages.querySelectorAll(".pg")].forEach((d, i) => d.toggleAttribute("aria-current", i === first)); };
    let held = 0;
    const place = () => { marks(); const c = row.children[first]; row.style.transform = c ? `translateX(-${c.offsetLeft - row.children[0].offsetLeft}px)` : ""; };
    addEventListener("resize", () => { first = Math.min(first, Math.max(0, n - perView())); place(); });
    place();
    if (!still) setInterval(() => { if (!idle() || n <= perView() || Date.now() - held < rowMs) return; first = first + 1 > n - perView() ? 0 : first + 1; place(); }, rowMs);
  }
  // photo slider used by the gallery and the group photos: one photo at a time, arrows, dots, swipe,
  // moves on every 5 s; pauses on hover or keyboard focus, and for 10 s after the visitor takes control
  const slider = (box, items, cap, what, opt = {}) => {
    const n = items.length, single = n < 2; lbGroup++;
    box.innerHTML = `<ul class="track">${items.map((g, i) => `<li aria-roledescription="slide" aria-label="${i + 1} of ${n}"><figure style="margin:0">${lbBtn(g.src, plain(g.caption) || what)}${cap(g) ? `<figcaption>${cap(g)}</figcaption>` : ""}</figure></li>`).join("")}</ul>`
      + (single ? "" : `<button type="button" class="nav prev" aria-label="Previous photo">‹</button><button type="button" class="nav next" aria-label="Next photo">›</button><div class="dots">${items.map((_, i) => `<button type="button" aria-label="Show photo ${i + 1}"></button>`).join("")}</div>`);
    box.hidden = false;
    if (single) return;
    const track = box.querySelector(".track"), dots = [...box.querySelectorAll(".dots button")];
    const at = () => Math.round(track.scrollLeft / track.clientWidth);
    const go = (i) => track.scrollTo({ left: ((i + n) % n) * track.clientWidth });
    const mark = () => dots.forEach((d, i) => d.toggleAttribute("aria-current", i === at()));
    track.addEventListener("scroll", () => requestAnimationFrame(mark)); mark();
    let hover = false, held = 0; const hold = () => { held = Date.now(); };
    box.querySelector(".prev").onclick = () => { go(at() - 1); hold(); }; box.querySelector(".next").onclick = () => { go(at() + 1); hold(); };
    dots.forEach((d, i) => d.onclick = () => { go(i); hold(); });
    box.addEventListener("mouseenter", () => { hover = true; }); box.addEventListener("mouseleave", () => { hover = false; });
    box.addEventListener("touchstart", hold, { passive: true });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // the next photo is random (never the same one twice in a row) when opt.random is set
    const next = () => { if (!opt.random) return at() + 1; let k; do { k = Math.floor(Math.random() * n); } while (k === at()); return k; };
    if (opt.random) requestAnimationFrame(() => { track.style.scrollBehavior = "auto"; go(Math.floor(Math.random() * n)); track.style.scrollBehavior = ""; });
    setInterval(() => {
      const r = box.getBoundingClientRect();
      if (hover || document.hidden || Date.now() - held < 10000 || box.querySelector(":focus-visible") || r.bottom < 0 || r.top > innerHeight) return;
      go(next());
    }, opt.ms || 5000);
  };
  const G = (data.gallery || {}).items || [];
  if (G.length) {
    $("gallery").hidden = false; document.querySelector('a[href="#gallery"]').hidden = false;
    slider($("gal-list"), G, (g) => (g.caption || "") + (g.place || g.date ? `<small>${[g.place, g.date].filter(Boolean).join(", ")}</small>` : ""), "Photo", { random: (data.gallery || {}).order !== "listed", ms: Math.max(2, Number((data.gallery || {}).delay) || 5) * 1000 });
  }
  // large view with previous / next
  const lb = $("lb"); let lbAt = 0;
  // previous / next stay inside the item that was opened
  const lbSet = () => LB.map((x, i) => i).filter((i) => LB[i].g === LB[lbAt].g);
  const lbShow = (i) => { lbAt = i; $("lb-img").src = LB[i].src; $("lb-img").alt = words(LB[i].cap); $("lb-cap").innerHTML = LB[i].desc ? `<h3>${LB[i].cap || ""}</h3><p>${LB[i].desc}</p>` : (LB[i].cap || ""); lb.classList.toggle("rich", !!LB[i].desc); $("lb-prev").hidden = $("lb-next").hidden = lbSet().length < 2; };
  const lbStep = (d) => { const set = lbSet(), k = set.indexOf(lbAt); lbShow(set[(k + d + set.length) % set.length]); };
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-lb]"); if (b) { lbShow(+b.dataset.lb); lb.showModal(); } });
  $("lb-prev").onclick = () => lbStep(-1); $("lb-next").onclick = () => lbStep(1); $("lb-close").onclick = () => lb.close();
  lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });
  lb.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") lbStep(-1); if (e.key === "ArrowRight") lbStep(1); });

  // ---------- education ----------
  const ini = (nm) => nm.replace(/^(Dr|Prof)\.?\s+/, "").split(/[\s,]+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").slice(0, 2);
  const eduCard = (e) => `<li>${e.logo ? `<span class="logo"><img src="${att(e.logo)}" alt="${att(e.place)} logo" width="96" height="96"></span>` : `<span class="logo mono" aria-hidden="true">${ini(e.place)}</span>`}<div class="when">${e.when}</div><div class="what">${e.degree}</div><div class="where">${e.place}</div>${e.note ? `<div class="note">${e.note}</div>` : ""}</li>`;
  $("edu-list").innerHTML = data.education.items.map(eduCard).join("");
  { const V = (data.visits || {}).items || []; if ($("visits") && V.length) { $("visit-list").innerHTML = V.map(eduCard).join(""); $("visits").hidden = false; } }
  // ---------- awards, teaching and tools ----------
  { const Hn = data.honours || {}, a = Hn.awards || [], t = Hn.teaching || [];
    const li = (x) => `<li>${x.when ? `<span class="when">${x.when}</span>` : ""}${x.text}</li>`;
    if ($("honours") && (a.length || t.length)) {
      $("hon-awards").innerHTML = a.map((x) => `<li>${x.when ? `<div class="when">${x.when}</div>` : ""}<div class="what">${x.text}</div></li>`).join(""); $("hon-awards").parentElement.hidden = !a.length;
      $("hon-teach").innerHTML = t.map((x, i) => `<li${i === 0 ? ' class="now"' : ""}>${x.when ? `<div class="when">${x.when}</div>` : ""}<div class="what">${x.text}</div></li>`).join(""); $("hon-tnote").textContent = Hn.teachingNote || ""; $("hon-tnote").hidden = !Hn.teachingNote; $("hon-teach").parentElement.hidden = !t.length;
      $("honours").hidden = false; } }

  // ---------- group ----------
  const SUPS = data.group.supervisors || (data.group.supervisor ? [data.group.supervisor] : []);
  // round photos open the full, uncropped picture when clicked
  const zoomable = (full, cap) => { lbGroup++; LB.push({ src: full, cap, g: lbGroup }); return LB.length - 1; };
  if (P.photo) { const im = $("portrait"); im.dataset.lb = zoomable(P.photoFull || P.photo, fullName); im.tabIndex = 0; im.setAttribute("role", "button"); im.setAttribute("aria-label", "Show full photo"); im.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); im.click(); } }); }
  $("sup").innerHTML = SUPS.map((S) => `<div class="sup">${S.photo ? `<button type="button" class="phb" data-lb="${zoomable(S.photoFull || S.photo, S.name)}" aria-label="Show full photo of ${att(S.name)}"><img class="ph" src="${att(S.photo)}" alt="${att(S.name)}" style="object-position:${att(S.photoPos || "center")}"></button>` : `<span class="av" aria-hidden="true">${ini(S.name)}</span>`}<div><div class="role">${S.role || ""}</div><div class="nm">${S.name}</div><div class="aff">${S.affiliation || ""}</div><div>${S.inspire ? `<a href="${att(S.inspire)}">INSPIRE-HEP</a>` : ""}${S.scholar ? `<a href="${att(S.scholar)}">Google Scholar</a>` : ""}</div></div></div>`).join("");
  const MEM = data.group.members || []; $("members").hidden = !MEM.length;
  $("members").innerHTML = MEM.map((m) => `<li><span class="av" aria-hidden="true">${ini(m.name)}</span>${m.url ? `<a href="${att(m.url)}">${m.name}<span class="sub">${/inspirehep/.test(m.url) ? "INSPIRE-HEP" : "Profile"}</span></a>` : `<span class="nm">${m.name}</span>`}</li>`).join("");

  // ---------- projects ----------
  const F = data.projects.featured;
  $("featured").innerHTML = `<div><h3>${F.title}</h3><p>${F.text}</p>${F.points.length ? `<ul>${F.points.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
    <ul class="links">${F.links.map((l, i) => `<li><a${i === 0 ? ' class="cv"' : ""} href="${att(l.url)}">${l.label}</a></li>`).join("")}</ul></div>
    ${F.badge ? `<div class="badge">${F.badge}<small>${F.badgeLabel || ""}</small></div>` : ""}`;
  $("earlier-h").hidden = !data.projects.earlier.length;
  $("earlier-list").innerHTML = data.projects.earlier.map((e) => `<li><div class="when">${e.when}</div><div class="what">${e.title}</div><div class="where">${e.where}</div></li>`).join("");

  // ---------- contact ----------
  const boxes = [];
  (data.contact.items || []).forEach((c) => { const b = c.box && boxes.find((x) => x.name === c.box); if (b) b.items.push(c); else boxes.push({ name: c.box || "", items: [c] }); });
  const ext = (u) => /^https?:/.test(u) ? ' target="_blank" rel="noopener"' : "";
  const row = (c, solo) => {
    if (solo) return `<div class="lab">${c.label}</div>${c.url ? `<a href="${att(c.url)}"${ext(c.url)}>${c.value}</a>` : `<div class="v">${c.value}</div>`}`;
    if (!c.label && c.url) return `<a class="more" href="${att(c.url)}"${ext(c.url)}>${c.value}</a>`;
    return `<div class="row">${c.label ? `<span class="k">${c.label}</span>` : ""}${c.url ? `<a href="${att(c.url)}"${ext(c.url)}>${c.value}</a>` : `<div class="v">${c.value}</div>`}</div>`;
  };
  $("contact-list").innerHTML = boxes.map((b) => b.name
    ? `<div class="cbox"><div class="lab">${b.name}</div>${b.items.map((c) => row(c)).join("")}</div>`
    : b.items.map((c) => `<div class="cbox">${row(c, true)}</div>`).join("")).join("");

  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-paper]"); if (!a) return;
    const li = document.querySelector(`.paper[data-n="${a.dataset.paper}"]`); if (!li) return;
    e.preventDefault(); li.scrollIntoView({ block: "center", behavior: "smooth" });
    li.style.background = "var(--amber-soft)"; setTimeout(() => { li.style.background = ""; }, 2200);
  });
  // ---------- energy-scale map ----------
  const LO = -0.5, HI = 4.5, MW = 80.4;
  const t = (E) => Math.min(1, Math.max(0, (Math.log10(E) - LO) / (HI - LO)));
  const refs = (p) => ` [${p.join(", ")}]`;
  const box = $("map");
  const defs = `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  const ticks = [[1, "1 GeV"], [10, "10 GeV"], [100, "100 GeV"], [1000, "1 TeV"], [10000, "10 TeV"]];
  const topicAttrs = (tp) => `class="topic" data-id="${tp.id}" tabindex="0" role="button" aria-pressed="false" aria-label="${att(tp.label)}, papers${refs(tp.papers)}"`;
  const ONMAP = TOPICS.filter((x) => x.map !== false);
  const points = ONMAP.filter((x) => !x.energyTo), ranges = ONMAP.filter((x) => x.energyTo);

  function horizontal() {
    const X = (E) => 80 + t(E) * 1040, xw = X(MW), ax = 280, ROWS = [240, 205, 170];
    // place labels right to left, lowest free row first, so no label crosses another label or a stem
    const placed = [];
    for (const tp of [...points].sort((a, b) => b.energy - a.energy)) {
      const x = X(tp.energy), w = (tp.label + refs(tp.papers)).length * 9.6, end = x + w > 1150;
      const lo = end ? x - 10 - w : x + 10, hi = end ? x - 10 : x + 10 + w;
      let row = ROWS[ROWS.length - 1];
      for (const r of ROWS) {
        const clash = placed.some((q) => (q.row === r && lo < q.hi + 16 && hi > q.lo - 16) || (q.row > r && x > q.lo - 6 && x < q.hi + 6) || (q.row < r && q.x > lo - 6 && q.x < hi + 6));
        if (!clash) { row = r; break; }
      }
      placed.push({ tp, x, w, end, lo, hi, row });
    }
    let s = `<svg viewBox="0 0 1200 390" xmlns="http://www.w3.org/2000/svg">${defs}
      <rect x="40" y="60" width="${xw - 44}" height="268" rx="14" style="fill:var(--band-1);stroke:var(--band-line)"/>
      <rect x="${xw + 4}" y="60" width="${1156 - xw}" height="268" rx="14" style="fill:var(--band-2);stroke:var(--band-line)"/>
      <text x="62" y="96" class="t-band">Low-energy EFT</text>
      <text x="${xw + 26}" y="96" class="t-band">SMEFT</text>
      <text x="1136" y="96" text-anchor="end" class="t-sub">heavy states integrated out</text>
      <line x1="1120" y1="124" x2="98" y2="124" style="stroke:var(--track)" stroke-width="2"/>
      <line class="flow" x1="1120" y1="124" x2="98" y2="124"/>
      <path d="M84 124 l16 -8 v16 z" fill="var(--glow)"/>
      <text x="${(xw + 1120) / 2}" y="150" text-anchor="middle" class="t-acc">renormalisation-group running</text>
      <text x="${(98 + xw) / 2}" y="150" text-anchor="middle" class="t-acc">running in LEFT</text>
      <line x1="${xw}" y1="44" x2="${xw}" y2="270" stroke="var(--glow-amber)" stroke-width="1.5" stroke-dasharray="5 6" opacity=".8"/>
      <circle cx="${xw}" cy="124" r="9" fill="var(--night)" stroke="var(--glow-amber)" stroke-width="3" filter="url(#glow)"/>
      <text x="${xw}" y="34" text-anchor="middle" class="t-amb">matching at the electroweak scale</text>
      <line class="axis" x1="56" y1="${ax}" x2="1150" y2="${ax}" stroke-width="2"/>
      <path d="M1160 ${ax} l-14 -7 v14 z" fill="var(--night-sub)"/>
      <text x="1150" y="366" text-anchor="end" class="t-sub">energy scale (log)</text>`;
    for (const [E, l] of ticks) s += `<line class="axis" x1="${X(E)}" y1="${ax - 6}" x2="${X(E)}" y2="${ax + 6}" stroke-width="2"/><text x="${X(E)}" y="${ax + 28}" text-anchor="middle" class="t-sub">${l}</text>`;
    ranges.forEach((tp, i) => {
      const a = X(tp.energy), b = X(tp.energyTo), w = (tp.label + refs(tp.papers)).length * 9.6, y0 = 332 + i * 0;
      s += `<g ${topicAttrs(tp)}><rect class="hl" x="${(a + b) / 2 - w / 2 - 10}" y="${y0 - 6}" width="${w + 20}" height="48" rx="8" fill="transparent"/>
        <path class="bracket" d="M${a} ${y0} v10 H${b} v-10" fill="none" stroke-width="2"/>
        <text x="${(a + b) / 2}" y="${y0 + 34}" text-anchor="middle">${tp.label}${refs(tp.papers)}</text></g>`;
    });
    for (const q of placed) {
      const { tp, x, w, end, row: y } = q;
      s += `<g ${topicAttrs(tp)}><rect class="hl" x="${end ? x - 18 - w : x - 6}" y="${y - 16}" width="${w + 24}" height="30" rx="8" fill="transparent"/>
        <rect x="${x - 14}" y="${ax - 14}" width="28" height="28" fill="transparent"/>
        <line class="stem" x1="${x}" y1="${y + 8}" x2="${x}" y2="${ax}"/>
        <circle class="dot" cx="${x}" cy="${ax}" r="7" filter="url(#glow)"/>
        <text x="${end ? x - 10 : x + 10}" y="${y + 5}" text-anchor="${end ? "end" : "start"}">${tp.label}${refs(tp.papers)}</text></g>`;
    }
    return s + "</svg>";
  }

  // phones: energy runs up the screen
  function vertical() {
    const Y = (E) => 620 - t(E) * 540, yw = Y(MW), ax = 88;
    let s = `<svg viewBox="0 0 380 670" xmlns="http://www.w3.org/2000/svg">${defs}
      <rect x="8" y="${yw + 3}" width="364" height="${640 - yw}" rx="12" style="fill:var(--band-1);stroke:var(--band-line)"/>
      <rect x="8" y="24" width="364" height="${yw - 27}" rx="12" style="fill:var(--band-2);stroke:var(--band-line)"/>
      <text x="364" y="54" text-anchor="end" class="t-band" style="font-size:22px">SMEFT</text>
      <text x="364" y="628" text-anchor="end" class="t-band" style="font-size:22px">Low-energy EFT</text>
      <line x1="21" y1="70" x2="21" y2="596" style="stroke:var(--track)" stroke-width="2"/>
      <line class="flow" x1="21" y1="70" x2="21" y2="596"/>
      <path d="M21 610 l-7 -14 h14 z" fill="var(--glow)"/>
      <line x1="40" y1="${yw}" x2="372" y2="${yw}" stroke="var(--glow-amber)" stroke-width="1.5" stroke-dasharray="5 5" opacity=".8"/>
      <circle cx="21" cy="${yw}" r="7" fill="var(--night)" stroke="var(--glow-amber)" stroke-width="3"/>
      <text x="364" y="${yw - 9}" text-anchor="end" class="t-amb" style="font-size:12.5px">matching at the electroweak scale</text>
      <line class="axis" x1="${ax}" y1="636" x2="${ax}" y2="40" stroke-width="2"/>
      <path d="M${ax} 30 l-6 12 h12 z" fill="var(--night-sub)"/>
      <text x="24" y="656" class="t-sub" style="font-size:12px">RG running downwards, energy (log) upwards</text>`;
    for (const [E, l] of ticks) s += `<line class="axis" x1="${ax - 5}" y1="${Y(E)}" x2="${ax + 5}" y2="${Y(E)}" stroke-width="2"/><text x="${ax - 9}" y="${Y(E) + 4}" text-anchor="end" class="t-sub" style="font-size:13px">${l}</text>`;
    ranges.forEach((tp, i) => {
      const a = Y(tp.energy), b = Y(tp.energyTo), bx = 354 - i * 18;
      s += `<g ${topicAttrs(tp)}><rect class="hl" x="${bx - 60}" y="${b - 28}" width="80" height="${a - b + 34}" rx="6" fill="transparent"/>
        <path class="bracket" d="M${bx} ${a} h10 V${b} h-10" fill="none" stroke-width="2"/>
        <text x="${bx + 14}" y="${b - 10}" text-anchor="end" style="font-size:14px">${tp.chip}${refs(tp.papers)}</text></g>`;
    });
    // labels: keep clear of the matching line and at least 22 apart
    const lab = points.map((tp) => { const y = Y(tp.energy); return { tp, y, ly: Math.abs(y - yw) < 18 ? yw + 20 : y }; }).sort((a, b) => b.ly - a.ly);
    for (let i = 1; i < lab.length; i++) if (lab[i].ly > lab[i - 1].ly - 22) lab[i].ly = lab[i - 1].ly - 22;
    for (const { tp, y, ly } of lab) {
      s += `<g ${topicAttrs(tp)}><rect class="hl" x="${ax - 12}" y="${ly - 14}" width="${(tp.label + refs(tp.papers)).length * 8 + 36}" height="26" rx="6" fill="transparent"/>
        <line class="stem" x1="${ax}" y1="${y}" x2="${ax + 14}" y2="${ly - 1}"/>
        <circle class="dot" cx="${ax}" cy="${y}" r="7" filter="url(#glow)"/>
        <text x="${ax + 20}" y="${ly + 5}" style="font-size:15px">${tp.label}${refs(tp.papers)}</text></g>`;
    }
    return s + "</svg>";
  }

  // ---------- topic highlighting ----------
  const wrap = $("papers"), filter = $("filter");
  let active = null;
  function select(id, scroll) {
    active = active === id ? null : id;
    const tp = TOPICS.find((x) => x.id === active);
    document.querySelectorAll(".topic, .chip").forEach((g) => { const on = g.dataset.id === active; g.classList.toggle("on", on); g.setAttribute("aria-pressed", on); });
    wrap.classList.toggle("filtered", !!tp);
    wrap.querySelectorAll(".paper").forEach((li) => li.classList.toggle("hit", !!tp && tp.papers.includes(+li.dataset.n)));
    filter.classList.toggle("on", !!tp);
    $("filter-text").textContent = tp ? `Showing ${tp.papers.length === 1 ? "the paper" : "papers"} on ${tp.chip.toLowerCase().replace("fcc-ee", "the FCC-ee").replace("edms", "electric dipole moments").replace("gravity & quantum", "gravity and quantum entanglement")}.` : "";
    if (tp && scroll) filter.scrollIntoView({ block: "start" });
  }
  function wire(el, scroll) {
    el.addEventListener("click", () => select(el.dataset.id, scroll));
    if (el.tagName !== "BUTTON") el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(el.dataset.id, scroll); } });
  }
  let narrow = box.clientWidth < 640;
  function draw() {
    box.innerHTML = narrow ? vertical() : horizontal();
    box.querySelectorAll(".topic").forEach((g) => { wire(g, true); const on = g.dataset.id === active; g.classList.toggle("on", on); g.setAttribute("aria-pressed", on); });
  }
  document.querySelectorAll(".chip").forEach((c) => wire(c, false));
  $("filter-clear").onclick = () => { if (active) select(active, false); };
  new ResizeObserver(() => { const n = box.clientWidth < 640; if (n !== narrow) { narrow = n; draw(); } }).observe(box);
  draw();

  // pictures in highlight cards and sliders load only when their card comes near the screen
  // (browsers otherwise fetch every hidden slide on the first visit)
  const wake = (g, near) => { if (!g) return; g.querySelectorAll("img[data-src]").forEach((im) => { im.src = im.dataset.src; im.removeAttribute("data-src"); }); if (!near && g.matches(".hl-card")) wake(g.nextElementSibling, true); };
  const lazyGroups = new Set([...document.querySelectorAll("img[data-src]")].map((im) => im.closest(".hl-card, .slider, li, figure") || im.parentElement));
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { wake(e.target); io.unobserve(e.target); } }), { rootMargin: "700px 0px" });
    lazyGroups.forEach((g) => io.observe(g));
  } else lazyGroups.forEach((g) => wake(g));
  // opening the enlarged view, printing, or a jump link: make sure nothing is left blank
  window.addEventListener("beforeprint", () => lazyGroups.forEach((g) => wake(g)));
  // colour preview picker, shown only when a ?theme= link is used
  if (root.hasAttribute("data-preview")) {
    const pk = document.querySelector(".themes"), cur = root.dataset.theme;
    pk.hidden = false; pk.querySelectorAll("a").forEach((a) => { if (a.getAttribute("href") === "?theme=" + cur) a.setAttribute("aria-current", "true"); });
  }
  // visitor counting (GoatCounter), not for previews or local copies
  const gc = (data.analytics || {}).goatcounter;
  if (gc && !draft && /github\.io$/.test(location.hostname)) {
    const sc = document.createElement("script"); sc.async = true; sc.src = "https://gc.zgo.at/count.js";
    sc.dataset.goatcounter = `https://${gc}.goatcounter.com/count`; document.body.append(sc);
  }
  // one ring: a number in the middle, an arc for part/of, a label and a short note below
  const ring = (val, part, of, key, sub) => {
    // big numbers shrink to fit the ring; from 10,000 they read 12.3k
    const shown = val >= 10000 ? (val / 1000).toFixed(val >= 100000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(val);
    const C = 2 * Math.PI * 42, f = of > 0 ? Math.max(0, Math.min(1, part / of)) : 0;
    return `<li title="${att(sub)}"><div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="42" fill="none" stroke-width="7"/><circle class="arc" cx="50" cy="50" r="42" fill="none" stroke-width="7" stroke-dasharray="0 ${C}" data-to="${(f * C).toFixed(1)} ${C}"/></svg><b data-len="${shown.length}">${shown}</b></div><span class="k">${key}</span><span class="sub">${sub}</span></li>`;
  };
  const fillRings = (ul) => requestAnimationFrame(() => requestAnimationFrame(() => ul.querySelectorAll(".arc").forEach((c) => c.setAttribute("stroke-dasharray", c.dataset.to))));
  // talks: how many, in how many countries, and schools, counted from the list itself
  const TS = $("talk-stats"), TK = data.talks || {};
  if (TS && TK.showStats !== false) {
    const items = TK.items || [], talks = items.filter((t) => !/poster/i.test(t.kind || "")), schools = (TK.schools || []).length;
    const flags = [...items, ...(TK.schools || [])].map((t) => t.flag).filter(Boolean);
    const count = {}; flags.forEach((f) => (count[f] = (count[f] || 0) + 1));
    const home = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    const nameOf = (f) => { try { const cc = [...f].map((c) => String.fromCharCode(c.codePointAt(0) - 127397)).join(""); return new Intl.DisplayNames(["en"], { type: "region" }).of(cc); } catch (e) { return f; } };
    const countries = Object.keys(count), abroad = talks.filter((t) => t.flag && t.flag !== home).length;
    if (talks.length || schools) {
      const ul = TS.querySelector(".rings");
      ul.innerHTML = ring(talks.length, abroad, talks.length, "Talks", home ? `${abroad} outside ${nameOf(home)}` : "given")
        + ring(countries.length, countries.length - (home ? 1 : 0), countries.length, "Countries", countries.length <= 4 || !home ? countries.map(nameOf).join(", ") : `${countries.length - 1} outside ${nameOf(home)}`)
        + ring(schools, 1, 1, "Schools", "and workshops");
      ul.setAttribute("aria-label", `${talks.length} talks in ${countries.length} countries, ${schools} schools and workshops`);
      TS.hidden = false; fillRings(ul);
    }
  }
  // live paper, citation and h-index counts from INSPIRE (backup: the copy saved by the daily update)
  const CI = $("cites"), PUBS = data.publications || {};
  if (CI && PUBS.showStats !== false) {
    const aid = ((P.links || []).map((l) => (l.url || "").match(/inspirehep\.net\/authors\/(\d+)/)).find(Boolean) || [])[1];
    const put = (s, live) => {
      if (!s || !s.papers) return;
      const pub = s.published != null ? s.published : PUBS.papers ? PUBS.papers.filter((p) => p.status === "published").length : 0;
      const ul = CI.querySelector(".rings");
      ul.innerHTML = ring(s.papers, pub, s.papers, "Papers", `${pub} in journals`)
        + ring(s.citations, 1, 1, "Citations", "across all papers")
        + ring(s.h, s.h, s.papers, "h-index", `out of ${s.papers} papers`);
      ul.setAttribute("aria-label", `${s.papers} papers, ${s.citations} citations, h-index ${s.h}`);
      const when = live ? "Live from" : `From ${new Date(s.asOf + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })},`;
      CI.querySelector(".cites-src").innerHTML = `${when} <a href="https://inspirehep.net/authors/${aid}?ui-citation-summary=true">INSPIRE-HEP</a>.`;
      CI.hidden = false;
      fillRings(ul);
    };
    put(PUBS.stats, false);
    if (aid) {
      const hIdx = (c) => c.sort((a, b) => b - a).filter((v, i) => v >= i + 1).length;
      fetch(`https://inspirehep.net/api/literature?q=authors.recid%3A${aid}&size=250&fields=citation_count,publication_info.journal_title`, { headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((j) => { const H = j.hits.hits.map((x) => x.metadata), a = H.map((m) => m.citation_count || 0);
          put({ papers: j.hits.total, published: H.filter((m) => (m.publication_info || []).some((p) => p.journal_title)).length, citations: a.reduce((x, y) => x + y, 0), h: hIdx(a)}, true); })
        .catch(() => {}); // keep the saved copy
    }
  }
  // Google Analytics, same rule: only on the live site
  const ga = (data.analytics || {}).ga;
  if (ga && /^G-[A-Z0-9]{4,}$/.test(ga) && !draft && /github\.io$/.test(location.hostname)) {
    const sc = document.createElement("script"); sc.async = true; sc.src = "https://www.googletagmanager.com/gtag/js?id=" + ga; document.head.append(sc);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    gtag("js", new Date()); gtag("config", ga);
  }
  // sections switched off in the admin panel
  (data.hide || []).forEach((id) => { const s = $(id); if (s && s.tagName === "SECTION") s.hidden = true; const a = document.querySelector(`.bar nav a[href="#${id}"]`); if (a) a.hidden = true; });
  // mark the section in view in the top bar
  const navLinks = [...document.querySelectorAll(".bar nav a")];
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) navLinks.forEach((a) => a.toggleAttribute("aria-current", a.getAttribute("href") === "#" + e.target.id)); }), { rootMargin: "-35% 0px -60% 0px" });
  document.querySelectorAll("main section").forEach((s) => io.observe(s));
  // phones: keep the highlighted menu item in view, and fade the edge that has more items
  const nav = document.querySelector(".bar nav");
  if (nav) {
    const edges = () => { nav.classList.toggle("more-l", nav.scrollLeft > 4); nav.classList.toggle("more-r", nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4); };
    nav.addEventListener("scroll", edges, { passive: true }); addEventListener("resize", edges); edges();
    new MutationObserver(() => {
      const a = nav.querySelector("a[aria-current]"); if (!a || nav.scrollWidth <= nav.clientWidth) return;
      const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (r.left < n.left + 24 || r.right > n.right - 24) nav.scrollTo({ left: nav.scrollLeft + r.left - n.left - (n.width - r.width) / 2, behavior: "smooth" });
    }).observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
  }
  // maths: typeset the page now, and anything that changes later (sliders, enlarged view)
  typeset(document.body);
  texObs = new MutationObserver((ms) => { const els = new Set(); ms.forEach((m) => { const t = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (t && !t.closest(".katex")) els.add(t); }); els.forEach(typeset); });
  texObs.observe(document.body, { subtree: true, childList: true, characterData: true });
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
})().catch((err) => {
  // if anything fails part-way, say so instead of leaving a half-built page
  console.error(err);
  const n = document.getElementById("load-fail"); if (n) n.hidden = false;
});
