/* ==========================================
   中文圖書館：側邊欄 → 滑出書單 → 書名頁（章回按鈕）→ 文章頁
   資料：library.json（書目）、library/書名/第X回.json（正文，點進去才載入）
   使用方式：在 index.html 最後加上 <script src="library.js"></script>
   ========================================== */
(function () {
  /*PURE-START*/
  const ZH = "零一二三四五六七八九十";
  function zhNum(n) {                       // 1 → 一，10 → 十，21 → 二十一，100 → 一百
    if (n <= 10) return ZH[n];
    if (n < 20) return "十" + ZH[n % 10];
    if (n < 100) return ZH[Math.floor(n / 10)] + "十" + (n % 10 ? ZH[n % 10] : "");
    return ZH[Math.floor(n / 100)] + "百" + (n % 100 === 0 ? "" : (n % 100 < 10 ? "零" : "") + zhNum(n % 100));
  }
  const chapLabel = n => "第" + zhNum(n) + "回";
  const chapFile = n => "第" + zhNum(n) + "回.json";
  // 把一段文字裡的 [n] 換成可點的註釋按鈕
  function withNotes(text) {
    return text.replace(/\[(\d+)\]/g, (m, n) => `<sup class="lb-fn" data-n="${n}">[${n}]</sup>`);
  }
  /*PURE-END*/

  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const LIB = { books: null, cache: {}, book: null, chap: null };
  const jget = u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

  // ---------- 樣式 ----------
  const css = document.createElement("style");
  css.textContent = `
    #libPanel{position:fixed;top:0;left:-290px;width:270px;height:100vh;background:var(--card);z-index:1004;box-shadow:2px 0 12px rgba(0,0,0,.18);transition:left .3s ease;padding:70px 0 20px;display:flex;flex-direction:column}
    #libPanel.active{left:0}
    #libPanel .lp-head{padding:0 16px 10px;display:flex;align-items:center;gap:8px;border-bottom:1px dashed var(--bd)}
    #libPanel .lp-list{overflow-y:auto;flex:1;padding:8px 0}
    #libPanel .lp-item{padding:14px 22px;font-size:1.05rem;cursor:pointer;border-left:4px solid transparent}
    #libPanel .lp-item:hover{background:color-mix(in srgb,var(--ac) 8%,var(--card));color:var(--ac)}
    .lb-chapgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:12px}
    .lb-chapgrid button{margin:0;padding:10px 4px;font-size:.92rem}
    .lb-chapgrid button:disabled{opacity:.35}
    .lb-body{line-height:2;font-size:1.05rem}
    .lb-body .lb-p{text-indent:2em;margin:0 0 .6em}
    .lb-body .lb-yin{color:#9a3b1f;font-family:"Kaiti TC","KaiTi","STKaiti",serif;margin:0 0 1em;padding:0 .5em;text-indent:2em}
    .lb-body .lb-shi{margin:0 0 1em;padding-left:2.5em;color:var(--text-color)}
    .lb-body .lb-shi p{margin:0;line-height:1.9}
    .lb-fn{color:var(--ac);cursor:pointer;font-size:.72em;margin-left:1px}
    #libNote{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:1500;display:none;align-items:center;justify-content:center}
    #libNote.active{display:flex}
    #libNote .box{background:var(--card);border-radius:12px;padding:18px;max-width:86vw;width:360px;line-height:1.8}
    .lb-nav{display:flex;gap:8px;margin-top:18px}
    .lb-nav button{flex:1;margin:0}
  `;
  document.head.appendChild(css);

  // ---------- 側邊欄與滑出書單 ----------
  const panel = document.createElement("div");
  panel.id = "libPanel";
  panel.innerHTML = `<div class="lp-head"><button onclick="Lib.closePanel()" style="margin:0">←</button><strong>中文圖書館</strong></div><div class="lp-list" id="libList"></div>`;
  document.body.appendChild(panel);
  const note = document.createElement("div");
  note.id = "libNote";
  note.onclick = e => { if (e.target === note) note.classList.remove("active"); };
  document.body.appendChild(note);

  const navSettings = document.getElementById("navSettings");
  const navLib = document.createElement("div");
  navLib.className = "sidebar-item"; navLib.id = "navLib";
  navLib.textContent = "📚 中文圖書館";
  navLib.onclick = () => { if (location.hash === "#lib") route(); else location.hash = "#lib"; };
  navSettings.insertAdjacentElement("afterend", navLib);

  function setNav(on) {
    navLib.classList.toggle("active", on);
    ["navHome", "navSettings", "navSync", "navTown", "navVocab"].forEach(id => { const e = document.getElementById(id); if (e && on) e.classList.remove("active"); });
  }
  function showPanel() {
    const sb = document.getElementById("sidebar");
    if (sb && sb.classList.contains("active") && typeof toggleSidebar === "function") toggleSidebar();
    renderList();
    panel.classList.add("active");
  }
  function closePanel() { panel.classList.remove("active"); }

  async function loadBooks() {
    if (!LIB.books) LIB.books = (await jget("library.json")).books;
    return LIB.books;
  }
  async function renderList() {
    const list = document.getElementById("libList");
    list.innerHTML = `<p style="padding:14px 22px;opacity:.6">載入中…</p>`;
    try {
      const books = await loadBooks();
      list.innerHTML = books.map(b => `<div class="lp-item" onclick="Lib.openBook('${esc(b.id)}')">${esc(b.title)}<div style="font-size:.78rem;opacity:.6">${esc(b.dynasty)}・${esc(b.author)}</div></div>`).join("");
    } catch (e) { list.innerHTML = `<p style="padding:14px 22px">無法載入書目：${esc(e.message)}</p>`; }
  }

  // ---------- 主區：書名頁、文章頁 ----------
  function setApp(html) { A.innerHTML = html; window.scrollTo(0, 0); }
  async function showBook(id) {
    setApp(`<div class="card"><p class="meta"><span>載入中…</span></p></div>`);
    const books = await loadBooks();
    const b = books.find(x => x.id === id);
    if (!b) return setApp(`<div class="card"><p>找不到這本書。</p><button class="go" onclick="location.hash='#lib'">回到圖書館</button></div>`);
    LIB.book = b;
    const grid = Array.from({ length: b.chapters }, (_, i) => i + 1).map(n => {
      const ready = (b.ready || []).includes(n);
      return `<button ${ready ? "" : "disabled"} onclick="location.hash='#lib/${esc(b.id)}/${n}'">${chapLabel(n)}${ready ? "" : "<br><span style='font-size:.7rem;opacity:.7'>準備中</span>"}</button>`;
    }).join("");
    setApp(`<div class="card">
      <div class="header-row"><h2>${esc(b.title)}</h2></div>
      <p class="meta"><span>${esc(b.dynasty)}・${esc(b.author)}</span></p>
      <p style="line-height:1.8">${esc(b.intro)}</p>
      <div class="lb-chapgrid">${grid}</div>
      <p class="helper-text" style="margin-top:14px">文字來源：${esc(b.source || "維基文庫 https://zh.wikisource.org/zh-hant/%E7%B4%85%E6%A8%93%E5%A4%A2")}</p>
      <button class="go" style="background:var(--bd);color:var(--text-color);box-shadow:none" onclick="location.hash='#lib'">← 回到書單</button>
    </div>`);
  }
  async function loadChapter(bookId, n) {
    const key = bookId + "/" + n;
    if (!LIB.cache[key]) LIB.cache[key] = await jget(`library/${encodeURIComponent(bookId)}/${encodeURIComponent(chapFile(n))}`);
    return LIB.cache[key];
  }
  async function showChapter(bookId, n) {
    setApp(`<div class="card"><p class="meta"><span>載入中…</span></p></div>`);
    const books = await loadBooks();
    const b = books.find(x => x.id === bookId);
    let c;
    try { c = await loadChapter(bookId, n); } catch (e) {
      return setApp(`<div class="card"><p>這一回還沒有資料。</p><button class="go" onclick="location.hash='#lib/${esc(bookId)}'">回到目錄</button></div>`);
    }
    LIB.chap = c;
    const body = c.blocks.map(bl => {
      if (bl.t === "引") return `<div class="lb-yin">${withNotes(esc(bl.lines.join("")))}</div>`;
      if (bl.t === "詩") return `<div class="lb-shi">${bl.lines.map(l => `<p>${withNotes(esc(l))}</p>`).join("")}</div>`;
      return bl.lines.map(l => `<p class="lb-p">${withNotes(esc(l))}</p>`).join("");
    }).join("");
    const prev = n > 1 ? n - 1 : null, next = n < b.chapters ? n + 1 : null;
    setApp(`<div class="card">
      <div class="header-row" style="flex-wrap:wrap"><h2 style="font-size:1.1rem">${esc(b.title)}　${chapLabel(n)}</h2></div>
      <p class="meta"><span>${esc(c.title)}</span></p>
      <div class="lb-body">${body}</div>
      <p class="helper-text" style="margin-top:16px">文字來源：${esc(b.source || "維基文庫 https://zh.wikisource.org/zh-hant/%E7%B4%85%E6%A8%93%E5%A4%A2")}</p>
      <div class="lb-nav">
        <button ${prev ? "" : "disabled"} onclick="location.hash='#lib/${esc(bookId)}/${prev}'">← 上一回</button>
        <button onclick="location.hash='#lib/${esc(bookId)}'">目錄</button>
        <button ${next && (b.ready || []).includes(next) ? "" : "disabled"} onclick="location.hash='#lib/${esc(bookId)}/${next}'">下一回 →</button>
      </div>
    </div>`);
  }
  function openNote(n) {
    const text = LIB.chap && LIB.chap.notes && LIB.chap.notes[n];
    note.innerHTML = `<div class="box"><strong>註 ${n}</strong><p style="margin:8px 0 0">${esc(text || "（無註釋內容）")}</p></div>`;
    note.classList.add("active");
  }

  // ---------- 路由（網址）----------
  async function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    const parts = h.split("/");
    if (parts[0] !== "lib") { window.__libActive = false; setNav(false); return; }
    window.__libActive = true;
    const sm = document.getElementById("subjectModal"); if (sm) sm.classList.remove("active");
    setNav(true);
    const sub = document.getElementById("subjectNav"); if (sub) sub.style.display = "none";
    if (parts.length === 1) { showPanel(); setApp(`<div class="card"><h2>📚 中文圖書館</h2><p class="helper-text">從左側書單選一本書開始閱讀。</p></div>`); return; }
    closePanel();
    if (parts.length === 2) return showBook(parts[1]);
    return showChapter(parts[1], parseInt(parts[2], 10));
  }
  document.addEventListener("click", e => {
    const f = e.target.closest(".lb-fn"); if (f) openNote(f.dataset.n);
  });
  window.addEventListener("hashchange", route);

  // 與其他功能共用的切換：離開圖書館時收起書單
  const _sw = switchPage;
  switchPage = function (p) { if (p !== "library") { window.__libActive = false; closePanel(); setNav(false); } return _sw(p); };
  const _home = home;
  home = function () { if (window.__libActive) return; return _home(); };

  const _ts = toggleSidebar;
  toggleSidebar = function () { closePanel(); return _ts.apply(this, arguments); };
   
  window.Lib = { openBook: id => { closePanel(); location.hash = "#lib/" + id; }, closePanel };
  setTimeout(() => { if (location.hash.startsWith("#lib")) route(); }, 0);
  window.addEventListener("load", () => { if (location.hash.startsWith("#lib")) route(); });
  setTimeout(() => { if (location.hash.startsWith("#lib")) route(); }, 600);
})();
