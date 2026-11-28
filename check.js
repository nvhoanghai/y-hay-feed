// Kiểm tra mọi file ideas/YYYY-MM.json và index.json trước khi push: node check.js
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const TOPICS = ["nang-suat","tam-ly","tai-chinh","suc-khoe","giao-tiep","su-nghiep","tu-duy","khoa-hoc","triet-hoc","sang-tao"];
const dir = path.join(__dirname, "ideas");
const errs = [], ids = new Set(), titles = new Set(), byTopic = {};
let total = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
  if (!/^\d{4}-\d{2}\.json$/.test(f)) { errs.push(`tên file sai: ${f}`); continue; }
  const month = f.slice(0, 7);
  let feed;
  try { feed = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { errs.push(`${f}: JSON lỗi ${e.message}`); continue; }
  for (const i of feed.ideas) {
    total++;
    for (const k of ["id","title","body","topic","added"]) if (!i[k] || typeof i[k] !== "string") errs.push(`${i.id}: thiếu ${k}`);
    if (!TOPICS.includes(i.topic)) errs.push(`${i.id}: chủ đề lạ ${i.topic}`);
    if (!i.source || !i.source.title) errs.push(`${i.id}: thiếu nguồn`);
    if (i.added && !i.added.startsWith(month)) errs.push(`${i.id}: ngày ${i.added} nằm sai file ${f}`);
    if (ids.has(i.id)) errs.push(`trùng id ${i.id}`); ids.add(i.id);
    const t = (i.title || "").toLowerCase().trim(); if (titles.has(t)) errs.push(`trùng tiêu đề "${i.title}"`); titles.add(t);
    const words = (i.body || "").split(/\s+/).length; if (words > 160) errs.push(`${i.id}: quá dài (${words} từ)`);
    byTopic[i.topic] = (byTopic[i.topic] || 0) + 1;
  }
}
const index = JSON.parse(fs.readFileSync(path.join(__dirname, "index.json"), "utf8"));
for (const e of index.files) {
  const text = fs.readFileSync(path.join(__dirname, e.path), "utf8");
  if (crypto.createHash("sha1").update(text).digest("hex").slice(0, 12) !== e.sha) errs.push(`index.json cũ cho ${e.path}: chạy node build-index.js`);
}
if (index.total !== total) errs.push(`index.json cũ (total ${index.total} ≠ ${total}): chạy node build-index.js`);
if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
console.log(`OK: ${total} ý`, byTopic);
