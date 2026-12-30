/* Plain-HTML copy of the page content, written into index.html between <!--static:start--> and <!--static:end-->.
   Search engines and link previews that don't run scripts read this; the real page replaces it as soon as site.js runs.
   Used by the admin panel when publishing and by tools/prerender.js. */
(function (root) {
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // keep simple inline markup (<b>, <i>, <sub>, <sup>), drop everything else; $…$ maths stays as written
  const keep = (s) => String(s ?? "").replace(/<(?!\/?(b|i|em|strong|sub|sup)>)[^>]*>/g, "");
  const a = (url, text) => (url ? `<a href="${esc(url)}">${text}</a>` : text);
  function staticCopy(d) {
    const P = d.profile || {}, name = [P.firstName, P.lastName].filter(Boolean).join(" ");
    const out = [];
    // the name is already the page heading (h1) in the hero
    if (P.lead) out.push(`<p>${keep(P.lead)}</p>`);
    if (P.availability) out.push(`<p><b>${keep(P.availability)}</b></p>`);
    const links = [...(P.cv ? [{ label: "Curriculum vitae", url: P.cv }] : []), ...(P.links || [])];
    if (links.length) out.push(`<p>${links.map((l) => a(l.url, esc(l.label))).join(" · ")}</p>`);
    const R = d.research || {};
    if ((R.areas || []).length) {
      out.push(`<h2>Research</h2>${R.intro ? `<p>${keep(R.intro)}</p>` : ""}<ul>${R.areas.map((x) => `<li><b>${keep(x.title)}</b>: ${keep(x.text)}</li>`).join("")}</ul>`);
    }
    const papers = (d.publications || {}).papers || [];
    if (papers.length) {
      out.push(`<h2>Publications</h2><ol reversed>${papers.map((p) => {
        const ref = p.status === "published" ? keep(p.journal) : esc(p.note || (p.status === "accepted" ? "Accepted" : "Preprint"));
        return `<li>${keep(p.authors)}, “${keep(p.title)}”, ${ref}${p.year ? ` (${esc(p.year)})` : ""}${p.arxiv ? `, ${a("https://arxiv.org/abs/" + p.arxiv, "arXiv:" + esc(p.arxiv))}` : ""}${p.doi ? `, ${a("https://doi.org/" + p.doi, "doi")}` : ""}.</li>`;
      }).join("")}</ol>`);
    }
    const T = d.talks || {};
    if ((T.items || []).length) out.push(`<h2>Talks</h2><ul>${T.items.map((t) => `<li>${esc(t.date)}: ${a(t.url, keep(t.title))}, ${esc(t.place)}${t.kind ? ` (${esc(t.kind)})` : ""}</li>`).join("")}</ul>`);
    const E = (d.education || {}).items || [];
    const eli = (e) => `<li>${esc(e.when)}: ${esc(e.degree)}, ${esc(e.place)}${e.note ? `. ${keep(e.note)}` : ""}</li>`;
    if (E.length) out.push(`<h2>Education</h2><ul>${E.map(eli).join("")}</ul>`);
    const V = (d.visits || {}).items || [];
    if (V.length) out.push(`<h2>Research visits</h2><ul>${V.map(eli).join("")}</ul>`);
    const H = d.honours || {};
    if ((H.awards || []).length) out.push(`<h2>Achievements</h2><ul>${H.awards.map((x) => `<li>${x.when ? esc(x.when) + ": " : ""}${keep(x.text)}</li>`).join("")}</ul>`);
    if ((H.teaching || []).length) out.push(`<h2>Teaching and experience</h2>${H.teachingNote ? `<p>${keep(H.teachingNote)}</p>` : ""}<ul>${H.teaching.map((x) => `<li>${x.when ? esc(x.when) + ": " : ""}${keep(x.text)}</li>`).join("")}</ul>`);
    const S = (d.group || {}).supervisors || [];
    if (S.length) out.push(`<h2>Supervisors</h2><ul>${S.map((s) => `<li>${a(s.inspire, esc(s.name))}, ${esc(s.role)}, ${esc(s.affiliation)}</li>`).join("")}</ul>`);
    return `<div id="static-copy">\n${out.join("\n")}\n</div>`;
  }
  // the top of the page (intro, availability, photo, links, map caption) written in exactly as site.js builds it,
  // so the page is complete when it first appears and nothing below it jumps down a moment later
  function withHero(html, d) {
    const P = d.profile || {}, name = [P.firstName, P.lastName].filter(Boolean).join(" ");
    const links = (P.cv ? `<li><a class="cv" href="${esc(P.cv)}" target="_blank" rel="noopener">Curriculum vitae</a></li>` : "") + (P.links || []).map((l) => `<li><a href="${esc(l.url)}">${l.label}</a></li>`).join("");
    const avail = String(P.availability || "").split(/\s+·\s+/).map((x) => `<span>${x}</span>`).join('<span class="sep">·</span>');
    return html
      .replace(/<p class="lead" id="lead">[\s\S]*?<\/p>/, () => `<p class="lead" id="lead">${P.lead || ""}</p>`)
      .replace(/<p class="avail" id="avail"( hidden)?>[\s\S]*?<\/p>/, () => `<p class="avail" id="avail"${P.availability ? "" : " hidden"}>${P.availability ? avail : ""}</p>`)
      .replace(/<img class="portrait" id="portrait"[^>]*>/, () => P.photo ? `<img class="portrait" id="portrait" src="${esc(P.photo)}" alt="${esc(name)}" width="288" height="288"${P.photoPos ? ` style="object-position:${esc(P.photoPos)}"` : ""}>` : `<img class="portrait" id="portrait" alt="" hidden>`)
      .replace(/<ul class="links" id="links">[\s\S]*?<\/ul>/, () => `<ul class="links" id="links">${links}</ul>`)
      .replace(/<figcaption id="map-caption">[\s\S]*?<\/figcaption>/, () => `<figcaption id="map-caption">${P.mapCaption || ""}</figcaption>`);
  }
  // put the copy into the page source
  function withStaticCopy(html, d) {
    html = withHero(html, d);
    const block = `<!--static:start-->${staticCopy(d)}<!--static:end-->`;
    return /<!--static:start-->[\s\S]*?<!--static:end-->/.test(html)
      ? html.replace(/<!--static:start-->[\s\S]*?<!--static:end-->/, () => block)
      : html.replace('<main class="wrap">', () => `<main class="wrap">\n${block}`);
  }
  root.staticCopy = staticCopy; root.withStaticCopy = withStaticCopy;
  if (typeof module !== "undefined") module.exports = { staticCopy, withStaticCopy };
})(typeof window !== "undefined" ? window : globalThis);
