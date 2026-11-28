// Kiểm tra ideas.json trước khi push: node check.js
const fs = require("fs");
const TOPICS = ["nang-suat","tam-ly","tai-chinh","suc-khoe","giao-tiep","su-nghiep","tu-duy","khoa-hoc","triet-hoc","sang-tao"];
const f = JSON.parse(fs.readFileSync(__dirname + "/ideas.json", "utf8"));
const errs = [];
const ids = new Set(), titles = new Set();
for (const i of f.ideas) {
  for (const k of ["id","title","body","topic","added"]) if (!i[k] || typeof i[k] !== "string") errs.push(`${i.id}: thiếu ${k}`);
  if (!TOPICS.includes(i.topic)) errs.push(`${i.id}: chủ đề lạ ${i.topic}`);
  if (!i.source || !i.source.title) errs.push(`${i.id}: thiếu nguồn`);
  if (ids.has(i.id)) errs.push(`trùng id ${i.id}`); ids.add(i.id);
  const t = i.title.toLowerCase().trim(); if (titles.has(t)) errs.push(`trùng tiêu đề "${i.title}"`); titles.add(t);
  const words = i.body.split(/\s+/).length; if (words > 160) errs.push(`${i.id}: quá dài (${words} từ)`);
}
if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
const byTopic = {}; f.ideas.forEach(i => byTopic[i.topic] = (byTopic[i.topic]||0)+1);
console.log(`OK: ${f.ideas.length} ý`, byTopic);
