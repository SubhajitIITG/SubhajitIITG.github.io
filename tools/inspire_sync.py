#!/usr/bin/env python3
"""Keep the Publications list in data/site.json up to date from INSPIRE-HEP.

Run daily by .github/workflows/inspire-sync.yml, or by hand:
    python3 tools/inspire_sync.py            # update data/site.json
    python3 tools/inspire_sync.py --dry-run  # only print what would change

Rules
- A paper on INSPIRE that isn't on the site is added at the top as a preprint,
  conference paper or published paper, whichever INSPIRE says.
- A paper already on the site only ever moves forward: preprint/accepted ->
  published once INSPIRE has a journal reference. Its title, authors, topics
  and highlight cards are left as they are.
- Papers that aren't on INSPIRE, and anything else in site.json, are untouched.
"""
import json, re, sys, urllib.request, pathlib, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "site.json"
FIELDS = "arxiv_eprints,document_type,publication_info,titles,dois,authors.full_name,preprint_date,control_number,citation_count"


def author_id(data):
    for l in data.get("profile", {}).get("links", []):
        m = re.search(r"inspirehep\.net/authors/(\d+)", l.get("url", ""))
        if m:
            return m.group(1)
    raise SystemExit("No INSPIRE author link found under Profile links.")


def fetch(aid):
    url = f"https://inspirehep.net/api/literature?q=authors.recid%3A{aid}&size=250&sort=mostrecent&fields={FIELDS}"
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "personal-website-sync"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return [h["metadata"] for h in json.load(r)["hits"]["hits"]]


def journal_ref(pi):
    t = re.sub(r"\s+", " ", pi["journal_title"].replace(".", ". ")).strip()
    parts = [f"<i>{t}</i>", pi.get("journal_volume", ""), f"({pi['year']})" if pi.get("year") else "", pi.get("artid") or pi.get("page_start") or ""]
    return " ".join(p for p in parts if p)


def authors(rec):
    out = []
    for a in rec.get("authors", []):
        last, _, first = (x.strip() for x in a["full_name"].partition(","))
        ini = " ".join(w[0] + "." for w in re.split(r"[\s-]+", first) if w)
        out.append(f"{ini} {last}".strip())
    return ", ".join(out)


def kind(rec):
    """'conference', 'published' or 'preprint', as INSPIRE sees it."""
    types = rec.get("document_type", [])
    if "conference paper" in types or "proceedings" in types:
        return "conference"
    return "published" if any(p.get("journal_title") for p in rec.get("publication_info", [])) else "preprint"


def key_of(rec):
    ax = (rec.get("arxiv_eprints") or [{}])[0].get("value")
    doi = (rec.get("dois") or [{}])[0].get("value")
    return ax, doi


def sync(data, records):
    """Update data in place; return a list of human-readable changes."""
    papers = data.setdefault("publications", {}).setdefault("papers", [])
    changes, new = [], []
    for rec in records:
        ax, doi = key_of(rec)
        if not ax and not doi:
            continue
        cur = next((p for p in papers if (ax and p.get("arxiv") == ax) or (doi and p.get("doi") == doi)), None)
        k = kind(rec)
        pi = next((p for p in rec.get("publication_info", []) if p.get("journal_title")), None)
        if cur is None:
            year = (pi or {}).get("year") or int((rec.get("preprint_date") or str(datetime.date.today().year))[:4])
            title = next((t["title"] for t in rec.get("titles", []) if t.get("source") == "arXiv"), rec["titles"][0]["title"])
            p = {"year": year, "title": title, "authors": authors(rec), "status": k, "note": "", "journal": journal_ref(pi) if pi else "",
                 "doi": doi or "", "arxiv": ax or "", "topics": []}
            new.append((rec.get("preprint_date") or str(year), p))
            changes.append(f"Added: {title} ({k})")
        elif pi and cur.get("status") in ("preprint", "accepted", "conference", None, ""):
            if cur.get("status") == "conference" and k == "conference" and cur.get("journal"):
                continue
            target = "conference" if k == "conference" else "published"
            if cur.get("status") == target and cur.get("journal"):
                continue
            cur.update(status=target, journal=journal_ref(pi), year=pi.get("year") or cur.get("year"))
            if doi:
                cur["doi"] = doi
            if target == "published":
                cur["note"] = ""
            changes.append(f"Now {target}: {re.sub('<[^>]+>', '', cur.get('title', ''))} in {re.sub('<[^>]+>', '', cur['journal'])}")
    new.sort(key=lambda x: x[0], reverse=True)
    papers[:0] = [p for _, p in new]
    return changes


def stats(records):
    """Paper, citation and h-index counts, kept as a backup for the live numbers on the page."""
    def h(c):
        c = sorted(c, reverse=True)
        return sum(1 for i, v in enumerate(c) if v >= i + 1)
    all_c = [r.get("citation_count", 0) for r in records]
    pub = sum(1 for r in records if any(p.get("journal_title") for p in r.get("publication_info", [])))
    return {"papers": len(records), "published": pub, "citations": sum(all_c), "h": h(all_c),
            "asOf": datetime.date.today().isoformat()}


def main():
    dry = "--dry-run" in sys.argv
    data = json.loads(DATA.read_text())
    if data.get("inspireSync") is False:
        print("INSPIRE sync is switched off in the admin panel."); return
    records = fetch(author_id(data))
    changes = sync(data, records)
    for c in changes:
        print(c)
    st = stats(records); old = dict(data["publications"].get("stats") or {}); old.pop("asOf", None)
    counts_changed = {k: v for k, v in st.items() if k != "asOf"} != old
    if counts_changed:
        print(f"Counts: {st['papers']} papers, {st['citations']} citations, h-index {st['h']}")
        data["publications"]["stats"] = st
    if not changes and not counts_changed:
        print("Publications already match INSPIRE."); return
    if not dry:
        if changes:
            data["updated"] = datetime.date.today().strftime("%B %Y")
        DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
