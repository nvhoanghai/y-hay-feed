// Tạo lại index.json từ các file ideas/YYYY-MM.json: node build-index.js
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const dir = path.join(__dirname, "ideas");
const files = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort();
let updated = "";
const entries = files.map(f => {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  const feed = JSON.parse(text);
  if (feed.updated > updated) updated = feed.updated;
  return { path: "ideas/" + f, count: feed.ideas.length, sha: crypto.createHash("sha1").update(text).digest("hex").slice(0, 12) };
});
const index = { version: 2, updated, total: entries.reduce((s, e) => s + e.count, 0), files: entries };
fs.writeFileSync(path.join(__dirname, "index.json"), JSON.stringify(index, null, 1) + "\n");
console.log(`index.json: ${index.total} ý trong ${entries.length} file`);
