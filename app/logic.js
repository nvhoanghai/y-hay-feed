// Phần logic thuần (không đụng DOM), dùng chung cho app và test.

export const TOPICS = [
  { id: "nang-suat", name: "Năng suất", emoji: "⏱️" },
  { id: "tam-ly", name: "Tâm lý học", emoji: "🧠" },
  { id: "tai-chinh", name: "Tài chính cá nhân", emoji: "💰" },
  { id: "suc-khoe", name: "Sức khoẻ", emoji: "🌿" },
  { id: "giao-tiep", name: "Giao tiếp", emoji: "💬" },
  { id: "su-nghiep", name: "Lãnh đạo & sự nghiệp", emoji: "🧭" },
  { id: "tu-duy", name: "Tư duy & ra quyết định", emoji: "♟️" },
  { id: "khoa-hoc", name: "Khoa học", emoji: "🔭" },
  { id: "triet-hoc", name: "Triết học & sống tốt", emoji: "🏺" },
  { id: "sang-tao", name: "Sáng tạo", emoji: "🎨" },
];
const byId = new Map(TOPICS.map((t) => [t.id, t]));

export function topicOf(id) {
  return byId.get(id) || { id, name: id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), emoji: "✨" };
}

/** Chữ thường, bỏ dấu, đ→d: để tìm kiếm không cần gõ dấu. */
export function normalize(s) {
  return s.toLowerCase().normalize("NFD").replace(/\p{Mn}+/gu, "").replace(/đ/g, "d");
}

/** Ngày địa phương dạng yyyy-MM-dd. */
export function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addDays(key, n) {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

export function readPerDay(read) {
  const out = {};
  for (const day of Object.values(read)) out[day] = (out[day] || 0) + 1;
  return out;
}

/** Số ngày liên tiếp đạt mục tiêu, tính đến hôm nay nếu đã đạt, không thì đến hôm qua. */
export function streak(perDay, goal, today) {
  const met = (k) => (perDay[k] || 0) >= goal;
  let day = met(today) ? today : addDays(today, -1);
  let n = 0;
  while (met(day)) { n++; day = addDays(day, -1); }
  return n;
}

/** Gộp theo id, bản mới thắng; xếp mới nhất trước rồi theo id. */
export function merge(base, incoming) {
  const map = new Map();
  for (const i of base) map.set(i.id, i);
  for (const i of incoming) map.set(i.id, i);
  return [...map.values()].sort((a, b) =>
    (a.added || "") < (b.added || "") ? 1 : (a.added || "") > (b.added || "") ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Đọc index.json; null nếu không phải index hợp lệ. */
export function parseIndex(text) {
  try {
    const x = JSON.parse(text);
    return Array.isArray(x.files) && x.files.length ? x : null;
  } catch { return null; }
}

/** Đọc một file ý tưởng; bỏ ý thiếu id hoặc tiêu đề. null nếu hỏng. */
export function parseFeed(text) {
  try {
    const x = JSON.parse(text);
    if (!Array.isArray(x.ideas)) return null;
    return x.ideas.filter((i) => i && typeof i.id === "string" && i.id.trim() && typeof i.title === "string" && i.title.trim())
      .map((i) => ({ topic: "tu-duy", body: "", added: "", ...i, source: { type: "article", title: "", author: "", url: "", ...(i.source || {}) } }));
  } catch { return null; }
}

/** Các file tháng có sha khác với bản đã tải. */
export function changedFiles(index, known) {
  return index.files.filter((f) => known[f.path] !== f.sha);
}

/** Thứ tự lướt: chủ đề đã chọn, chưa đọc trước (mới nhất trước), rồi ý đã đọc (đọc lâu nhất trước). */
export function feedOrder(ideas, s) {
  const pool = ideas.filter((i) => !i.mine && (!s.topics.length || s.topics.includes(i.topic)));
  const unread = pool.filter((i) => !(i.id in s.read));
  const read = pool.filter((i) => i.id in s.read).sort((a, b) => (s.read[a.id] < s.read[b.id] ? -1 : s.read[a.id] > s.read[b.id] ? 1 : 0));
  return unread.concat(read);
}

export function searchIdeas(ideas, q) {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return ideas.filter((i) => {
    const hay = normalize(`${i.title} ${i.body} ${i.source.title} ${i.source.author} ${topicOf(i.topic).name}`);
    return words.every((w) => hay.includes(w));
  });
}

const KINDS = { book: "Sách", podcast: "Podcast", video: "Video", study: "Nghiên cứu", mine: "Của tôi" };
export function sourceLabel(i) {
  const kind = KINDS[i.source.type] || "Bài viết";
  return [i.source.title ? `${kind}: ${i.source.title}` : "", i.source.author].filter(Boolean).join(" · ");
}

export const DEFAULT_STATE = {
  onboarded: false, topics: [], dailyGoal: 5, theme: "system", feedUrl: "",
  liked: [], read: {}, collections: [], myIdeas: [], lastSync: "", feedShas: {},
};

/** Đọc trạng thái đã lưu, bù trường thiếu, bỏ dữ liệu hỏng. */
export function loadState(text) {
  let x = {};
  try { x = JSON.parse(text || "{}") || {}; } catch { x = {}; }
  const s = { ...DEFAULT_STATE, ...x };
  if (!Array.isArray(s.topics)) s.topics = [];
  if (!Array.isArray(s.liked)) s.liked = [];
  if (!Array.isArray(s.collections)) s.collections = [];
  if (!Array.isArray(s.myIdeas)) s.myIdeas = [];
  if (typeof s.read !== "object" || Array.isArray(s.read) || !s.read) s.read = {};
  if (typeof s.feedShas !== "object" || !s.feedShas) s.feedShas = {};
  if (![3, 5, 10].includes(s.dailyGoal)) s.dailyGoal = 5;
  return s;
}
