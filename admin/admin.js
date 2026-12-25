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
  function say(text, kind = "", ms = 4000) {
    const m = $("msg"); m.textContent = text; m.className = "msg " + kind; m.hidden = false;
    clearTimeout(msgTimer); if (ms) msgTimer = setTimeout(() => { m.hidden = true; }, ms);
  }
  async function gh(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}) } });
    if (!r.ok) { let t = ""; try { t = (await r.json()).message; } catch (e) {} const err = new Error(`${r.status} ${t}`); err.status = r.status; throw err; }
    return r.status === 204 ? null : r.json();
  }
  const b64ToText = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
  function setState() {
    $("state").textContent = dirty ? "Unpublished changes (saved on this device)" : "Everything is published";
    $("publish").disabled = !dirty;
  }
  let saveTimer;
  function changed() {
    dirty = true; setState();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); localStorage.setItem(BASE_KEY, loadedSha || ""); } catch (e) { say("This device is out of storage for drafts. Publish soon.", "bad"); } }, 300);
  }

  // ---------- form schema ----------
  const STATUS = [["preprint", "Preprint"], ["accepted", "Accepted"], ["published", "Published in a journal"]];
  const SECTIONS = [
    { key: "profile", title: "Profile", hint: "Your name, introduction, photo and the links at the top of the page.", base: "profile", fields: [
      { row: [{ k: "firstName", label: "First name" }, { k: "lastName", label: "Last name" }] },
      { k: "lead", label: "Introduction", type: "textarea", help: "Shown beside your name. Use <b>…</b> for bold." },
      { k: "photo", label: "Portrait photo", type: "image", max: 800, help: "Optional. A square, well-lit photo works best." },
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
    { key: "highlights", title: "Highlights", hint: "One card per paper, shown in a single row that moves along by itself; the newest card comes first. Inside a card the plots change by themselves, each with its own title and explanation. Shown after Research; hidden while empty.", base: "highlights", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { row: [{ k: "delay", label: "Each plot stays for (seconds)", type: "number", help: "Default 10" }, { k: "rowDelay", label: "Row moves to the next card every (seconds)", type: "number", help: "Default 12" }] },
      { k: "items", label: "Highlights (one card per paper)", type: "list", add: "Add a paper card", addTop: true, blank: () => ({ arxiv: "", slides: [{ image: "", title: "", text: "" }] }),
        item: [{ k: "arxiv", label: "From which paper", type: "paper", help: "The link to this paper stays at the bottom of the card." },
          { k: "slides", label: "Plots", type: "list", add: "Add a plot", blank: () => ({ image: "", title: "", text: "" }),
            item: [{ k: "image", label: "Plot or figure", type: "image", max: 1800, keepPng: true, help: "PNG keeps plots sharp." },
              { k: "title", label: "Title for this plot", help: "One line, for example: EDMs bound CP-violating top couplings" },
              { k: "text", label: "Why this plot matters", type: "textarea", help: "Two or three sentences in plain words. It changes together with the plot." }],
            summary: (x) => x.title || "New plot" }],
        summary: (x) => { const s = x.slides || []; return ((s[0] && s[0].title) || "New paper card") + (s.length > 1 ? ` <small>(${s.length} plots)</small>` : ""); } },
    ] },
    { key: "publications", title: "Publications", hint: "Newest paper first. Numbers are given automatically, so the newest paper has the highest number.", base: "publications", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "papers", label: "Papers", type: "list", add: "Add a paper", addTop: true, numbered: true, blank: () => ({ year: new Date().getFullYear(), title: "", authors: "", status: "preprint", note: "", journal: "", doi: "", arxiv: "", topics: [] }),
        item: [
          { type: "fill" },
          { k: "title", label: "Title", type: "textarea", help: "Use <i>…</i> for italics." },
          { k: "authors", label: "Authors", help: "Your name is made bold automatically." },
          { row: [{ k: "year", label: "Year", type: "number" }, { k: "status", label: "Status", type: "select", options: STATUS }, { k: "note", label: "Status label", help: "For example: Accepted in PRD" }] },
          { row: [{ k: "journal", label: "Journal reference", help: "For example: <i>JHEP</i> 11 (2026) 106" }, { k: "doi", label: "DOI", help: "Makes the journal reference a link" }] },
          { k: "topics", label: "Topics on the energy map", type: "topics" },
        ], summary: (x) => `${plain(x.title) || "New paper"} <span style="color:var(--muted)">(${x.year})</span>` },
    ] },
    { key: "topics", title: "Energy map", hint: "The topics drawn on the energy scale. Tick a topic on each paper in Publications to link them. Labels place themselves so they don't overlap.", base: null, fields: [
      { k: "topics", label: "Topics", type: "list", add: "Add a topic", blank: () => ({ id: "t" + Date.now().toString(36), label: "", chip: "", energy: 100 }),
        item: [{ row: [{ k: "label", label: "Label on the map" }, { k: "chip", label: "Short name on papers" }] },
          { row: [{ k: "energy", label: "Energy (GeV)", type: "number" }, { k: "energyTo", label: "Up to (GeV), for a range", type: "number", help: "Leave empty for a single point" }] }],
        summary: (x) => `${x.label || "New topic"} <span style="color:var(--muted)">(${x.energy}${x.energyTo ? "–" + x.energyTo : ""} GeV)</span>` },
    ] },
    { key: "talks", title: "Talks", base: "talks", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "items", label: "Talks and posters", type: "list", add: "Add a talk", addTop: true, blank: () => ({ date: "", title: "", url: "", flag: "🇮🇳", place: "", kind: "Talk" }),
        item: [{ k: "title", label: "Title", type: "textarea" }, { row: [{ k: "date", label: "Date", help: "For example: 8–12 June 2026" }, { k: "kind", label: "Type", help: "Talk, Parallel talk, Poster, Seminar…" }] },
          { row: [{ k: "place", label: "Event and place" }, { k: "flag", label: "Country flag", help: "An emoji such as 🇮🇳 🇨🇭 🇫🇷" }] }, { k: "url", label: "Link to slides or the talk page", type: "url" }],
        summary: (x) => `${plain(x.title) || "New talk"} <span style="color:var(--muted)">${x.date}</span>` },
      { k: "schools", label: "Schools and workshops", type: "list", add: "Add a school", addTop: true, item: [{ k: "title", label: "Title", type: "textarea" }, { row: [{ k: "date", label: "Date" }, { k: "place", label: "Place" }] }], summary: (x) => `${plain(x.title) || "New school"} <span style="color:var(--muted)">${x.date || ""}</span>` },
    ] },
    { key: "education", title: "Education", base: "education", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "items", label: "Education", type: "list", add: "Add an entry", addTop: true, item: [{ row: [{ k: "degree", label: "Degree or role" }, { k: "when", label: "Years" }] }, { k: "place", label: "Institution" }, { k: "logo", label: "Logo", type: "image", max: 300, square: true }], summary: (x) => `${x.degree || "New entry"} <span style="color:var(--muted)">${x.when || ""}</span>` },
    ] },
    { key: "group", title: "Group", base: "group", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "supervisor", label: "Supervisor", type: "object", item: [{ k: "photo", label: "Photo", type: "image", max: 500, square: true, help: "Shown as a circle. Leave empty to show initials." }, { k: "photoFull", label: "Full photo (opens on click)", type: "image", max: 1600, help: "Optional." }, { row: [{ k: "name", label: "Name" }, { k: "role", label: "Role" }] }, { k: "affiliation", label: "Affiliation" }, { row: [{ k: "inspire", label: "INSPIRE-HEP link", type: "url" }, { k: "scholar", label: "Google Scholar link", type: "url" }] }] },
      { k: "members", label: "Members", type: "list", add: "Add a member", item: [{ row: [{ k: "name", label: "Name" }, { k: "url", label: "Profile link (optional)", type: "url" }] }], summary: (x) => x.name },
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
      { k: "items", label: "Contact details", type: "list", add: "Add a detail", item: [{ k: "label", label: "Label" }, { k: "value", label: "Shown text" }, { k: "url", label: "Link (mailto:… for email, optional)" }], summary: (x) => `${x.label}: ${x.value}` },
    ] },
    { key: "gallery", title: "Gallery", hint: "All photos (group, conferences, visits) in one slider at the end of the page. They change by themselves in random order, with the caption on the photo. Visitors can click to enlarge. Hidden while empty.", base: "gallery", fields: [
      { k: "blurb", label: "Short line under the heading" },
      { k: "delay", label: "Each photo stays for (seconds)", type: "number", help: "Default 3. Photos are picked in random order." },
      { k: "items", label: "Photos", type: "list", add: "Add a photo", addTop: true, blank: () => ({ src: "", caption: "", place: "", date: "" }),
        item: [{ k: "src", label: "Photo", type: "image", max: 1800 }, { k: "caption", label: "Caption", help: "Shown on the photo. For example: Group photo, or the conference name" }, { row: [{ k: "place", label: "Place (optional)" }, { k: "date", label: "Date (optional)" }] }],
        summary: (x) => x.caption || "Photo" },
    ] },
    { key: "appearance", title: "Colours and fonts", hint: "What every visitor sees. Choose, then press Publish.", base: null, fields: [{ k: "theme", label: "Colour scheme", type: "theme" }, { k: "font", label: "Typefaces", type: "font" }] },
    { key: "visitors", title: "Visitors", hint: "Count visits with GoatCounter: free, no cookies and no cookie banner needed.", base: "analytics", fields: [{ type: "visitors" }, { k: "goatcounter", label: "GoatCounter code", help: "The name you chose at goatcounter.com, for example subhajitkala" }] },
  ];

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
      wrap.innerHTML = `<label for="${id}">${f.label}</label><textarea id="${id}" rows="3"></textarea>${help}`;
      const ta = wrap.querySelector("textarea"); ta.value = obj[f.k] ?? "";
      ta.oninput = () => { obj[f.k] = ta.value; changed(); refreshSummary(wrap); };
    } else if (type === "lines") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><textarea id="${id}" rows="4"></textarea>${help}`;
      const ta = wrap.querySelector("textarea"); ta.value = (obj[f.k] || []).join("\n");
      ta.oninput = () => { obj[f.k] = ta.value.split("\n").map((x) => x.trim()).filter(Boolean); changed(); };
    } else if (type === "select") {
      wrap.innerHTML = `<label for="${id}">${f.label}</label><select id="${id}">${f.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>${help}`;
      const sel = wrap.querySelector("select"); sel.value = obj[f.k] ?? f.options[0][0];
      sel.onchange = () => { obj[f.k] = sel.value; changed(); };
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
      const show = () => { pic.innerHTML = obj[f.k] ? `<img src="${esc(imgSrc(obj[f.k]))}" alt="">` : `<span class="none">No image</span>`; rm.hidden = !obj[f.k]; };
      show();
      wrap.querySelector("input").onchange = async (e) => {
        const file = e.target.files[0]; if (!file) return;
        try { obj[f.k] = await readImage(file, f.max || 1200, f.square, f.keepPng); show(); changed(); say("Image added. It will be uploaded when you publish.", "ok"); }
        catch (err) { say(err.message, "bad"); }
      };
      rm.onclick = () => { obj[f.k] = ""; show(); changed(); };
    } else if (type === "theme") {
      const opts = [["wine", "Wine", "#4a1023"], ["olive", "Olive", "#2f3a1c"], ["navy", "Navy", "#0b1636"], ["teal", "Teal", "#0f3a3c"], ["charcoal", "Charcoal and brass", "#262422"], ["slate", "Slate and copper", "#2a3442"]];
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="themes">${opts.map(([v, l, c]) => `<label><input type="radio" name="theme" value="${v}"><span class="sw" style="background:${c}"></span>${l}</label>`).join("")}</div>
        <small>Preview each one: ${opts.map(([v, l]) => `<a href="../?theme=${v}" target="_blank" rel="noopener">${l}</a>`).join(", ")}</small>`;
      wrap.querySelectorAll("input").forEach((r) => { r.checked = r.value === (obj.theme || "wine"); r.onchange = () => { obj.theme = r.value; changed(); }; });
    } else if (type === "pdf") {
      wrap.innerHTML = `<span class="lab">${f.label}</span><div class="img"><span class="cvstate"></span><label class="btn small primary" style="color:#fff">Upload new CV (PDF)<input type="file" accept="application/pdf,.pdf" hidden></label></div>${help}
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
      wrap.querySelectorAll("input").forEach((r) => { r.checked = r.value === (obj.font || "classic"); r.onchange = () => { obj.font = r.value; changed(); }; });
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
    } else if (type === "object") {
      wrap.className = "card";
      wrap.innerHTML = `<span class="lab">${f.label}</span>`;
      obj[f.k] = obj[f.k] || {};
      f.item.forEach((x) => wrap.append(fieldEl(x, obj[f.k])));
    } else if (type === "list") {
      wrap.innerHTML = `<span class="lab">${f.label}</span>${help}<div class="list"></div><button type="button" class="btn small">+ ${f.add || "Add"}</button>`;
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
          d._sum = () => { d.querySelector(".t").innerHTML = (typeof it === "object" && f.summary ? f.summary(it) : "") || "(empty)"; };
          d._sum();
          const body = d.querySelector(".body");
          d._rebuild = () => { body.innerHTML = ""; f.item.forEach((x) => body.append(fieldEl(x, it))); d._sum(); };
          f.item.forEach((x) => body.append(fieldEl(x, it)));
          d.querySelectorAll("[data-a]").forEach((b) => b.onclick = (e) => {
            e.preventDefault(); e.stopPropagation();
            const a = b.dataset.a;
            if (a === "del") { if (!confirm("Delete this entry?")) return; arr.splice(i, 1); draw(); }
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
    $("side").innerHTML = SECTIONS.map((s) => `<a href="#${s.key}"${s.key === current ? ' aria-current="page"' : ""}>${s.title}</a>`).join("");
    const main = $("main");
    main.innerHTML = `<div id="banners"></div><h2>${sec.title}</h2><p class="hint">${sec.hint || ""}</p>`;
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
        setState(); render(); };
      restoreNote.querySelector('[data-r="drop"]').onclick = () => { localStorage.removeItem(DRAFT_KEY); restoreNote = null; render(); };
    }
    const k = location.hash.slice(1); if (SECTIONS.some((s) => s.key === k)) current = k;
    $("app").hidden = false; ["preview", "publish", "logout"].forEach((i) => $(i).hidden = false);
    setState(); render(); $("msg").hidden = true;
  }

  // ---------- publish: one commit with site.json, new images and the default colour ----------
  async function publish() {
    if (!dirty) return;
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
      const html2 = html.replace(/<html lang="en"[^>]*>/, theme === "wine" ? '<html lang="en">' : `<html lang="en" data-theme="${theme}">`);
      if (html2 !== html) tree.push({ path: "index.html", mode: "100644", type: "blob", content: html2 });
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
