// Write the plain-HTML copy of data/site.json into index.html (the admin panel does the same when publishing).
// Run: node tools/prerender.js
const fs = require("fs"), path = require("path");
const { withStaticCopy } = require("./static-copy.js");
const root = path.join(__dirname, ".."), file = path.join(root, "index.html");
const data = JSON.parse(fs.readFileSync(path.join(root, "data/site.json"), "utf8"));
fs.writeFileSync(file, withStaticCopy(fs.readFileSync(file, "utf8"), data));
console.log("static copy written");
