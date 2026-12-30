const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
const KX_SRI = { css: "sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+", js: "sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg", auto: "sha384-43gviWU0YVjaDtb/GhzOouOXtZMP/7XUzwPTstBeZFe/+rCMvRwr4yROQP43s0Xk" };
let kxLoad;
// LaTeX between $…$ or $$…$$ (both inline); KaTeX is fetched only when some text uses it
function loadKatex() {
  if (kxLoad) return kxLoad;
  const add = (tag, attrs) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), attrs, { crossOrigin: "anonymous", onload: ok, onerror: no }); document.head.append(e); });
  kxLoad = add("link", { rel: "stylesheet", href: KATEX + "katex.min.css", integrity: KX_SRI.css })
    .then(() => add("script", { src: KATEX + "katex.min.js", integrity: KX_SRI.js }))
    .then(() => add("script", { src: KATEX + "contrib/auto-render.min.js", integrity: KX_SRI.auto }));
  return kxLoad;
}

// Website admin: edit data/site.json and publish it to GitHub in one commit.
(() => {
  const REPO = "SubhajitIITG/SubhajitIITG.github.io", BRANCH = "main", API = "https://api.github.com";
  const SITE = "https://subhajitiitg.github.io/";
  const TOKEN_KEY = "skSiteToken", DRAFT_KEY = "skSiteDraft", BASE_KEY = "skSiteDraftBase";
  const $ = (id) => document.getElementById(id);
  let token = localStorage.getItem(TOKEN_KEY) || "";
  let data = null, loadedSha = null, dirty = false, current = "profile";
  const pendingFiles = {}; // path -> base64, uploaded on publish (too large to keep in the draft)

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const plain = (s) => String(s ?? "").replace(/<[^>]+>/g, "");
  let msgTimer;
  function say(text, kind = "", ms = 4000, action) {
    const m = $("msg"); m.textContent = text; m.className = "msg " + kind; m.hidden = false;
    if (action) { const b = document.createElement("button"); b.type = "button"; b.textContent = action.label; b.onclick = () => { m.hidden = true; action.fn(); }; m.append(b); }
    clearTimeout(msgTimer); if (ms) msgTimer = setTimeout(() => { m.hidden = true; }, ms);
  }
  async function gh(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}) } });
    if (!r.ok) { let t = ""; try { t = (await r.json()).message; } catch (e) {} const err = new Error(`${r.status} ${t}`); err.status = r.status; throw err; }
    return r.status === 204 ? null : r.json();
  }
  const b64ToText = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
  function setState() {
    const st = $("state"); st.hidden = false; st.dataset.s = dirty ? "draft" : "live";
    st.querySelector("span").textContent = dirty ? "Unpublished changes, saved on this device" : "Everything is published";
    $("publish").disabled = !dirty;
  }
  let saveTimer;
  function changed() {
    dirty = true; setState();
    document.querySelectorAll("#side a").forEach((a) => { const k = a.getAttribute("href").slice(1), sm = a.querySelector("small"); if (sm && COUNT[k]) sm.textContent = COUNT[k](data) ?? 0; });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); localStorage.setItem(BASE_KEY, loadedSha || ""); } catch (e) { say("This device is out of storage for drafts. Publish soon.", "bad"); } }, 300);
  }

  // ---------- the admin uses the same colours and typefaces as the site ----------
  const FONTS = {
    garamond: ["EB+Garamond:ital,wght@0,400;0,500;1,400", "Source+Sans+3:wght@400;500;600", '"EB Garamond"', '"Source Sans 3"'],
    fraunces: ["Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300;1,9..144,400", "Figtree:wght@400;500;600", '"Fraunces"', '"Figtree"'],
    cormorant: ["Cormorant:ital,wght@0,400;0,500;1,400", "Mulish:wght@400;500;600", '"Cormorant"', '"Mulish"'],
  };
  function applyLook() {
    const root = document.documentElement, t = data.theme || "wine";
    if (root.dataset.ui) return;  // the admin keeps its own look (Spotify-style dark); the theme applies to the website
    if (t === "wine") delete root.dataset.theme; else root.dataset.theme = t;
    const F = FONTS[data.font];
    if (F) {
      let l = $("font-link"); if (!l) { l = document.createElement("link"); l.id = "font-link"; l.rel = "stylesheet"; document.head.append(l); }
      l.href = `https://fonts.googleapis.com/css2?family=${F[0]}&family=${F[1]}&display=swap`;
      root.style.setProperty("--serif", `${F[2]}, Georgia, serif`); root.style.setProperty("--sans", `${F[3]}, -apple-system, "Segoe UI", sans-serif`);
    } else { root.style.removeProperty("--serif"); root.style.removeProperty("--sans"); }
    const p = data.profile || {}; $("who").textContent = [p.firstName, p.lastName].filter(Boolean).join(" ") || "Website";
  }

  // ---------- form schema ----------
  const POS = [["center", "Middle"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left side"], ["right", "Right side"], ["left top", "Top left"], ["right top", "Top right"], ["left bottom", "Bottom left"], ["right bottom", "Bottom right"]];
  const PAGE = [["research", "Research"], ["highlights", "Highlights"], ["publications", "Publications"], ["talks", "Talks"], ["education", "Education"], ["visits", "Research visits"], ["honours", "Achievements & experience"], ["group", "Supervisors"], ["projects", "Projects"], ["contact", "Contact"], ["gallery", "Gallery"]];
  const STATUS = [["preprint", "Preprint"], ["accepted", "Accepted"], ["published", "Published in a journal"], ["conference", "Conference proceedings"]];
  const SECTIONS = [
    { key: "profile", title: "Profile", hint: "Your name, introduction, photo and the links at the top of the page.", base: "profile", fields: [
      { row: [{ k: "firstName", label: "First name" }, { k: "lastName", label: "Last name" }] },
      { k: "lead", label: "Introduction", type: "textarea", help: "Shown beside your name. Use <b>…</b> for bold." },
      { k: "availability", label: "Availability line", help: "Shown under the introduction with a green dot, for example: PhD expected 2027 · Seeking postdoctoral positions from Fall 2027. Leave empty to hide." },
      { k: "photo", label: "Portrait photo (shown in a circle)", type: "image", max: 900, round: true, pos: "photoPos", help: "Optional. A well-lit photo with your face near the middle works best." },
      { k: "photoPos", label: "Which part of the photo shows in the circle", type: "select", options: POS, help: "Move the circle up, down or sideways if your face is cut off." },
      { k: "affBadge", type: "showrings", label: "Show the IIT Guwahati emblem as a badge on the photo", help: "It pops in once when the page opens. Tapping it slides out the three lines below." },
      { row: [{ k: "affSince", label: "Badge strip: first line", help: "Default: Since January 2023" }, { k: "affRole", label: "Second line (bold)", help: "Default: PhD research scholar" }] },
      { k: "affPlace", label: "Third line", help: "Default: Indian Institute of Technology Guwahati" },
      { k: "affDemo", type: "showrings", label: "On a visitor's first visit, open the strip by itself once (for 3 seconds) after the opening animation", help: "Shows people that the badge can be tapped." },
      { k: "photoFull", label: "Full photo (opens when visitors click the round photo)", type: "image", max: 1600, help: "Optional. If empty, the round photo itself is shown larger." },
      { k: "cv", label: "Curriculum vitae", type: "pdf", help: "Upload your latest CV as a PDF. It replaces the old one when you publish." },
      { k: "links", label: "Profile links", type: "list", add: "Add a link", item: [{ row: [{ k: "label", label: "Label" }, { k: "url", label: "Address", type: "url" }] }], summary: (x) => x.label },
      { k: "mapCaption", label: "Caption under the energy map", type: "textarea" },
    ] },
    { key: "research", title: "Research", base: "research", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "intro", label: "Introduction", type: "textarea" },
      { k: "areas", label: "Research areas", type: "list", add: "Add an area", item: [{ k: "title", label: "Title" }, { k: "text", label: "Description", type: "textarea" }], summary: (x) => x.title },
    ] },
    { key: "highlights", title: "Highlights", hint: "One card per paper in a single row, newest first. Each card holds one or more plots, each with its own title and explanation; visitors switch with the arrows (or they move by themselves if you choose so below). Shown after Research; hidden while empty.", base: "highlights", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "auto", label: "Plots and cards move by themselves", type: "select", bool: true, options: [["true", "Yes, every few seconds"], ["false", "No, visitors use the arrows"]] },
      { row: [{ k: "delay", label: "Each plot stays for (seconds)", type: "number", help: "Default 10" }, { k: "rowDelay", label: "Row moves to the next card every (seconds)", type: "number", help: "Default 12" },
        { k: "perRow", label: "Cards side by side on a large screen", type: "select", num: true, options: [["3", "3 (default)"], ["2", "2"], ["4", "4"]], help: "Smaller screens show fewer." }] },
      { k: "items", label: "Highlights (one card per paper)", type: "list", add: "Add a paper card", addTop: true, blank: () => ({ arxiv: "", slides: [{ image: "", title: "", text: "" }] }),
        item: [{ k: "arxiv", label: "From which paper", type: "paper", help: "The link to this paper stays at the bottom of the card." },
          { k: "slides", label: "Plots", type: "list", add: "Add a plot", blank: () => ({ image: "", title: "", text: "" }),
            item: [{ k: "image", label: "Plot or figure", type: "image", max: 1800, keepPng: true, help: "PNG keeps plots sharp." },
              { k: "title", label: "Title for this plot", help: "One line, for example: EDMs bound CP-violating top couplings" },
              { k: "text", label: "Why this plot matters", type: "textarea", help: "Two or three sentences in plain words. It changes together with the plot, and shows beside it when a visitor enlarges the plot. Use <sub>…</sub> for subscripts, e.g. C<sub>χDH</sub>." }],
            thumb: (x) => x.image, summary: (x) => x.title || "New plot" }],
        thumb: (x) => (x.slides || [])[0]?.image,
        summary: (x) => { const s = x.slides || []; return ((s[0] && s[0].title) || "New paper card") + (s.length > 1 ? ` <small>(${s.length} plots)</small>` : ""); } },
    ] },
    { key: "publications", title: "Publications", hint: "Newest paper first. Numbers are given automatically, so the newest paper has the highest number.", base: "publications", fields: [
      { type: "inspire" },
      { k: "blurb", label: "Short line under the heading" },
      { k: "papers", label: "Papers", type: "list", add: "Add a paper", addTop: true, numbered: true, blank: () => ({ year: new Date().getFullYear(), title: "", authors: "", status: "preprint", note: "", journal: "", doi: "", arxiv: "", topics: [] }),
        item: [
          { type: "fill" },
          { k: "title", label: "Title", type: "textarea", help: "For maths write LaTeX between dollar signs, for example $Z/\\gamma$ or $Wtb$." },
          { k: "authors", label: "Authors", help: "Your name is made bold automatically." },
          { row: [{ k: "year", label: "Year", type: "number" }, { k: "status", label: "Status", type: "select", options: STATUS }, { k: "note", label: "Status label", help: "For example: Accepted in PRD" }] },
          { row: [{ k: "journal", label: "Journal reference", help: "For example: <i>JHEP</i> 11 (2026) 106" }, { k: "doi", label: "DOI", help: "Makes the journal reference a link" }] },
          { k: "topics", label: "Topics on the energy map", type: "topics" },
        ], summary: (x) => `${plain(x.title) || "New paper"} <span style="color:var(--muted)">(${x.year})</span>` },
    ] },
    { key: "topics", title: "Energy map", hint: "The topics drawn on the energy scale. Tick a topic on each paper in Publications to link them. Labels place themselves so they don't overlap.", base: null, fields: [
      { k: "topics", label: "Topics", type: "list", add: "Add a topic", blank: () => ({ id: "t" + Date.now().toString(36), label: "", chip: "", energy: 100 }),
        item: [{ row: [{ k: "label", label: "Label on the map" }, { k: "chip", label: "Short name on papers" }] },
          { row: [{ k: "energy", label: "Energy (GeV)", type: "number" }, { k: "energyTo", label: "Up to (GeV), for a range", type: "number", help: "Leave empty for a single point" }] },
          { k: "map", label: "Draw on the energy map", type: "select", bool: true, options: [["true", "Yes"], ["false", "No, only tag papers (e.g. work that has no place on the energy scale)"]] }],
        summary: (x) => `${x.label || "New topic"} <span style="color:var(--muted)">(${x.energy}${x.energyTo ? "–" + x.energyTo : ""} GeV)</span>` },
    ] },
    { key: "talks", title: "Talks", base: "talks", fields: [{ k: "showStats", type: "showrings", label: "Show the Talks, Countries and Schools rings under the heading", help: "Counted from the lists below. Posters are not counted as talks; countries come from the flags." },
      { k: "blurb", label: "Short line under the heading" },
      { k: "items", label: "Talks and posters", type: "list", add: "Add a talk", addTop: true, blank: () => ({ date: "", title: "", url: "", flag: "🇮🇳", place: "", kind: "Talk" }),
        item: [{ k: "title", label: "Title", type: "textarea" }, { row: [{ k: "date", label: "Date", help: "For example: 8–12 June 2026" }, { k: "kind", label: "Type", help: "Talk, Parallel talk, Poster, Seminar…" }] },
          { row: [{ k: "place", label: "Event and place" }, { k: "flag", label: "Country flag", help: "An emoji such as 🇮🇳 🇨🇭 🇫🇷" }] }, { k: "url", label: "Link to slides or the talk page", type: "url" }],
        summary: (x) => `${plain(x.title) || "New talk"} <span style="color:var(--muted)">${x.date}</span>` },
      { k: "schools", label: "Schools and workshops", type: "list", add: "Add a school", addTop: true, item: [{ k: "title", label: "Title", type: "textarea" }, { row: [{ k: "date", label: "Date" }, { k: "place", label: "Place" }] }], summary: (x) => `${plain(x.title) || "New school"} <span style="color:var(--muted)">${x.date || ""}</span>` },
    ] },
    { key: "education", title: "Education", base: "education", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "items", label: "Education", type: "list", add: "Add an entry", addTop: true, item: [{ row: [{ k: "degree", label: "Degree or role" }, { k: "when", label: "Years" }] }, { k: "place", label: "Institution" }, { k: "note", label: "Details (optional)", type: "textarea", help: "For example: Gold Medal (rank 1), CGPA 9.79/10. Shown under the institution." }, { k: "logo", label: "Logo", type: "image", max: 300, square: true }], thumb: (x) => x.logo, summary: (x) => `${x.degree || "New entry"} <span style="color:var(--muted)">${x.when || ""}</span>` },
    ] },
    { key: "visits", title: "Research visits", hint: "Its own section after Education, with the same cards. Hidden while empty.", base: "visits", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "items", label: "Visits", type: "list", add: "Add a visit", addTop: true, item: [{ row: [{ k: "degree", label: "Role" }, { k: "when", label: "Years" }] }, { k: "place", label: "Institution" }, { k: "note", label: "Details (optional)", type: "textarea", help: "For example: Gold Medal (rank 1), CGPA 9.79/10. Shown under the institution." }, { k: "logo", label: "Logo", type: "image", max: 300, square: true }], thumb: (x) => x.logo, summary: (x) => `${x.degree || "New entry"} <span style="color:var(--muted)">${x.when || ""}</span>` },
    ] },
    { key: "honours", title: "Achievements & experience", hint: "Its own section after Research visits; the top bar calls it Experience, with two boxes. Each box hides while its list is empty; the section hides while both are.", base: "honours", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "awards", label: "Achievements", type: "list", add: "Add an achievement", addTop: true, item: [{ row: [{ k: "text", label: "Award" }, { k: "when", label: "Year" }] }], summary: (x) => `${esc(x.text) || "New award"} <span style="color:var(--muted)">${esc(x.when || "")}</span>` },
      { k: "teachingNote", label: "Line above the teaching list", help: "For example: Teaching assistant, Department of Physics, IIT Guwahati." },
      { k: "teaching", label: "Teaching and experience", type: "list", add: "Add a course or role", addTop: true, item: [{ row: [{ k: "text", label: "Course or role" }, { k: "when", label: "When" }] }], summary: (x) => `${esc(x.text) || "New entry"} <span style="color:var(--muted)">${esc(x.when || "")}</span>` },
    ] },
    { key: "group", title: "Supervisors", hint: "Your PhD, MSc and later postdoc supervisors, each with their own card.", base: "group", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "supervisors", label: "Supervisors", type: "list", add: "Add a supervisor", help: "PhD, MSc, postdoc… each gets its own card, in this order.", blank: () => ({ name: "", role: "Postdoc supervisor", affiliation: "", inspire: "", scholar: "", photo: "" }),
        item: [{ row: [{ k: "name", label: "Name", help: "For example: Prof. Soumitra Nandi" }, { k: "role", label: "Role", help: "PhD supervisor, MSc supervisor, Postdoc supervisor…" }] }, { k: "affiliation", label: "Affiliation" },
          { row: [{ k: "inspire", label: "INSPIRE-HEP link", type: "url" }, { k: "scholar", label: "Google Scholar link", type: "url" }] },
          { k: "photo", label: "Photo (shown in a circle)", type: "image", max: 900, round: true, pos: "photoPos", help: "Leave empty to show initials." }, { k: "photoPos", label: "Which part of the photo shows in the circle", type: "select", options: POS },
          { k: "photoFull", label: "Full photo (opens on click)", type: "image", max: 1600, help: "Optional. If empty, the circle photo opens larger." }],
        thumb: (x) => x.photo, summary: (x) => `${esc(x.name) || "New supervisor"} <span style="color:var(--muted)">${esc(x.role || "")}</span>` },
      { k: "members", label: "Group members (optional)", help: "Shown under the supervisor cards. Leave empty to hide.", type: "list", add: "Add a member", item: [{ row: [{ k: "name", label: "Name" }, { k: "url", label: "Profile link (optional)", type: "url" }] }], summary: (x) => x.name },
    ] },
    { key: "projects", title: "Projects", base: "projects", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "featured", label: "Featured project", type: "object", item: [{ k: "title", label: "Title" }, { k: "text", label: "Description", type: "textarea" }, { k: "points", label: "Highlights, one per line", type: "lines" },
        { k: "links", label: "Buttons", type: "list", add: "Add a button", item: [{ row: [{ k: "label", label: "Label" }, { k: "url", label: "Address", type: "url" }] }], summary: (x) => x.label },
        { row: [{ k: "badge", label: "Big number" }, { k: "badgeLabel", label: "Its label" }] }] },
      { k: "earlier", label: "Earlier projects", type: "list", add: "Add a project", addTop: true, item: [{ k: "title", label: "Title" }, { row: [{ k: "when", label: "When" }, { k: "where", label: "With / where" }] }], summary: (x) => x.title },
    ] },
    { key: "contact", title: "Contact", base: "contact", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "items", label: "Contact details", type: "list", add: "Add a detail", help: "Details with the same box name sit together in one box, for example Email, Social, Address. Leave the label empty and add a link for a small link at the bottom of a box (like Open in Google Maps).", item: [{ k: "box", label: "Box", help: "For example: Email, Social or Address" }, { row: [{ k: "label", label: "Label (optional)" }, { k: "value", label: "Shown text" }] }, { k: "url", label: "Link (mailto:… for email, optional)" }], summary: (x) => `${x.box ? x.box + " · " : ""}${x.label ? x.label + ": " : ""}${x.value}` },
    ] },
    { key: "gallery", title: "Gallery", hint: "All photos (group, conferences, visits) in one slider at the end of the page. They change by themselves, with the caption on the photo. Visitors can click to enlarge. Hidden while empty.", base: "gallery", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { row: [{ k: "delay", label: "Each photo stays for (seconds)", type: "number", help: "Default 5" }, { k: "order", label: "Order", type: "select", options: [["random", "Random, different each visit"], ["listed", "As listed below"]] }] },
      { k: "items", label: "Photos", type: "list", add: "Add a photo", addTop: true, blank: () => ({ src: "", caption: "", place: "", date: "" }),
        item: [{ k: "src", label: "Photo", type: "image", max: 1800 }, { k: "caption", label: "Caption", help: "Shown on the photo. For example: Group photo, or the conference name" }, { row: [{ k: "place", label: "Place (optional)" }, { k: "date", label: "Date (optional)" }] }],
        thumb: (x) => x.src, summary: (x) => `${esc(x.caption) || "Photo"}${x.date ? ` <span style="color:var(--muted)">${esc(x.date)}</span>` : ""}` },
    ] },
    { key: "layout", group: "site", title: "Sections", hint: "Switch parts of the page off without deleting anything. Highlights and Gallery also hide by themselves while they're empty.", base: null, fields: [{ k: "hide", label: "Show these sections on the page", type: "hide" }] },
    { key: "appearance", group: "site", title: "Colours and fonts", hint: "What every visitor sees. Choose, then press Publish.", base: null, fields: [{ k: "theme", label: "Theme", type: "theme" }, { k: "brand", label: "Logo in the menu bar", type: "select", options: [["monogram", "SK monogram (square)"], ["iitg", "IIT Guwahati emblem"], ["none", "No logo, name only"]] }, { k: "rotate", label: "Change the colour scheme automatically", type: "rotate" }, { k: "font", label: "Typefaces", type: "font" }, { k: "hero", label: "Background behind your name", type: "choice", options: [["", "Dot grid"], ["grid", "Graph paper"], ["tracks", "Particle tracks"], ["plain", "Plain"]], preview: "hero" }, { k: "mode", label: "Light or dark", type: "choice", options: [["", "Follow each visitor's device"], ["light", "Always light"], ["dark", "Always dark"]], preview: "mode" }] },
    { key: "motion", group: "site", title: "Animations", hint: "Movement on the page in the full designs (Journal, Apple, Spotify, IBM, Vercel, Notion, SpaceX), and light taps on phones. Visitors whose device asks for less motion always get a still page.", base: "motion", fields: [
      { k: "intro", type: "showrings", label: "Opening animation: the name rises, the text fades in and the energy map is drawn across", help: "Plays once when the page opens." },
      { k: "rules", type: "showrings", label: "Section lines draw themselves as each section scrolls into view" },
      { k: "counters", type: "showrings", label: "The numbers in the rings (papers, citations, talks) count up when they come into view" },
      { k: "haptics", type: "showrings", label: "A light tap on phones when visitors press the badge, arrows, dots or topic buttons", help: "Android phones and iPhones with iOS 18 or later. Works in every theme." },
    ] },
    { key: "latest", group: "site", title: "Latest bar", hint: "The moving strip of news under the top of the page. It is built from your newest papers and talks, plus any items you add here (shown first).", base: "latest", fields: [
      { k: "on", type: "showrings", label: "Show the Latest bar" },
      { k: "pin", type: "showrings", label: "Pin it under the menu bar while the rest of the page scrolls" },
      { row: [{ k: "label", label: "Label", help: "Default: Latest" }, { k: "speed", label: "Speed", type: "select", options: [["normal", "Normal"], ["slow", "Slow"], ["fast", "Fast"]] }] },
      { row: [{ k: "papers", label: "Newest papers to include", type: "number", help: "Default 3; 0 for none" }, { k: "talks", label: "Newest talks to include", type: "number", help: "Default 2; 0 for none" }] },
      { k: "items", label: "Your own items", type: "list", add: "Add an item", addTop: true, blank: () => ({ tag: "", text: "", url: "" }),
        item: [{ row: [{ k: "tag", label: "Bold word first", help: "For example: News, Award, Visiting" }, { k: "url", label: "Link (optional)", type: "url" }] }, { k: "text", label: "Text", help: "For example: Visiting CERN from 5 to 20 March 2027" }],
        summary: (x) => `${x.tag ? `<b>${esc(x.tag)}</b> ` : ""}${esc(x.text) || "New item"}` },
    ] },
    { key: "visitors", group: "site", title: "Visitors", hint: "Count visits with GoatCounter (free, no cookies) and, if you like, Google Analytics.", base: "analytics", fields: [{ type: "visitors" }, { k: "ga", label: "Google Analytics measurement ID", type: "gaid", help: "Starts with G-, from Google Analytics: Admin, Data streams, your website. Leave empty to switch Google Analytics off." }, { k: "goatcounter", label: "GoatCounter code", type: "gccode", help: "The short name shown as Code in GoatCounter's settings, for example subhajitkala. Not an API key: those are secret and must never go on the website." }] },
    { key: "history", group: "site", title: "History", hint: "Every time the website was published. Load an earlier version to look at it or bring it back; nothing changes on the live site until you press Publish.", base: null, fields: [{ type: "history" }] },
  ];
  // how many entries each section holds, shown in the side menu
  const COUNT = { research: (d) => d.research?.areas?.length, highlights: (d) => d.highlights?.items?.length, publications: (d) => d.publications?.papers?.length, topics: (d) => d.topics?.length,
    talks: (d) => d.talks?.items?.length, education: (d) => d.education?.items?.length, visits: (d) => d.visits?.items?.length, honours: (d) => (d.honours?.awards?.length || 0) + (d.honours?.teaching?.length || 0), group: (d) => d.group?.supervisors?.length, projects: (d) => d.projects?.earlier?.length, contact: (d) => d.contact?.items?.length, gallery: (d) => d.gallery?.items?.length };
  const ANCHOR = { profile: "top", topics: "top", research: "research", highlights: "highlights", publications: "publications", talks: "talks", education: "education", visits: "visits", honours: "honours", group: "group", projects: "projects", contact: "contact", gallery: "gallery" };

  // ---------- image handling: resize in the browser, keep as a data URL until publishing ----------
  function readImage(file, max, square, keepPng) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = rej;
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => rej(new Error("That file isn't an image this browser can read."));
        im.onload = () => {
          let sw = im.width, sh = im.height, sx = 0, sy = 0;
          if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
          const k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement("canvas");
          c.width = Math.round(sw * k); c.height = Math.round(sh * k);
          const g = c.getContext("2d");
          const png = /png|svg/.test(file.type) && (square || keepPng);
          if (!png) { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
          g.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
          res(c.toDataURL(png ? "image/png" : "image/jpeg", 0.85));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  const imgSrc = (v) => !v ? "" : /^(data:|https?:)/.test(v) ? v : "../" + v;

  // ---------- form building ----------
  let uid = 0;
  function fieldEl(f, obj) {
    if (f.row) { const r = document.createElement("div"); r.className = "row"; f.row.forEach((x) => r.append(fieldEl(x, obj))); return r; }
    const wrap = document.createElement("div"); wrap.className = "field";
    const id = "f" + (++uid);
    const help = f.help ? `<small>${esc(f.help)}</small>` : "";
    const type = f.type || "text";
    if (type === "text" || type === "url" || type === "number") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><input id="${id}" type="${type === "number" ? "number" : "text"}"${type === "number" ? ' step="any"' : ""}>${help}`;
      const inp = wrap.querySelector("input"); inp.value = obj[f.k] ?? "";
      inp.oninput = () => { if (type === "number") { if (inp.value === "") delete obj[f.k]; else obj[f.k] = +inp.value; } else obj[f.k] = inp.value; changed(); refreshSummary(wrap); };
    } else if (type === "textarea") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><textarea id="${id}" rows="3"></textarea>${help}<div class="tex-prev" hidden></div>`;
      const ta = wrap.querySelector("textarea"), pv = wrap.querySelector(".tex-prev"); ta.value = obj[f.k] ?? "";
      const preview = () => { const on = /\$[^$\n]+\$/.test(ta.value); pv.hidden = !on; if (!on) return; pv.innerHTML = `<span>Preview</span> ${ta.value}`; loadKatex().then(() => window.renderMathInElement(pv, { delimiters: [{ left: "$$", right: "$$", display: false }, { left: "$", right: "$", display: false }, { left: "\\[", right: "\\]", display: true }], throwOnError: false })).catch(() => {}); };
      ta.oninput = () => { obj[f.k] = ta.value; changed(); refreshSummary(wrap); clearTimeout(ta._t); ta._t = setTimeout(preview, 250); };
      preview();
    } else if (type === "lines") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><textarea id="${id}" rows="4"></textarea>${help}`;
      const ta = wrap.querySelector("textarea"); ta.value = (obj[f.k] || []).join("\n");
      ta.oninput = () => { obj[f.k] = ta.value.split("\n").map((x) => x.trim()).filter(Boolean); changed(); };
    } else if (type === "select") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><select id="${id}">${f.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>${help}`;
      const sel = wrap.querySelector("select"); sel.value = String(obj[f.k] ?? f.options[0][0]);
      sel.onchange = () => { obj[f.k] = f.num ? +sel.value : f.bool ? sel.value === "true" : sel.value; changed(); wrap.parentElement?.querySelectorAll(".pic.round img").forEach((im) => { im.style.objectPosition = obj.photoPos || "center"; }); };
    } else if (type === "topics") {
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="checks"></div>${help}`;
      const box = wrap.querySelector(".checks");
      if (!data.topics.length) box.textContent = "No topics yet. Add them under Energy map.";
      data.topics.forEach((tp) => {
        const l = document.createElement("label"), c = document.createElement("input");
        c.type = "checkbox"; c.checked = (obj.topics || []).includes(tp.id);
        c.onchange = () => { const s = new Set(obj.topics || []); c.checked ? s.add(tp.id) : s.delete(tp.id); obj.topics = data.topics.map((x) => x.id).filter((x) => s.has(x)); changed(); };
        l.append(c, document.createTextNode(tp.chip || tp.label)); box.append(l);
      });
    } else if (type === "image") {
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="img"><span class="pic"></span><label class="btn small">Choose image<input type="file" accept="image/*" hidden></label><button type="button" class="btn small danger">Remove</button></div>${help}`;
      const pic = wrap.querySelector(".pic"), rm = wrap.querySelector("button");
      if (f.round) pic.classList.add("round");
      const show = () => { pic.innerHTML = obj[f.k] ? `<img src="${esc(imgSrc(obj[f.k]))}" alt=""${f.pos ? ` style="object-position:${esc(obj[f.pos] || "center")}"` : ""}>` : `<span class="none">No image</span>`; rm.hidden = !obj[f.k]; refreshSummary(wrap); };
      show();
      wrap.querySelector("input").onchange = async (e) => {
        const file = e.target.files[0]; if (!file) return;
        if (file.size > 40 * 1024 * 1024) { say("That image is over 40 MB. Please choose a smaller one.", "bad"); return; }
        try { obj[f.k] = await readImage(file, f.max || 1200, f.square, f.keepPng); show(); changed(); say("Image added. It will be uploaded when you publish.", "ok"); }
        catch (err) { say(err.message, "bad"); }
      };
      rm.onclick = () => { obj[f.k] = ""; show(); changed(); };
    } else if (type === "theme") {
      // two kinds: full designs (their own type, shapes and motion, from the DESIGN.md files) and colour schemes
      const designs = [["journal", "Journal", "#000000", "Editorial, black on white, serif headlines"], ["apple", "Apple", "#0066cc", "Bright, airy, rounded tiles, one blue"], ["spotify", "Spotify", "#1ed760", "Dark, bold sans, one green for actions"], ["ibm", "IBM", "#0f62fe", "Flat and square, light Plex type, one blue"], ["vercel", "Vercel", "#171717", "Monochrome, precise, mono labels"], ["notion", "Notion", "#0a1530", "Navy hero, plain white cards, Inter"], ["spacex", "SpaceX", "#000000", "All black, wide uppercase headings, cinematic"]];
      const schemes = [["wine", "Wine", "#4a1023"], ["olive", "Olive", "#2f3a1c"], ["navy", "Navy", "#0b1636"], ["teal", "Teal", "#0f3a3c"], ["charcoal", "Charcoal and brass", "#262422"], ["slate", "Slate and copper", "#2a3442"], ["midnight", "Midnight", "#141a3c"], ["plum", "Plum and rose gold", "#3a1d38"], ["ocean", "Ocean and sand", "#0c2f45"], ["cosmic", "Cosmic gold", "#120e1f"], ["sage", "Sage and rust", "#34413a"], ["espresso", "Espresso and saffron", "#2b1d17"]];
      const row = ([v, l, c, d]) => `<label${d ? ` title="${d}"` : ""}><input type="radio" name="theme" value="${v}"><span class="sw" style="background:${c}"></span><span>${l}${d ? `<small class="dsc">${d}</small>` : ""}</span></label>`;
      wrap.innerHTML = `<span class="lab">${f.label}</span>
        <p class="sub-lab">Designs <small>change the fonts, shapes and motion as well as the colours</small></p><div class="themes designs">${designs.map(row).join("")}</div>
        <p class="sub-lab">Colour schemes <small>keep the classic layout and change the colours</small></p><div class="themes">${schemes.map(row).join("")}</div>
        <small><a data-pv target="_blank" rel="noopener">Preview the selected one on the site</a>. Nothing changes for visitors until you publish.</small>`;
      const pv = wrap.querySelector("[data-pv]"), setPv = () => { pv.href = "../?theme=" + (obj.theme || "wine"); }; setPv();
      wrap.querySelectorAll("input").forEach((r) => { r.checked = r.value === (obj.theme || "wine"); r.onchange = () => { obj.theme = r.value; changed(); applyLook(); setPv(); }; });
    } else if (type === "rotate") {
      const opts = [["wine", "Wine", "#4a1023"], ["olive", "Olive", "#2f3a1c"], ["navy", "Navy", "#0b1636"], ["teal", "Teal", "#0f3a3c"], ["charcoal", "Charcoal and brass", "#262422"], ["slate", "Slate and copper", "#2a3442"], ["midnight", "Midnight", "#141a3c"], ["plum", "Plum and rose gold", "#3a1d38"], ["ocean", "Ocean and sand", "#0c2f45"], ["cosmic", "Cosmic gold", "#120e1f"], ["sage", "Sage and rust", "#34413a"], ["espresso", "Espresso and saffron", "#2b1d17"], ["journal", "Journal (black and white)", "#000000"]];
      const R = obj.rotate = obj.rotate || {}; R.every = R.every || "day"; R.themes = R.themes || opts.map((o) => o[0]);
      const EV = [["hour", "Every hour"], ["6h", "Every 6 hours"], ["day", "Every day"], ["week", "Every week"]];
      wrap.className = "card";
      wrap.innerHTML = `<span class="lab">${f.label}</span>
        <div class="checks"><label><input type="checkbox" data-r="on"${R.on ? " checked" : ""}> Switch on: the site changes colour scheme by itself</label></div>
        <div data-r="more">
          <label for="${id}-ev" style="margin-top:.7rem">How often</label>
          <select id="${id}-ev" data-r="every">${EV.map(([v, l]) => `<option value="${v}"${R.every === v ? " selected" : ""}>${l}</option>`).join("")}</select>
          <span class="lab" style="margin-top:.9rem">Schemes to take turns (pick at least two)</span>
          <div class="themes">${opts.map(([v, l, c]) => `<label><input type="checkbox" data-t="${v}"${R.themes.includes(v) ? " checked" : ""}><span class="sw" style="background:${c}"></span>${l}</label>`).join("")}</div>
          <p class="hint" data-r="now" style="margin:.7rem 0 0"></p>
        </div>
        <small>Changes happen at midnight India time (or on the hour), and every visitor sees the same scheme. Switch it off to keep the scheme chosen above.</small>`;
      const more = wrap.querySelector('[data-r="more"]'), now = wrap.querySelector('[data-r="now"]');
      const name = (v) => (opts.find((o) => o[0] === v) || [, v])[1];
      const show = () => {
        more.style.opacity = R.on ? "1" : ".45";
        const P = { hour: 36e5, "6h": 216e5, day: 864e5, week: 6048e5 }[R.every], L = R.themes;
        if (L.length < 2) { now.textContent = "Pick at least two schemes."; now.style.color = "var(--bad)"; return; }
        now.style.color = ""; const k = Math.floor((Date.now() + 198e5) / P), t = L[k % L.length], nx = L[(k + 1) % L.length];
        now.innerHTML = R.on ? `Showing now: <b>${name(t)}</b>. Next: <b>${name(nx)}</b>. <a href="../?theme=${t}" target="_blank" rel="noopener">Preview</a>` : `When switched on, the site would show <b>${name(t)}</b> now.`;
      };
      wrap.querySelector('[data-r="on"]').onchange = (e) => { R.on = e.target.checked; changed(); show(); };
      wrap.querySelector('[data-r="every"]').onchange = (e) => { R.every = e.target.value; changed(); show(); };
      wrap.querySelectorAll("[data-t]").forEach((c) => c.onchange = () => { R.themes = opts.map((o) => o[0]).filter((v) => wrap.querySelector(`[data-t="${v}"]`).checked); changed(); show(); });
      show();
    } else if (type === "pdf") {
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="img"><span class="cvstate"></span><label class="btn small primary">Upload new CV (PDF)<input type="file" accept="application/pdf,.pdf" hidden></label></div>${help}
        <details style="margin-top:.5rem"><summary style="cursor:pointer;color:var(--muted);font-size:.85rem">Or use a link instead (Google Drive, etc.)</summary><input type="text" style="margin-top:.4rem" placeholder="https://…"></details>`;
      const st = wrap.querySelector(".cvstate"), link = wrap.querySelector('input[type="text"]');
      const show = () => {
        const v = obj[f.k] || "", path = v.split("?")[0];
        link.value = /^https?:/.test(v) ? v : "";
        st.innerHTML = pendingFiles[path] ? `<b>New CV ready</b> (${Math.round(pendingFiles[path].length * 0.75 / 1024)} KB). Press Publish to put it live.`
          : v ? `Current CV: <a href="${esc(/^https?:/.test(v) ? v : "../" + v)}" target="_blank" rel="noopener">open</a>` : "No CV yet.";
      };
      show();
      wrap.querySelector('input[type="file"]').onchange = (e) => {
        const file = e.target.files[0]; if (!file) return;
        if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { say("Please choose a PDF file.", "bad"); return; }
        if (file.size > 15 * 1024 * 1024) { say("That PDF is over 15 MB. Please export a smaller one.", "bad"); return; }
        const fr = new FileReader();
        fr.onload = () => {
          const path = "files/Subhajit_Kala_CV.pdf";
          pendingFiles[path] = String(fr.result).split(",")[1];
          obj[f.k] = path + "?v=" + Date.now().toString(36);
          show(); changed(); say("CV added. Press Publish to put it live.", "ok");
        };
        fr.readAsDataURL(file);
      };
      link.oninput = () => { obj[f.k] = link.value.trim(); Object.keys(pendingFiles).forEach((k) => delete pendingFiles[k]); show(); changed(); };
    } else if (type === "paper") {
      const ps = (data.publications && data.publications.papers) || [];
      wrap.innerHTML = `<label for="${id}">${f.label}</label><select id="${id}"><option value="">(none)</option>${ps.map((p, i) => `<option value="${esc(p.arxiv)}">[${ps.length - i}] ${esc(plain(p.title).slice(0, 80))}</option>`).join("")}</select>${help}`;
      const sel = wrap.querySelector("select"); sel.value = obj[f.k] || "";
      sel.onchange = () => { obj[f.k] = sel.value; changed(); };
    } else if (type === "font") {
      const opts = [["classic", "Newsreader and Instrument Sans", "Clear and modern (current)"], ["garamond", "EB Garamond and Source Sans", "Classic, bookish"], ["fraunces", "Fraunces and Figtree", "Warm, characterful"], ["cormorant", "Cormorant and Mulish", "Refined, high contrast"]];
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="themes">${opts.map(([v, l, d]) => `<label style="flex-direction:column;align-items:flex-start;gap:.1rem"><span><input type="radio" name="font" value="${v}"> ${l}</span><small style="margin:0">${d} · <a href="../?font=${v}" target="_blank" rel="noopener">preview</a></small></label>`).join("")}</div>`;
      wrap.querySelectorAll("input").forEach((r) => { r.checked = r.value === (obj.font || "classic"); r.onchange = () => { obj.font = r.value; changed(); applyLook(); }; });
    } else if (type === "fill") {
      wrap.className = "fill";
      wrap.innerHTML = `<div class="field"><label for="${id}">arXiv number</label><input id="${id}" type="text" placeholder="2505.07926"><small>Fill from INSPIRE copies the title, authors, year, journal and DOI.</small></div><button type="button" class="btn small" style="margin-bottom:1.3rem">Fill from INSPIRE</button>`;
      const inp = wrap.querySelector("input"); inp.value = obj.arxiv || "";
      inp.oninput = () => { obj.arxiv = inp.value.trim().replace(/^arxiv:/i, ""); changed(); refreshSummary(wrap); };
      wrap.querySelector("button").onclick = async () => {
        if (!obj.arxiv) { say("Type the arXiv number first.", "bad"); return; }
        try {
          say("Looking it up on INSPIRE…", "", 0);
          const r = await fetch(`https://inspirehep.net/api/arxiv/${encodeURIComponent(obj.arxiv)}?fields=titles,authors.full_name,dois,publication_info,preprint_date`);
          if (!r.ok) throw new Error(r.status === 404 ? "INSPIRE doesn't have this arXiv number yet." : "INSPIRE didn't answer. Try again later.");
          const m = (await r.json()).metadata;
          obj.title = m.titles?.[0]?.title || obj.title;
          obj.authors = (m.authors || []).map((a) => { const [last, first = ""] = a.full_name.split(",").map((x) => x.trim()); return first.split(/[\s-]+/).filter(Boolean).map((w) => w[0] + ".").join(" ") + " " + last; }).join(", ") || obj.authors;
          const pi = (m.publication_info || []).find((p) => p.journal_title);
          if (pi) { obj.status = "published"; obj.journal = `<i>${pi.journal_title.replace(/\./g, ". ").replace(/\s+/g, " ").trim()}</i> ${pi.journal_volume || ""} (${pi.year || ""}) ${pi.artid || pi.page_start || ""}`.replace(/\s+/g, " ").trim(); obj.year = pi.year || obj.year; }
          else if (m.preprint_date) obj.year = +m.preprint_date.slice(0, 4);
          if (m.dois?.[0]) obj.doi = m.dois[0].value;
          changed(); const host = wrap.closest("details.item"); if (host && host._rebuild) host._rebuild(); else render(); say("Filled from INSPIRE. Check the details.", "ok");
        } catch (err) { say(err.message.includes("fetch") ? "Couldn't reach INSPIRE from this browser." : err.message, "bad"); }
      };
    } else if (type === "visitors") {
      wrap.className = "card";
      const code = (data.analytics || {}).goatcounter;
      wrap.innerHTML = code
        ? `<span class="lab">Visitor statistics</span><p id="gc-total" class="hint">Checking the visitor count…</p><a class="btn primary" href="https://${esc(code)}.goatcounter.com" target="_blank" rel="noopener">Open the full statistics</a><p class="hint" style="margin-top:.8rem">The full statistics show visitors per day, which pages they read, which countries they come from and which sites sent them.</p>`
        : `<span class="lab">Set up visitor counting (5 minutes, once)</span><ol style="padding-left:1.2rem;margin:0;color:var(--ink-2)">
            <li>Open <a href="https://www.goatcounter.com/signup" target="_blank" rel="noopener">goatcounter.com/signup</a> and create a free account.</li>
            <li>Choose a code, for example <b>subhajitkala</b>, so your statistics live at subhajitkala.goatcounter.com.</li>
            <li>To see the total on this page too, open GoatCounter's <b>Settings</b> and tick <b>Allow adding visitor counts on your website</b>.</li>
            <li>Type the same code in the box below and press <b>Publish</b>.</li></ol>`;
      if (code) fetch(`https://${encodeURIComponent(code)}.goatcounter.com/counter/TOTAL.json`).then((r) => r.ok ? r.json() : Promise.reject()).then((j) => { wrap.querySelector("#gc-total").innerHTML = `<b style="font:400 2rem var(--serif);color:var(--ink)">${esc(j.count)}</b> visits so far`; }).catch(() => { wrap.querySelector("#gc-total").textContent = "To show the total here, tick “Allow adding visitor counts on your website” in GoatCounter's settings."; });
    } else if (type === "choice") {
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="checks">${f.options.map(([v, l]) => `<label><input type="radio" name="${id}" value="${v}"> ${l}</label>`).join("")}</div>${help}<small>See it: <a href="../?draft=1" target="_blank" rel="noopener">preview the site with your unpublished changes</a></small>`;
      wrap.querySelectorAll("input").forEach((r) => { r.checked = r.value === (obj[f.k] || ""); r.onchange = () => { if (r.value) obj[f.k] = r.value; else delete obj[f.k]; changed(); }; });
    } else if (type === "showrings") {
      wrap.innerHTML = `<div class="checks"><label><input type="checkbox" id="${id}"${obj[f.k] !== false ? " checked" : ""}> ${f.label}</label></div>${help}`;
      const c = wrap.querySelector("input"); c.onchange = () => { if (c.checked) delete obj[f.k]; else obj[f.k] = false; changed(); };
    } else if (type === "gaid") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><input id="${id}" type="text" autocomplete="off" spellcheck="false" placeholder="G-XXXXXXXXXX">${help}<p class="hint" style="color:var(--bad);margin:.4rem 0 0" hidden>A measurement ID looks like G-AB12CD34EF.</p>`;
      const inp = wrap.querySelector("input"), warn = wrap.querySelector("p"); inp.value = obj[f.k] ?? "";
      inp.oninput = () => { const v = inp.value.trim().toUpperCase(); const ok = v === "" || /^G-[A-Z0-9]{4,}$/.test(v); warn.hidden = ok; if (ok) { if (v) obj[f.k] = v; else delete obj[f.k]; changed(); } };
    } else if (type === "gccode") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><input id="${id}" type="text" autocomplete="off" spellcheck="false">${help}<p class="hint" style="color:var(--bad);margin:.4rem 0 0" hidden></p>`;
      const inp = wrap.querySelector("input"), warn = wrap.querySelector("p"); inp.value = obj[f.k] ?? "";
      inp.oninput = () => {
        let v = inp.value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.goatcounter\.com.*$/, "");
        const looksLikeKey = v.length > 24 && /\d/.test(v) && /[a-z]/.test(v);
        warn.hidden = !looksLikeKey && /^[a-z0-9-]*$/.test(v);
        warn.textContent = looksLikeKey ? "This looks like a secret API key, not the site code. Use the short name from the Code box in GoatCounter's settings." : "Use only letters, numbers and dashes.";
        if (warn.hidden) { obj[f.k] = v; changed(); }
      };
    } else if (type === "inspire") {
      wrap.className = "card";
      const on = data.inspireSync !== false;
      wrap.innerHTML = `<span class="lab">Automatic updates from INSPIRE</span>
        <div class="checks" style="margin-bottom:.6rem"><label><input type="checkbox" data-w="sync"${on ? " checked" : ""}> Check INSPIRE every day and update this list</label><label><input type="checkbox" data-w="stats"${(data.publications || {}).showStats !== false ? " checked" : ""}> Show live paper, citation and h-index counts under the heading</label></div>
        <p class="hint" style="margin:0 0 .6rem">New papers are added at the top. A preprint becomes <b>Published</b> once INSPIRE has its journal reference. Your titles, topics and highlights are never changed, and an <b>Accepted</b> label stays until the journal reference appears. Each update shows in History.</p>
        <p class="hint"><a href="https://github.com/${REPO}/actions/workflows/inspire-sync.yml" target="_blank" rel="noopener">See recent checks, or run one now</a></p>`;
      const c = wrap.querySelector('[data-w="sync"]'), cs = wrap.querySelector('[data-w="stats"]');
      c.onchange = () => { if (c.checked) delete data.inspireSync; else data.inspireSync = false; changed(); };
      cs.onchange = () => { data.publications = data.publications || {}; if (cs.checked) delete data.publications.showStats; else data.publications.showStats = false; changed(); };
    } else if (type === "hide") {
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="checks"></div><small>Unticked sections disappear from the page and its top menu.</small>`;
      const box = wrap.querySelector(".checks");
      PAGE.forEach(([id, name]) => {
        const l = document.createElement("label"), c = document.createElement("input");
        c.type = "checkbox"; c.checked = !(obj.hide || []).includes(id);
        c.onchange = () => { const h = new Set(obj.hide || []); c.checked ? h.delete(id) : h.add(id); obj.hide = PAGE.map((x) => x[0]).filter((x) => h.has(x)); if (!obj.hide.length) delete obj.hide; changed(); };
        l.append(c, document.createTextNode(name)); box.append(l);
      });
    } else if (type === "history") {
      wrap.className = "hist"; wrap.innerHTML = `<p class="hint">Loading the history…</p>`;
      gh(`/repos/${REPO}/commits?path=data/site.json&sha=${BRANCH}&per_page=25`).then((cs) => {
        wrap.innerHTML = "";
        cs.forEach((c, i) => {
          const when = new Date(c.commit.author.date), row = document.createElement("div"); row.className = "h";
          row.innerHTML = `<div><b>${esc(when.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }))}</b><br><span>${esc(c.commit.message.split("\n")[0])}${i === 0 ? " (live now)" : ""}</span></div><span class="sp"></span>
            <a class="btn small" href="${esc(c.html_url)}" target="_blank" rel="noopener">What changed</a>${i ? `<button type="button" class="btn small">Load this version</button>` : ""}`;
          const b = row.querySelector("button");
          if (b) b.onclick = async () => {
            if (dirty && !confirm("This replaces your unpublished changes. Continue?")) return;
            try { const fl = await gh(`/repos/${REPO}/contents/data/site.json?ref=${c.sha}`); data = JSON.parse(b64ToText(fl.content)); changed(); applyLook(); current = "profile"; location.hash = "profile"; render();
              say("Earlier version loaded. Look it over, then press Publish to bring it back.", "ok", 9000); }
            catch (err) { say("Couldn't load that version: " + err.message, "bad"); }
          };
          wrap.append(row);
        });
      }).catch((err) => { wrap.innerHTML = `<p class="hint">Couldn't load the history (${esc(err.message)}).</p>`; });
    } else if (type === "object") {
      wrap.className = "card";
      wrap.innerHTML = `<span class="lab">${f.label}</span>`;
      obj[f.k] = obj[f.k] || {};
      f.item.forEach((x) => wrap.append(fieldEl(x, obj[f.k])));
    } else if (type === "list") {
      wrap.innerHTML = `<span class="lab">${f.label}</span>${help}<div class="list"></div><button type="button" class="btn small add">+ ${f.add || "Add"}</button>`;
      obj[f.k] = obj[f.k] || [];
      const arr = obj[f.k], list = wrap.querySelector(".list");
      const draw = (openIdx) => {
        list.innerHTML = "";
        arr.forEach((it, i) => {
          const d = document.createElement("details"); d.className = "item"; if (i === openIdx) d.open = true;
          d.innerHTML = `<summary>${f.numbered ? `<span class="num">[${arr.length - i}]</span>` : ""}<span class="t"></span><span class="tools">
            <button type="button" class="btn small" data-a="up" aria-label="Move up"${i === 0 ? " disabled" : ""}>↑</button>
            <button type="button" class="btn small" data-a="down" aria-label="Move down"${i === arr.length - 1 ? " disabled" : ""}>↓</button>
            <button type="button" class="btn small danger" data-a="del">Delete</button></span></summary><div class="body"></div>`;
          d._sum = () => {
            d.querySelector(".t").innerHTML = (typeof it === "object" && f.summary ? f.summary(it) : "") || "(empty)";
            if (f.thumb) { const src = f.thumb(it); let th = d.querySelector(":scope > summary > .th"); if (!th) { th = document.createElement("img"); th.className = "th"; th.alt = ""; d.querySelector(".t").before(th); } th.hidden = !src; if (src) th.src = imgSrc(src); }
          };
          d._sum();
          const body = d.querySelector(".body");
          d._rebuild = () => { body.innerHTML = ""; f.item.forEach((x) => body.append(fieldEl(x, it))); d._sum(); };
          f.item.forEach((x) => body.append(fieldEl(x, it)));
          d.querySelectorAll("[data-a]").forEach((b) => b.onclick = (e) => {
            e.preventDefault(); e.stopPropagation();
            const a = b.dataset.a;
            if (a === "del") { const [gone] = arr.splice(i, 1); draw(); say("Entry deleted.", "", 8000, { label: "Undo", fn: () => { arr.splice(i, 0, gone); draw(i); changed(); } }); }
            else { const j = a === "up" ? i - 1 : i + 1; [arr[i], arr[j]] = [arr[j], arr[i]]; draw(j); }
            changed();
          });
          list.append(d);
        });
      };
      draw();
      wrap.querySelector(":scope > button").onclick = () => {
        const blank = f.blank ? f.blank() : Object.fromEntries(f.item.flatMap((x) => x.row || [x]).filter((x) => x.k).map((x) => [x.k, ""]));
        if (f.addTop) { arr.unshift(blank); draw(0); } else { arr.push(blank); draw(arr.length - 1); }
        changed();
        list.querySelector("details[open] input, details[open] textarea")?.focus();
      };
    }
    return wrap;
  }
  function refreshSummary(el) { const d = el.closest("details.item"); if (d && d._sum) d._sum(); }

  function render() {
    const sec = SECTIONS.find((s) => s.key === current);
    const link = (s) => { const n = COUNT[s.key] ? COUNT[s.key](data) : null; return `<a href="#${s.key}"${s.key === current ? ' aria-current="page"' : ""}><span>${s.title}</span>${n != null ? `<small>${n}</small>` : ""}</a>`; };
    $("side").innerHTML = `<p class="grp">Page content</p>${SECTIONS.filter((s) => !s.group).map(link).join("")}<p class="grp">Site settings</p>${SECTIONS.filter((s) => s.group).map(link).join("")}`;
    const main = $("main"), hidden = (data.hide || []).includes(sec.key);
    main.innerHTML = `<div id="banners"></div><header class="head"><h2>${sec.title}</h2>${ANCHOR[sec.key] ? `<a class="open" href="../#${ANCHOR[sec.key]}" target="_blank" rel="noopener">See it on the site</a>` : ""}</header><p class="hint">${sec.hint || ""}</p>`;
    if (hidden) { const b = document.createElement("div"); b.className = "banner"; b.innerHTML = `<span>This section is switched off, so visitors don't see it.</span><a class="btn small" href="#layout">Change in Sections</a>`; $("banners").append(b); }
    const obj = sec.base ? (data[sec.base] = data[sec.base] || {}) : data;
    sec.fields.forEach((f) => main.append(fieldEl(f, obj)));
    if (restoreNote) $("banners").append(restoreNote);
  }
  window.addEventListener("hashchange", () => { const k = location.hash.slice(1); if (SECTIONS.some((s) => s.key === k)) { current = k; render(); window.scrollTo(0, 0); } });

  // ---------- load ----------
  let restoreNote = null;
  async function load() {
    $("login").hidden = true;
    say("Loading…", "", 0);
    const f = await gh(`/repos/${REPO}/contents/data/site.json?ref=${BRANCH}`);
    loadedSha = f.sha;
    data = JSON.parse(b64ToText(f.content));
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft && draft !== JSON.stringify(data)) {
      const base = localStorage.getItem(BASE_KEY);
      restoreNote = document.createElement("div"); restoreNote.className = "banner";
      restoreNote.innerHTML = `<span>You have unpublished changes saved on this device${base && base !== loadedSha ? ", made before the site was last published" : ""}.</span><button class="btn small" data-r="keep">Keep editing them</button><button class="btn small danger" data-r="drop">Discard them</button>`;
      restoreNote.querySelector('[data-r="keep"]').onclick = () => {
        const pub = data.profile.cv; data = JSON.parse(draft); dirty = true; restoreNote = null;
        if (data.profile.cv !== pub && /^files\//.test(data.profile.cv || "")) { data.profile.cv = pub; say("Your new CV wasn't published before the page closed. Please upload it again.", "bad", 9000); }
        setState(); applyLook(); render(); };
      restoreNote.querySelector('[data-r="drop"]').onclick = () => { localStorage.removeItem(DRAFT_KEY); restoreNote = null; render(); };
    }
    const k = location.hash.slice(1); if (SECTIONS.some((s) => s.key === k)) current = k;
    if (data.group && data.group.supervisor && !data.group.supervisors) { data.group.supervisors = [data.group.supervisor]; delete data.group.supervisor; }
    applyLook();
    $("app").hidden = false; ["preview", "publish", "logout"].forEach((i) => $(i).hidden = false);
    setState(); render(); $("msg").hidden = true;
  }

  // ---------- publish: one commit with site.json, new images and the default colour ----------
  function problems() {
    const out = [], d = data, t = (x) => plain(x || "").trim();
    (d.highlights?.items || []).forEach((h, i) => { if (!h.arxiv) out.push(`Highlight card ${i + 1} isn't linked to a paper.`); (h.slides || []).forEach((sl, j) => { if (!sl.image) out.push(`Highlight card ${i + 1}, plot ${j + 1} has no image.`); if (!t(sl.title)) out.push(`Highlight card ${i + 1}, plot ${j + 1} has no title.`); }); if (!(h.slides || []).length) out.push(`Highlight card ${i + 1} has no plots.`); });
    (d.gallery?.items || []).forEach((g, i) => { if (!g.src) out.push(`Gallery photo ${i + 1} has no image.`); });
    (d.publications?.papers || []).forEach((p, i, a) => { if (!t(p.title)) out.push(`Paper [${a.length - i}] has no title.`); });
    (d.talks?.items || []).forEach((x, i) => { if (!t(x.title)) out.push(`Talk ${i + 1} has no title.`); });
    (d.group?.supervisors || []).forEach((x, i) => { if (!t(x.name)) out.push(`Supervisor ${i + 1} has no name.`); });
    if (!t(d.profile?.firstName)) out.push("Your first name is empty.");
    return out;
  }
  async function publish() {
    if (!dirty) return;
    const issues = problems();
    if (issues.length && !confirm("Before publishing, please check:\n\n• " + issues.slice(0, 12).join("\n• ") + (issues.length > 12 ? `\n…and ${issues.length - 12} more` : "") + "\n\nPublish anyway?")) return;
    const btn = $("publish"); btn.disabled = true; btn.textContent = "Publishing…";
    try {
      const ref = await gh(`/repos/${REPO}/git/ref/heads/${BRANCH}`);
      const head = await gh(`/repos/${REPO}/git/commits/${ref.object.sha}`);
      const cur = await gh(`/repos/${REPO}/contents/data/site.json?ref=${ref.object.sha}`);
      if (cur.sha !== loadedSha && !confirm("The website was changed somewhere else since you opened this page. Publish anyway and replace those changes?")) throw new Error("Publishing cancelled.");
      const out = JSON.parse(JSON.stringify(data)), tree = [], stamp = Date.now();
      // upload new images
      for (const [path, content] of Object.entries(pendingFiles)) {
        btn.textContent = "Uploading CV…";
        const blob = await gh(`/repos/${REPO}/git/blobs`, { method: "POST", body: JSON.stringify({ content, encoding: "base64" }) });
        tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const jobs = [];
      const walk = (o) => { for (const k in o) { const v = o[k]; if (typeof v === "string" && v.startsWith("data:image/")) jobs.push([o, k, v]); else if (v && typeof v === "object") walk(v); } };
      walk(out);
      for (let i = 0; i < jobs.length; i++) {
        const [o, k, v] = jobs[i], ext = v.startsWith("data:image/png") ? "png" : "jpg";
        const path = `img/uploads/${stamp.toString(36)}-${i + 1}.${ext}`;
        btn.textContent = `Uploading image ${i + 1} of ${jobs.length}…`;
        const blob = await gh(`/repos/${REPO}/git/blobs`, { method: "POST", body: JSON.stringify({ content: v.split(",")[1], encoding: "base64" }) });
        tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
        o[k] = path;
      }
      const d = new Date();
      out.updated = d.toLocaleString("en-GB", { month: "long", year: "numeric" });
      out.publishedAt = stamp;
      const json = JSON.stringify(out, null, 2) + "\n";
      tree.push({ path: "data/site.json", mode: "100644", type: "blob", content: json });
      // keep the default colour in the page itself so it shows without a flash
      const idx = await gh(`/repos/${REPO}/contents/index.html?ref=${ref.object.sha}`);
      const html = b64ToText(idx.content), theme = out.theme || "wine";
      const introOff = (out.motion || {}).intro === false;
      const html2 = html.replace(/<html lang="en"[^>]*>/, `<html lang="en"${theme === "wine" ? "" : ` data-theme="${theme}"`}${introOff ? ' data-intro="off"' : ""}>`);
      // search-engine details and the browser colour follow the published data
      const NIGHT = { wine: "#4a1023", olive: "#2f3a1c", navy: "#0b1636", teal: "#0f3a3c", charcoal: "#262422", slate: "#2a3442", midnight: "#141a3c", plum: "#3a1d38", ocean: "#0c2f45", cosmic: "#120e1f", sage: "#34413a", espresso: "#2b1d17", journal: "#ffffff", apple: "#ffffff", spotify: "#121212", ibm: "#ffffff", vercel: "#ffffff", notion: "#0a1530", spacex: "#000000" };
      const P = out.profile || {}, edu = (out.education || {}).items || [];
      const person = { "@context": "https://schema.org", "@type": "Person", name: [P.firstName, P.lastName].filter(Boolean).join(" "), url: SITE,
        jobTitle: "PhD researcher in theoretical high-energy physics",
        affiliation: { "@type": "CollegeOrUniversity", name: (edu[0] && edu[0].place) || "Indian Institute of Technology Guwahati" },
        alumniOf: edu.slice(1).filter((e) => e.place && !/visit/i.test(e.degree || "")).map((e) => ({ "@type": "CollegeOrUniversity", name: e.place })),
        knowsAbout: ((out.research || {}).areas || []).map((x) => x.title).filter(Boolean),
        sameAs: (P.links || []).map((l) => l.url).filter((u) => /^https?:/.test(u || "") && !/\.pdf$/i.test(u)) };
      if (P.photo) person.image = SITE + P.photo.split("?")[0];
      const html3 = html2.replace(/<script type="application\/ld\+json" id="ld">[\s\S]*?<\/script>/, () => `<script type="application/ld+json" id="ld">${JSON.stringify(person).replace(/</g, "\\u003c")}</script>`)
        .replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${NIGHT[theme] || NIGHT.wine}">`)
        .replace(/<meta name="theme-rotate" content="[^"]*">/, () => { const R = out.rotate || {}; const on = R.on && (R.themes || []).length > 1; return `<meta name="theme-rotate" content="${on ? `${R.every || "day"}|${R.themes.join(",")}` : ""}">`; });
      const html4 = window.withStaticCopy ? window.withStaticCopy(html3, out) : html3;  // plain copy for search engines and link previews
      if (html4 !== html) tree.push({ path: "index.html", mode: "100644", type: "blob", content: html4 });
      tree.push({ path: "sitemap.xml", mode: "100644", type: "blob", content: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}</loc><lastmod>${d.toISOString().slice(0, 10)}</lastmod></url>\n</urlset>\n` });
      btn.textContent = "Publishing…";
      const t = await gh(`/repos/${REPO}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
      const c = await gh(`/repos/${REPO}/git/commits`, { method: "POST", body: JSON.stringify({ message: "Update website from the admin panel", tree: t.sha, parents: [ref.object.sha] }) });
      await gh(`/repos/${REPO}/git/refs/heads/${BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha }) });
      data = out; dirty = false; localStorage.removeItem(DRAFT_KEY); Object.keys(pendingFiles).forEach((k) => delete pendingFiles[k]);
      const now = await gh(`/repos/${REPO}/contents/data/site.json?ref=${c.sha}`); loadedSha = now.sha;
      setState(); render();
      say("Published. The live site updates in about a minute…", "ok", 0);
      waitLive(stamp);
    } catch (err) {
      say(err.status === 401 ? "Your token has expired or is wrong. Sign out and sign in again." : err.status === 403 || err.status === 404 ? "This token can't write to the website repository. Check its permissions." : "Couldn't publish: " + err.message, "bad", 9000);
    } finally { btn.textContent = "Publish"; setState(); }
  }
  async function waitLive(stamp) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 8000));
      try { const j = await (await fetch(SITE + "data/site.json?t=" + Date.now(), { cache: "no-store" })).json(); if (j.publishedAt === stamp) { say("Your changes are live on the website.", "ok", 8000); return; } } catch (e) {}
    }
    say("Published. GitHub is taking longer than usual; the site will update shortly.", "ok", 8000);
  }

  // ---------- sign in ----------
  async function signIn(t) {
    token = t.trim();
    try {
      const repo = await gh(`/repos/${REPO}`);
      if (!repo.permissions?.push) throw Object.assign(new Error("This token can read the repository but can't write to it. Give it Contents: Read and write."), { status: 0 });
      localStorage.setItem(TOKEN_KEY, token);
      await load();
    } catch (err) {
      token = ""; $("login").hidden = false; $("app").hidden = true; $("msg").hidden = true;
      $("login-err").textContent = err.status === 401 ? "GitHub didn't accept this token." : err.status === 404 ? "This token can't see the website repository. Choose SubhajitIITG.github.io under Repository access." : err.message;
    }
  }
  $("signin").onclick = () => signIn($("tok").value);
  $("tok").onkeydown = (e) => { if (e.key === "Enter") signIn($("tok").value); };
  $("logout").onclick = () => { if (dirty && !confirm("You have unpublished changes. They stay saved on this device. Sign out?")) return; localStorage.removeItem(TOKEN_KEY); location.reload(); };
  $("publish").onclick = publish;
  $("preview").onclick = () => { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); window.open("../?draft=1", "_blank"); };
  window.addEventListener("beforeunload", (e) => {
    if (dirty) localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    if (Object.keys(pendingFiles).length) { e.preventDefault(); e.returnValue = ""; } // the new CV is only kept until you publish
  });

  if (token) signIn(token); else $("login").hidden = false;
})();
