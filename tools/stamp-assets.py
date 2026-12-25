#!/usr/bin/env python3
"""Give site.js and admin.js a version tag from their content, so browsers
never mix an old cached script with newer data. Run after editing either file:
    python3 tools/stamp-assets.py
"""
import hashlib, re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
for page, script in [("index.html", "site.js"), ("admin/index.html", "admin.js")]:
    p = root / page
    v = hashlib.sha1((p.parent / script).read_bytes()).hexdigest()[:10]
    html = p.read_text()
    new = re.sub(r'<script src="' + re.escape(script) + r'(\?v=[0-9a-f]+)?"></script>', f'<script src="{script}?v={v}"></script>', html)
    if new != html: p.write_text(new); print(f"{page}: {script}?v={v}")
