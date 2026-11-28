import * as L from "./logic.js";

// ---------- tiện ích ----------
const $ = (s, r = document) => r.querySelector(s);
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const ICONS = {
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  save: '<path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z"/>',
  share: '<path d="M12 3.5v11M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>',
  open: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>',
  cards: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  books: '<path d="M4 4.5h4.5v15H4zM10.5 4.5H15v15h-4.5zM16.6 5.6l3.6-.9 3 14.6-3.6.9z" transform="translate(-1 0)"/>',
};
const icon = (n, on = false) => `<svg class="i${on ? " on" : ""}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

// ---------- dữ liệu ----------
const KEY = "yhay.state";
let S = L.loadState(localStorage.getItem(KEY));
function commit() { localStorage.setItem(KEY, JSON.stringify(S)); }

let months = new Map(); // path -> {path, sha, ideas}
let remote = [];
let ideas = [];
let byId = new Map();
function rebuild() {
  ideas = L.merge(remote, S.myIdeas);
  byId = new Map(ideas.map((i) => [i.id, i]));
}

function openDb() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open("yhay", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("months", { keyPath: "path" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
let dbp;
const db = () => (dbp ||= openDb());
async function dbAll() {
  const d = await db();
  return new Promise((ok, fail) => {
    const r = d.transaction("months").objectStore("months").getAll();
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
}
async function dbPut(rec) {
  const d = await db();
  return new Promise((ok, fail) => {
    const tx = d.transaction("months", "readwrite");
    tx.objectStore("months").put(rec);
    tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error);
  });
}
function remoteFromMonths() {
  remote = L.merge([], [...months.values()].sort((a, b) => (a.path < b.path ? -1 : 1)).flatMap((m) => m.ideas));
}

const feedUrl = () => (S.feedUrl.trim() || new URL("../index.json", location.href).href);
async function getText(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(res.status);
  return res.text();
}

let syncing = null;
/** Tải nội dung mới. Trả về số ý mới, hoặc -1 nếu lỗi. */
function sync() {
  return (syncing ||= (async () => {
    try {
      const url = feedUrl();
      const text = await getText(url);
      const index = L.parseIndex(text);
      const before = new Set(remote.map((i) => i.id));
      let failed = false;
      if (index) {
        const known = Object.fromEntries([...months.values()].map((m) => [m.path, m.sha]));
        for (const f of L.changedFiles(index, known)) {
          try {
            const list = L.parseFeed(await getText(new URL(f.path, url).href));
            if (!list) throw new Error("hỏng");
            const rec = { path: f.path, sha: f.sha, ideas: list };
            months.set(f.path, rec);
            await dbPut(rec);
          } catch { failed = true; }
        }
      } else {
        const list = L.parseFeed(text);
        if (!list) return -1;
        const rec = { path: url, sha: "", ideas: list };
        months.set(url, rec);
        await dbPut(rec);
      }
      remoteFromMonths();
      rebuild();
      S.lastSync = `${new Date().toTimeString().slice(0, 5)} ngày ${L.dayKey().split("-").reverse().join("/")}`;
      commit();
      const added = remote.filter((i) => !before.has(i.id)).length;
      return failed && !added ? -1 : added;
    } catch {
      return -1;
    } finally {
      syncing = null;
    }
  })());
}

// ---------- trạng thái người dùng ----------
const today = () => L.dayKey();
const readToday = () => Object.values(S.read).filter((d) => d === today()).length;
const streakNow = () => L.streak(L.readPerDay(S.read), S.dailyGoal, today());
const isSaved = (id) => S.collections.some((c) => c.ideaIds.includes(id));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

function markRead(id) {
  if (S.read[id]) return;
  S.read[id] = today(); commit();
  updateFeedHeader();
}
function toggleLike(id) {
  S.liked = S.liked.includes(id) ? S.liked.filter((x) => x !== id) : [...S.liked, id];
  commit(); patchCards(id);
}
function toggleInColl(cid, id) {
  S.collections = S.collections.map((c) => c.id !== cid ? c
    : { ...c, ideaIds: c.ideaIds.includes(id) ? c.ideaIds.filter((x) => x !== id) : [id, ...c.ideaIds] });
  commit();
}

// ---------- giao diện ----------
function applyTheme() {
  const dark = S.theme === "dark" || (S.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $('meta[name="theme-color"]').content = dark ? "#1E1812" : "#FBF6EC";
}
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

function actionsHtml(i) {
  const liked = S.liked.includes(i.id), saved = isSaved(i.id);
  const url = /^https?:\/\//i.test(i.source.url || "") ? i.source.url : "";
  return `<button class="ibtn like${liked ? " on" : ""}" data-act="like" data-id="${esc(i.id)}" aria-label="Thích">${icon("heart", liked)}</button>
    <button class="ibtn save${saved ? " on" : ""}" data-act="save" data-id="${esc(i.id)}" aria-label="Lưu">${icon("save", saved)}</button>
    <button class="ibtn" data-act="share" data-id="${esc(i.id)}" aria-label="Chia sẻ">${icon("share")}</button>
    ${url ? `<a class="ibtn" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Mở nguồn">${icon("open")}</a>` : ""}
    ${i.mine ? `<button class="ibtn" data-go="edit/${encodeURIComponent(i.id)}" aria-label="Sửa">${icon("edit")}</button>` : ""}`;
}

function cardHtml(i, big = false) {
  const t = L.topicOf(i.topic);
  return `<article class="card" data-card="${esc(i.id)}">
    <button class="chip" data-go="topic/${encodeURIComponent(i.topic)}">${t.emoji} ${esc(t.name)}</button>
    <h2>${esc(i.title)}</h2>
    <p class="body">${esc(i.body)}</p>
    ${big ? '<div class="fill"></div>' : ""}
    ${i.source.title ? `<div class="src">${esc(L.sourceLabel(i))}</div>
      <button class="more-src" data-go="source/${encodeURIComponent(i.source.title)}">Xem các ý cùng nguồn →</button>` : ""}
    <div class="actions">${actionsHtml(i)}</div>
  </article>`;
}

function patchCards(id) {
  const i = byId.get(id);
  if (!i) return;
  document.querySelectorAll(`[data-card="${CSS.escape(id)}"] .actions`).forEach((el) => (el.innerHTML = actionsHtml(i)));
}

const topicChips = (sel) => `<div class="chips">${L.TOPICS.map((t) =>
  `<button class="chip${sel.includes(t.id) ? " on" : ""}" data-topic="${t.id}">${t.emoji} ${esc(t.name)}</button>`).join("")}</div>`;
const goalChips = (g) => `<div class="chips">${[[3, "Nhẹ nhàng"], [5, "Đều đặn"], [10, "Chăm chỉ"]].map(([n, l]) =>
  `<button class="chip${g === n ? " on" : ""}" data-goal="${n}">${n} ý · ${l}</button>`).join("")}</div>`;
const topBar = (title, extra = "") =>
  `<header class="top sub"><button class="ibtn" data-act="back" aria-label="Quay lại">${icon("back")}</button><h1>${esc(title)}</h1>${extra}</header>`;

// ---------- điều hướng ----------
const route = () => decodeURI(location.hash.replace(/^#\/?/, "")) || "feed";
let depth = 0;
function go(r) { depth++; location.hash = "#/" + r; }
function back() {
  if (depth > 0) { depth--; history.back(); } else { location.replace("#/feed"); }
}
addEventListener("hashchange", () => render());

const limits = {}; // giới hạn số ý hiện ra theo từng trang
const PAGE = 40;

let cleanup = () => {};
function render() {
  cleanup(); cleanup = () => {};
  $("#modal").innerHTML = "";
  let r = route();
  if (!S.onboarded) r = "onboarding";
  const [name, ...rest] = r.split("/");
  const arg = decodeURIComponent(rest.join("/"));
  const main = ["feed", "explore", "library"].includes(name);
  renderTabs(main ? name : null);
  const v = $("#view");
  const views = { onboarding, feed, explore, library, settings, edit };
  if (views[name]) views[name](v, arg);
  else if (["topic", "source", "coll", "liked", "history", "mine"].includes(name)) list(v, name, arg);
  else feed(v);
}

function rerender() {
  const sc = $("#view .scroll");
  const top = sc ? sc.scrollTop : 0;
  render();
  const sc2 = $("#view .scroll");
  if (sc2) sc2.scrollTop = top;
}

function renderTabs(active) {
  const t = $("#tabs");
  t.hidden = !active;
  if (!active) return;
  t.innerHTML = [["feed", "cards", "Cho bạn"], ["explore", "search", "Khám phá"], ["library", "books", "Thư viện"]]
    .map(([k, ic, l]) => `<button class="${k === active ? "on" : ""}" data-tab="${k}"><span class="pill">${icon(ic)}</span>${l}</button>`).join("");
}

// ---------- các màn hình ----------
function onboarding(v) {
  const pick = { topics: [...S.topics], goal: S.dailyGoal };
  const draw = () => {
    const need = 3 - pick.topics.length;
    v.innerHTML = `<div class="hello">
      <p class="logo">Ý Hay</p>
      <p class="lead">Mỗi ngày vài ý tưởng ngắn, đọc 1 phút, rút ra từ sách, nghiên cứu và bài viết hay.</p>
      <h3>Bạn quan tâm đến gì? (chọn ít nhất 3)</h3>${topicChips(pick.topics)}
      <h3>Mục tiêu mỗi ngày</h3>${goalChips(pick.goal)}
      <div style="height:28px"></div>
      <button class="btn wide" id="start" ${need > 0 ? "disabled" : ""}>${need > 0 ? `Chọn thêm ${need} chủ đề` : "Bắt đầu đọc"}</button>
    </div>`;
    v.querySelectorAll("[data-topic]").forEach((b) => b.onclick = () => {
      const id = b.dataset.topic;
      pick.topics = pick.topics.includes(id) ? pick.topics.filter((x) => x !== id) : [...pick.topics, id];
      draw();
    });
    v.querySelectorAll("[data-goal]").forEach((b) => b.onclick = () => { pick.goal = +b.dataset.goal; draw(); });
    $("#start", v).onclick = () => {
      S.onboarded = true; S.topics = pick.topics; S.dailyGoal = pick.goal; commit();
      location.replace("#/feed"); render();
    };
  };
  draw();
}

function feedHeaderText() {
  const n = readToday(), g = S.dailyGoal;
  return `Hôm nay ${Math.min(n, g)}/${g} ý${n >= g ? " ✓" : ""}   ·   🔥 ${streakNow()} ngày`;
}
function updateFeedHeader() {
  const t = $("#goal-text"), bar = $("#goal-bar");
  if (t) t.textContent = feedHeaderText();
  if (bar) bar.style.width = Math.min(100, (readToday() / S.dailyGoal) * 100) + "%";
}

const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function feed(v) {
  const order = L.feedOrder(ideas, S);
  const showInstall = isIos && !standalone && !localStorage.getItem("yhay.hideInstall");
  v.innerHTML = `<header class="top">
      <div class="grow"><h1>Cho bạn</h1><div class="sub-t" id="goal-text">${feedHeaderText()}</div></div>
      <button class="ibtn" data-go="settings" aria-label="Cài đặt">${icon("gear")}</button>
    </header>
    <div class="progress"><div id="goal-bar"></div></div>
    ${showInstall ? `<div class="banner"><span>Để cài app: bấm nút <b>Chia sẻ</b> ⬆︎ của Safari, rồi chọn <b>“Thêm vào MH chính”</b>.</span><button data-act="hide-install" aria-label="Ẩn">✕</button></div>` : ""}
    <div class="pager" id="pager"></div>`;
  updateFeedHeader();
  const pager = $("#pager", v);
  let shown = 0, timer = null;
  const endHtml = () => `<section class="page" data-end="1"><div class="end">
      <div class="big">🌾</div>
      ${order.length ? `<p><b>Bạn đã xem hết các ý hiện có.</b></p><p class="muted">Ý mới được thêm mỗi ngày. Bạn cũng có thể chọn thêm chủ đề trong Cài đặt.</p>`
        : `<p><b>Chưa có ý nào.</b></p><p class="muted">Cần có mạng ở lần mở đầu để tải nội dung.</p>`}
      <button class="btn ghost" data-act="sync-end">Cập nhật nội dung</button>
      <p id="sync-msg" class="muted"></p></div></section>`;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting || e.intersectionRatio < 0.6) continue;
      const id = e.target.dataset.id;
      clearTimeout(timer);
      if (id) timer = setTimeout(() => markRead(id), 3000);
      const idx = +e.target.dataset.idx;
      if (idx >= shown - 5) more();
    }
  }, { root: pager, threshold: [0.6] });
  function more() {
    if (shown >= order.length) return;
    const end = pager.querySelector("[data-end]");
    const html = order.slice(shown, shown + 15).map((i, k) =>
      `<section class="page" data-id="${esc(i.id)}" data-idx="${shown + k}">${cardHtml(i, true)}</section>`).join("");
    if (end) end.insertAdjacentHTML("beforebegin", html); else pager.insertAdjacentHTML("beforeend", html + endHtml());
    shown = Math.min(order.length, shown + 15);
    pager.querySelectorAll(".page:not([data-seen])").forEach((p) => { p.dataset.seen = 1; io.observe(p); });
  }
  if (order.length) more(); else pager.innerHTML = endHtml();
  cleanup = () => { io.disconnect(); clearTimeout(timer); };
}

function ideaList(items, key, empty) {
  if (!items.length) return `<div class="empty">${esc(empty)}</div>`;
  const n = limits[key] || PAGE;
  return items.slice(0, n).map((i) => cardHtml(i)).join("") +
    (items.length > n ? `<button class="btn ghost wide" data-more="${esc(key)}">Xem thêm (${items.length - n})</button>` : "");
}

function sourcesOf(list) {
  const m = new Map();
  for (const i of list) if (!i.mine && i.source.title) {
    const g = m.get(i.source.title) || { title: i.source.title, author: i.source.author, type: i.source.type, n: 0 };
    g.n++; m.set(i.source.title, g);
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.title.localeCompare(b.title, "vi"));
}
const sourceRow = (g) => `<button class="row" data-go="source/${encodeURIComponent(g.title)}">
    <span class="e">${g.type === "book" ? "📖" : g.type === "podcast" ? "🎧" : g.type === "study" ? "🔬" : "📰"}</span>
    <span class="grow"><b>${esc(g.title)}</b><span class="muted small">${esc([g.author, g.n + " ý"].filter(Boolean).join(" · "))}</span></span></button>`;

let lastQuery = "";
function explore(v) {
  v.innerHTML = `<header class="top"><h1>Khám phá</h1></header>
    <div class="scroll"><input class="search" id="q" type="search" placeholder="Tìm ý tưởng, sách, tác giả…" value="${esc(lastQuery)}" autocomplete="off">
    <div id="res"></div></div>`;
  const q = $("#q", v), res = $("#res", v);
  const draw = () => {
    lastQuery = q.value;
    if (q.value.trim()) {
      const found = L.searchIdeas(ideas, q.value);
      res.innerHTML = `<p class="muted">${found.length} kết quả</p>` +
        ideaList(found, "search", `Không tìm thấy ý nào cho “${q.value.trim()}”.`);
      return;
    }
    const counts = {};
    for (const i of ideas) if (!i.mine) counts[i.topic] = (counts[i.topic] || 0) + 1;
    const src = sourcesOf(ideas), n = limits.sources || PAGE;
    res.innerHTML = `<h3>Chủ đề</h3><div class="grid">${L.TOPICS.map((t) => `<button class="tile" data-go="topic/${t.id}">
        <span class="e">${t.emoji}</span><b>${esc(t.name)}</b><span class="muted small">${counts[t.id] || 0} ý</span></button>`).join("")}</div>
      <h3>Theo nguồn</h3>${src.slice(0, n).map(sourceRow).join("")}
      ${src.length > n ? `<button class="btn ghost wide" data-more="sources" style="margin-top:12px">Xem thêm (${src.length - n})</button>` : ""}`;
  };
  q.oninput = () => { limits.search = PAGE; draw(); };
  draw();
}

function library(v) {
  const mine = ideas.filter((i) => i.mine).length;
  v.innerHTML = `<header class="top"><h1>Thư viện</h1></header><div class="scroll">
    <div class="stats">
      <button class="stat" data-go="liked"><span class="e">❤️</span><span class="n">${S.liked.filter((id) => byId.has(id)).length}</span>Đã thích</button>
      <button class="stat" data-go="history"><span class="e">🕮</span><span class="n">${Object.keys(S.read).length}</span>Đã đọc</button>
      <button class="stat" data-go="mine"><span class="e">✍️</span><span class="n">${mine}</span>Ý của tôi</button>
    </div>
    <div class="top" style="padding:16px 0 4px"><h1 style="font-size:17px">Bộ sưu tập</h1>
      <button class="ibtn" data-act="new-coll" aria-label="Tạo bộ sưu tập">${icon("plus")}</button></div>
    ${S.collections.length ? S.collections.map((c) => `<button class="row coll" data-go="coll/${c.id}"><span class="e">🗂️</span>
        <span class="grow"><b>${esc(c.name)}</b><span class="muted small">${c.ideaIds.length} ý</span></span></button>`).join("")
      : `<p class="muted">Tạo bộ sưu tập để gom các ý hay theo cách của bạn, ví dụ “Áp dụng tuần này”.</p>`}
  </div>`;
}

function list(v, kind, arg) {
  let title = "", items = [], empty = "Chưa có ý nào.", extra = "", head = "";
  const coll = kind === "coll" ? S.collections.find((c) => c.id === arg) : null;
  if (kind === "topic") { const t = L.topicOf(arg); title = `${t.emoji} ${t.name}`; items = ideas.filter((i) => i.topic === arg && !i.mine); }
  if (kind === "source") {
    title = arg; items = ideas.filter((i) => i.source.title === arg);
    const author = items.find((i) => i.source.author)?.source.author;
    head = `<p class="muted">${esc([author, items.length + " ý"].filter(Boolean).join(" · "))}</p>`;
  }
  if (kind === "coll") {
    if (!coll) return back();
    title = coll.name; items = coll.ideaIds.map((id) => byId.get(id)).filter(Boolean);
    empty = "Bộ sưu tập trống. Bấm biểu tượng lưu trên một ý để thêm vào đây.";
    extra = `<button class="ibtn" data-act="rename-coll" aria-label="Đổi tên">${icon("edit")}</button>
      <button class="ibtn" data-act="del-coll" aria-label="Xoá bộ sưu tập">${icon("trash")}</button>`;
  }
  if (kind === "liked") { title = "Đã thích"; items = S.liked.map((id) => byId.get(id)).filter(Boolean).reverse(); }
  if (kind === "history") {
    title = "Lịch sử đọc";
    items = Object.entries(S.read).sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)).map(([id]) => byId.get(id)).filter(Boolean);
  }
  if (kind === "mine") { title = "Ý của tôi"; items = ideas.filter((i) => i.mine); empty = "Bấm + để ghi lại ý tưởng của riêng bạn."; }
  v.innerHTML = topBar(title, extra) + `<div class="scroll">${head}${ideaList(items, kind + "/" + arg, empty)}</div>` +
    (kind === "mine" ? `<button class="fab" data-go="edit" aria-label="Viết ý mới">${icon("plus")}</button>` : "");
  v.dataset.coll = coll ? coll.id : "";
}

function edit(v, id) {
  const ex = id ? S.myIdeas.find((i) => i.id === id) : null;
  let topic = ex?.topic || "tu-duy";
  v.innerHTML = topBar(ex ? "Sửa ý" : "Viết ý mới",
    ex ? `<button class="ibtn" data-act="del-mine" data-id="${esc(ex.id)}" aria-label="Xoá">${icon("trash")}</button>` : "") +
    `<div class="scroll">
      <label class="field"><span>Tiêu đề</span><input id="f-title" value="${esc(ex?.title)}"></label>
      <label class="field"><span>Nội dung</span><textarea id="f-body">${esc(ex?.body)}</textarea></label>
      <h3>Chủ đề</h3><div id="f-topic"></div>
      <label class="field"><span>Nguồn (không bắt buộc)</span><input id="f-src" value="${esc(ex?.source.title)}"></label>
      <label class="field"><span>Tác giả (không bắt buộc)</span><input id="f-author" value="${esc(ex?.source.author)}"></label>
      <button class="btn wide" id="f-save">Lưu ý tưởng</button>
    </div>`;
  const tbox = $("#f-topic", v);
  const drawTopics = () => {
    tbox.innerHTML = topicChips([topic]);
    tbox.querySelectorAll("[data-topic]").forEach((b) => b.onclick = () => { topic = b.dataset.topic; drawTopics(); });
  };
  drawTopics();
  const title = $("#f-title", v), body = $("#f-body", v), saveBtn = $("#f-save", v);
  const check = () => (saveBtn.disabled = !title.value.trim() || !body.value.trim());
  title.oninput = body.oninput = check; check();
  saveBtn.onclick = () => {
    const src = $("#f-src", v).value.trim(), author = $("#f-author", v).value.trim();
    const idea = {
      id: ex?.id || "mine-" + uid(), title: title.value.trim(), body: body.value.trim(), topic,
      source: { type: src ? "article" : "mine", title: src, author, url: "" },
      added: ex?.added || today(), mine: true,
    };
    S.myIdeas = ex ? S.myIdeas.map((i) => (i.id === ex.id ? idea : i)) : [idea, ...S.myIdeas];
    commit(); rebuild(); toast("Đã lưu"); back();
  };
}

function settings(v) {
  const draw = () => {
    v.innerHTML = topBar("Cài đặt") + `<div class="scroll">
      <h3>Chủ đề quan tâm</h3>${topicChips(S.topics)}
      <h3>Mục tiêu mỗi ngày</h3>${goalChips(S.dailyGoal)}
      <h3>Giao diện</h3><div class="chips">${[["system", "Theo máy"], ["light", "Sáng"], ["dark", "Tối"]].map(([k, l]) =>
        `<button class="chip${S.theme === k ? " on" : ""}" data-theme-pick="${k}">${l}</button>`).join("")}</div>
      <h3>Nội dung</h3>
      <p class="muted">Đang có ${remote.length} ý.${S.lastSync ? ` Cập nhật lần cuối: ${esc(S.lastSync)}.` : ""}</p>
      <button class="btn ghost" data-act="sync-settings">Cập nhật nội dung ngay</button>
      <p class="muted" id="sync-msg"></p>
      <details><summary>Nâng cao</summary>
        <label class="field"><span>Địa chỉ nguồn nội dung (để trống = mặc định)</span>
        <input id="f-url" value="${esc(S.feedUrl)}" placeholder="${esc(new URL("../index.json", location.href).href)}" inputmode="url" autocapitalize="off"></label>
        <button class="btn text" id="save-url">Lưu địa chỉ</button>
      </details>
      <p class="muted small" style="margin-top:24px">Ý Hay web 1.0 · dùng cá nhân<br>Dữ liệu của bạn chỉ lưu trên máy này. Bản web không có nhắc đọc hằng ngày.</p>
    </div>`;
    v.querySelectorAll("[data-topic]").forEach((b) => b.onclick = () => {
      const id = b.dataset.topic;
      if (S.topics.includes(id) && S.topics.length <= 1) return toast("Cần giữ ít nhất 1 chủ đề");
      S.topics = S.topics.includes(id) ? S.topics.filter((x) => x !== id) : [...S.topics, id];
      commit(); keep(draw);
    });
    v.querySelectorAll("[data-goal]").forEach((b) => b.onclick = () => { S.dailyGoal = +b.dataset.goal; commit(); keep(draw); });
    v.querySelectorAll("[data-theme-pick]").forEach((b) => b.onclick = () => { S.theme = b.dataset.themePick; commit(); applyTheme(); keep(draw); });
    $("#save-url", v).onclick = () => { S.feedUrl = $("#f-url", v).value.trim(); commit(); toast("Đã lưu địa chỉ"); runSync($("#sync-msg", v)); };
  };
  draw();
}
function keep(draw) {
  const sc = $("#view .scroll"), top = sc ? sc.scrollTop : 0;
  draw();
  const sc2 = $("#view .scroll"); if (sc2) sc2.scrollTop = top;
}

async function runSync(msgEl, after) {
  if (msgEl) msgEl.textContent = "Đang cập nhật…";
  const n = await sync();
  const msg = n < 0 ? "Không tải được. Kiểm tra mạng rồi thử lại." : n === 0 ? "Đã mới nhất, chưa có ý mới." : `Đã thêm ${n} ý mới!`;
  after?.(n);
  const el = $("#sync-msg");
  if (el) el.textContent = msg; else toast(msg);
}

// ---------- hộp thoại ----------
function nameDialog(title, value = "") {
  return new Promise((done) => {
    const m = $("#modal");
    m.innerHTML = `<div class="backdrop center"><div class="dialog" role="dialog">
      <h2>${esc(title)}</h2><label class="field"><span>Tên</span><input id="d-name" value="${esc(value)}" maxlength="60"></label>
      <div class="right"><button class="btn text" id="d-no">Huỷ</button><button class="btn text" id="d-ok">Lưu</button></div></div></div>`;
    const inp = $("#d-name", m), ok = $("#d-ok", m);
    const check = () => (ok.disabled = !inp.value.trim());
    inp.oninput = check; check();
    setTimeout(() => inp.focus(), 50);
    const close = (v) => { m.innerHTML = ""; done(v); };
    $("#d-no", m).onclick = () => close(null);
    ok.onclick = () => close(inp.value.trim());
    inp.onkeydown = (e) => { if (e.key === "Enter" && inp.value.trim()) close(inp.value.trim()); };
  });
}

function saveSheet(id) {
  const m = $("#modal");
  const draw = () => {
    m.innerHTML = `<div class="backdrop" id="sheet-bg"><div class="sheet" role="dialog">
      <h2>Lưu vào bộ sưu tập</h2>
      ${S.collections.length ? S.collections.map((c) => `<label class="check"><input type="checkbox" data-coll="${c.id}" ${c.ideaIds.includes(id) ? "checked" : ""}>
        <span class="grow">${esc(c.name)}</span><span class="muted">${c.ideaIds.length}</span></label>`).join("")
        : `<p class="muted">Bạn chưa có bộ sưu tập nào.</p>`}
      <button class="btn text" id="s-new" style="padding-left:0">＋ Tạo bộ sưu tập mới</button>
      <div class="right"><button class="btn" id="s-done">Xong</button></div></div></div>`;
    m.querySelectorAll("[data-coll]").forEach((b) => b.onchange = () => { toggleInColl(b.dataset.coll, id); draw(); });
    $("#s-new", m).onclick = async () => {
      const name = await nameDialog("Bộ sưu tập mới");
      if (name) { S.collections = [...S.collections, { id: uid(), name, ideaIds: [id] }]; commit(); }
      draw();
    };
    const close = () => { m.innerHTML = ""; patchCards(id); };
    $("#s-done", m).onclick = close;
    $("#sheet-bg", m).onclick = (e) => { if (e.target.id === "sheet-bg") close(); };
  };
  draw();
}

async function share(i) {
  const label = L.sourceLabel(i);
  const text = `${i.title}\n\n${i.body}${label ? `\n\n— ${label}` : ""}\n(chia sẻ từ Ý Hay)`;
  try {
    if (navigator.share) await navigator.share({ title: i.title, text });
    else { await navigator.clipboard.writeText(text); toast("Đã chép vào bộ nhớ tạm"); }
  } catch { /* người dùng huỷ */ }
}

// ---------- bấm nút ----------
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-go],[data-act],[data-tab],[data-more]");
  if (!el) return;
  if (el.dataset.go !== undefined) return go(el.dataset.go);
  if (el.dataset.tab) {
    if (route().split("/")[0] === el.dataset.tab) return render();
    depth = 0; location.replace("#/" + el.dataset.tab); return;
  }
  if (el.dataset.more) { limits[el.dataset.more] = (limits[el.dataset.more] || PAGE) + PAGE; return rerender(); }
  const id = el.dataset.id, a = el.dataset.act;
  if (a === "back") return back();
  if (a === "like") return toggleLike(id);
  if (a === "save") return saveSheet(id);
  if (a === "share") return share(byId.get(id));
  if (a === "hide-install") { localStorage.setItem("yhay.hideInstall", "1"); el.parentElement.remove(); return; }
  if (a === "sync-end") return runSync($("#sync-msg"), (n) => { if (n > 0) render(); });
  if (a === "sync-settings") return runSync($("#sync-msg"), () => rerender());
  if (a === "new-coll") {
    const name = await nameDialog("Bộ sưu tập mới");
    if (name) { S.collections = [...S.collections, { id: uid(), name, ideaIds: [] }]; commit(); rerender(); }
    return;
  }
  const cid = $("#view").dataset.coll;
  if (a === "rename-coll") {
    const c = S.collections.find((x) => x.id === cid);
    const name = c && await nameDialog("Đổi tên bộ sưu tập", c.name);
    if (name) { S.collections = S.collections.map((x) => (x.id === cid ? { ...x, name } : x)); commit(); rerender(); }
    return;
  }
  if (a === "del-coll") {
    if (!confirm("Xoá bộ sưu tập này? Các ý trong đó vẫn còn trong app.")) return;
    S.collections = S.collections.filter((x) => x.id !== cid); commit(); return back();
  }
  if (a === "del-mine") {
    if (!confirm("Xoá ý này?")) return;
    S.myIdeas = S.myIdeas.filter((i) => i.id !== id);
    S.collections = S.collections.map((c) => ({ ...c, ideaIds: c.ideaIds.filter((x) => x !== id) }));
    S.liked = S.liked.filter((x) => x !== id);
    commit(); rebuild(); return back();
  }
});

// ---------- khởi động ----------
async function start() {
  applyTheme();
  try {
    for (const rec of await dbAll()) months.set(rec.path, rec);
  } catch { /* IndexedDB không dùng được: vẫn chạy, chỉ không lưu offline */ }
  remoteFromMonths(); rebuild();
  render();
  navigator.storage?.persist?.();
  const auto = async () => {
    const empty = !remote.length;
    const n = await sync();
    if (n > 0 && (empty || route() !== "feed")) rerender();
    else if (n > 0) toast(`Có ${n} ý mới`);
  };
  auto();
  let lastAuto = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastAuto > 30 * 60 * 1000) { lastAuto = Date.now(); auto(); }
  });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
