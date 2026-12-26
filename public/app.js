(() => {
  "use strict";

  const CFG = Object.assign({ API_URL: "", MENUS: [] }, window.APP_CONFIG || {});
  const DEMO = !CFG.API_URL;
  const LIKED_KEY = "momo_liked_v1";
  const DEMO_KEY = "momo_premium_demo_v2";
  const OWNER_NAME = "Momo Premium";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const state = {
    reviews: [],
    stars: "all",
    menu: "all",
    q: "",
    sort: "new",
    hasReply: false,
    liked: new Set(loadJSON(LIKED_KEY, [])),
    openReply: null,
    expanded: new Set(),
  };

  // ---------------------------------------------------------------- utils
  function loadJSON(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
  }
  function saveJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function uid(p) { return p + Math.random().toString(36).slice(2, 10); }
  const rtf = new Intl.RelativeTimeFormat("th", { numeric: "auto" });
  function timeAgo(iso) {
    const d = new Date(iso); const diff = (d - Date.now()) / 1000;
    const abs = Math.abs(diff);
    if (abs < 60) return "เมื่อสักครู่";
    const units = [["minute", 60], ["hour", 3600], ["day", 86400], ["week", 604800], ["month", 2592000], ["year", 31536000]];
    let unit = "minute", val = diff / 60;
    for (const [u, s] of units) { if (abs >= s) { unit = u; val = diff / s; } }
    return rtf.format(Math.round(val), unit);
  }
  function fullDate(iso) {
    return new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
  }
  const AV_COLORS = ["#FFC2DC", "#B9E3FF", "#BDEFD9", "#DCCBFF", "#FFE79A", "#FFD3B8"];
  function avatarColor(name) {
    let h = 0; for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return AV_COLORS[h % AV_COLORS.length];
  }
  const ic = (name, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  function starsHTML(n) {
    let out = "";
    for (let i = 1; i <= 5; i++) out += ic("star", "ic-fill" + (i <= Math.round(n) ? "" : " off"));
    return out;
  }
  let toastTimer;
  function toast(msg, icon = "check") {
    const t = $("#toast"); t.innerHTML = `${ic(icon)} <span>${esc(msg)}</span>`; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function confetti(x, y, count = 10) {
    if (reduceMotion) return;
    const bits = ["heart", "star", "sparkle", "heart"];
    const colors = ["#FF7EB6", "#7AC7FF", "#F5A623", "#B07CFF", "#5CCB9B"];
    for (let i = 0; i < count; i++) {
      const s = document.createElement("span");
      s.className = "confetti"; s.setAttribute("aria-hidden", "true");
      s.innerHTML = ic(bits[i % bits.length], "ic-fill");
      s.style.left = x + "px"; s.style.top = y + "px";
      s.style.color = colors[i % colors.length];
      const a = (Math.PI * 2 * i) / count + Math.random() * .5;
      const dist = 50 + Math.random() * 60;
      s.style.setProperty("--dx", Math.cos(a) * dist + "px");
      s.style.setProperty("--dy", Math.sin(a) * dist - 30 + "px");
      s.style.setProperty("--rot", (Math.random() * 360 - 180) + "deg");
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1200);
    }
  }

  // ---------------------------------------------------------------- API
  // Google Apps Script: ส่ง POST แบบ text/plain เพื่อเลี่ยง CORS preflight
  const api = DEMO ? demoApi() : {
    async list() {
      const r = await fetch(CFG.API_URL + "?action=list&t=" + Date.now());
      const j = await r.json(); if (!j.ok) throw new Error(j.error); return j.reviews;
    },
    async post(body) {
      const r = await fetch(CFG.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
      const j = await r.json(); if (!j.ok) throw new Error(j.error || "เกิดข้อผิดพลาด"); return j;
    },
    addReview(d) { return this.post({ action: "addReview", ...d }).then(j => j.review); },
    addReply(d) { return this.post({ action: "addReply", ...d }).then(j => j.reply); },
    like(reviewId, delta) { return this.post({ action: "like", reviewId, delta }).then(j => j.likes); },
  };

  function demoApi() {
    const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
    const owner = (h, comment) => ({ id: uid("p_"), createdAt: ago(h), name: OWNER_NAME, comment, isOwner: true });
    const seed = [
      { id: "r_demo1", createdAt: ago(2), name: "น้องมิ้นท์", rating: 5, menu: "Netflix Premium", likes: 31,
        comment: "โอนปุ๊บได้รหัสไม่ถึง 3 นาที มีคู่มือการล็อกอินให้ด้วย ดูบนทีวีได้ชัด 4K ไม่มีเด้งเลยค่ะ ต่ออายุรอบที่ 3 แล้ว",
        replies: [owner(1, "ขอบคุณน้องมิ้นท์ที่อยู่กับเรามาตลอดนะคะ ใกล้หมดอายุเดี๋ยวโมโม่ทักไปเตือนให้ค่ะ")] },
      { id: "r_demo2", createdAt: ago(9), name: "พี่บอส", rating: 5, menu: "บริการหลังการขาย", likes: 26,
        comment: "ตีสองจอขึ้นว่าบัญชีถูกใช้งานเต็ม ทักไปคิดว่าไม่มีใครตอบ แต่แอดมินตอบใน 10 นาที เปลี่ยนโปรไฟล์ให้ใหม่ ประทับใจการดูแลหลังการขายมากครับ", replies: [] },
      { id: "r_demo3", createdAt: ago(20), name: "Ploy", rating: 4, menu: "Viu Premium", likes: 14,
        comment: "ซื้อ Viu ไว้ดูซีรีส์เกาหลีตอนออนแอร์ ไม่มีโฆษณาคั่น คุ้มมาก หักนิดนึงตรงที่ตอนแรกส่งรหัสผิดอีเมล แต่แอดมินแก้ให้เร็วค่ะ",
        replies: [owner(18, "ขออภัยเรื่องรหัสด้วยนะคะ ตอนนี้เราเพิ่มขั้นตอนเช็กอีเมลก่อนส่งแล้วค่ะ ขอบคุณที่บอกเรานะคะ")] },
      { id: "r_demo4", createdAt: ago(44), name: "คุณต้น", rating: 5, menu: "HBO Max", likes: 19,
        comment: "สมัครไว้ดูซีรีส์ภาคใหม่ทันวันฉายพอดี ภาพคมมาก ราคาถูกกว่าสมัครเองเยอะ แนะนำเลยครับ", replies: [] },
      { id: "r_demo5", createdAt: ago(70), name: "Aom", rating: 3, menu: "Disney+ Hotstar", likes: 7,
        comment: "ใช้งานได้ปกติค่ะ แต่ช่วงเย็นวันเสาร์ทักไปรอตอบประมาณชั่วโมงนึง อยากให้มีแอดมินช่วงเสาร์อาทิตย์มากกว่านี้",
        replies: [owner(66, "ขอบคุณที่บอกเรานะคะคุณ Aom ตอนนี้เราเพิ่มแอดมินช่วงสุดสัปดาห์อีก 1 คนแล้ว และส่งส่วนลดเดือนถัดไปให้ทาง LINE แล้วค่ะ")] },
      { id: "r_demo6", createdAt: ago(100), name: "เจ", rating: 5, menu: "YouTube Premium", likes: 12,
        comment: "เข้าครอบครัวให้ภายในวันเดียว ฟังเพลงปิดจอได้ ไม่มีโฆษณา ใช้มา 6 เดือนยังไม่มีปัญหาเลยครับ", replies: [] },
      { id: "r_demo7", createdAt: ago(150), name: "แพรวา", rating: 2, menu: "Netflix Premium", likes: 3,
        comment: "บัญชีโดนเปลี่ยนรหัสกลางเดือน ต้องรอเปลี่ยนบัญชีใหม่ครึ่งวัน เสียอารมณ์นิดหน่อยค่ะ",
        replies: [owner(146, "ขอโทษจริง ๆ ค่ะคุณแพรวา เราชดเชยให้เพิ่ม 7 วันในบัญชีใหม่แล้ว ถ้ามีปัญหาอีกทักโมโม่ได้ตลอดนะคะ")] },
      { id: "r_demo8", createdAt: ago(210), name: "มายด์", rating: 5, menu: "Spotify Premium", likes: 9,
        comment: "แอดมินน่ารักมาก อธิบายวิธีเข้าใช้งานละเอียด ถามซ้ำก็ไม่รำคาญ 555 ราคาน่ารักเหมือนชื่อร้านค่ะ", replies: [] },
      { id: "r_demo9", createdAt: ago(300), name: "ปิงปอง", rating: 4, menu: "Prime Video", likes: 5,
        comment: "ราคาดี ส่งไว ภาษาไทยครบ อยากให้มีแพ็กเกจรายปีให้เลือกด้วยครับ", replies: [] },
    ];
    const read = () => loadJSON(DEMO_KEY, null) || (saveJSON(DEMO_KEY, seed), seed);
    const write = v => saveJSON(DEMO_KEY, v);
    const wait = (ms = 250) => new Promise(r => setTimeout(r, ms));
    return {
      async list() { await wait(400); return read(); },
      async addReview(d) {
        await wait(); const all = read();
        const r = { id: uid("r_"), createdAt: new Date().toISOString(), name: d.name, rating: d.rating, menu: d.menu, comment: d.comment, likes: 0, replies: [] };
        all.unshift(r); write(all); return r;
      },
      async addReply(d) {
        await wait(); const all = read(); const r = all.find(x => x.id === d.reviewId);
        if (!r) throw new Error("ไม่พบรีวิวนี้");
        const isOwner = d.ownerPin === "momo1234";
        const p = { id: uid("p_"), createdAt: new Date().toISOString(), name: isOwner ? OWNER_NAME : d.name, comment: d.comment, isOwner };
        r.replies.push(p); write(all); return p;
      },
      async like(id, delta) {
        await wait(120); const all = read(); const r = all.find(x => x.id === id);
        if (!r) throw new Error("ไม่พบรีวิวนี้");
        r.likes = Math.max(0, (r.likes || 0) + delta); write(all); return r.likes;
      },
    };
  }

  // ---------------------------------------------------------------- render
  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = state.reviews.filter(r =>
      (state.stars === "all" || r.rating === Number(state.stars)) &&
      (state.menu === "all" || r.menu === state.menu) &&
      (!state.hasReply || r.replies.some(p => p.isOwner)) &&
      (!q || (r.name + " " + r.comment + " " + r.menu + " " + r.replies.map(p => p.comment).join(" ")).toLowerCase().includes(q))
    );
    const by = {
      new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      likes: (a, b) => b.likes - a.likes || new Date(b.createdAt) - new Date(a.createdAt),
      high: (a, b) => b.rating - a.rating || new Date(b.createdAt) - new Date(a.createdAt),
      low: (a, b) => a.rating - b.rating || new Date(b.createdAt) - new Date(a.createdAt),
    }[state.sort];
    return list.sort(by);
  }

  const EMPTY_MASCOT = `<svg viewBox="0 0 120 110" aria-hidden="true"><ellipse cx="42" cy="28" rx="10" ry="22" fill="#fff" stroke="#4A2340" stroke-width="3.5"/><ellipse cx="78" cy="28" rx="10" ry="22" fill="#fff" stroke="#4A2340" stroke-width="3.5"/><path d="M12 78 C12 50 32 42 60 42 C88 42 108 50 108 78 C108 98 88 104 60 104 C32 104 12 98 12 78Z" fill="#fff" stroke="#4A2340" stroke-width="3.5"/><path d="M38 72 q6 -6 12 0 M70 72 q6 -6 12 0" fill="none" stroke="#4A2340" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="32" cy="84" rx="7" ry="4" fill="#FFB3D1"/><ellipse cx="88" cy="84" rx="7" ry="4" fill="#FFB3D1"/><circle cx="60" cy="86" r="3.5" fill="#4A2340"/></svg>`;

  function reviewHTML(r) {
    const liked = state.liked.has(r.id);
    const bare = String(r.name).replace(/^\s*[\[(][^\])]*[\])]\s*/, "").trim();
    const initial = esc((bare.replace(/^[\u0E40-\u0E44]+/, "").match(/[\p{L}\p{N}]/u) || ["?"])[0]);
    const replies = r.replies.map(p => `
      <li class="reply ${p.isOwner ? "owner" : ""}">
        <div class="reply-head">
          <strong>${esc(p.name)}</strong>
          ${p.isOwner ? `<span class="owner-badge">${ic("heart", "ic-fill")} ร้านตอบ</span>` : ""}
          <time datetime="${esc(p.createdAt)}" title="${esc(fullDate(p.createdAt))}">${esc(timeAgo(p.createdAt))}</time>
        </div>
        <p>${esc(p.comment)}</p>
      </li>`).join("");
    const formOpen = state.openReply === r.id;
    const long = r.comment.length > 90 || r.replies.some(p => p.comment.length > 50) || r.replies.length > 1;
    const open = state.expanded.has(r.id);
    return `
    <article class="card review ${open ? "expanded" : ""}" data-id="${esc(r.id)}" aria-label="รีวิวจาก ${esc(r.name)} ${r.rating} ดาว">
      <header class="review-head">
        <span class="avatar" style="background:${avatarColor(r.name)}" aria-hidden="true">${initial}</span>
        <div class="review-meta">
          <p class="review-name">${esc(r.name)}</p>
          <div class="review-sub">
            <span class="stars" role="img" aria-label="${r.rating} จาก 5 ดาว">${starsHTML(r.rating)}</span>
            <time datetime="${esc(r.createdAt)}" title="${esc(fullDate(r.createdAt))}">${esc(timeAgo(r.createdAt))}</time>
          </div>
        </div>
      </header>
      ${r.menu ? `<div><span class="menu-tag">${esc(r.menu)}</span></div>` : ""}
      <p class="review-text">${esc(r.comment)}</p>
      ${long ? `<button type="button" class="read-more" data-act="more" aria-expanded="${open}">${open ? "ย่อลง" : "อ่านต่อ"} ${ic("chevron")}</button>` : ""}
      <div class="review-actions">
        <button type="button" class="act act-like ${liked ? "liked" : ""}" data-act="like" aria-pressed="${liked}" aria-label="ถูกใจรีวิวนี้ (${r.likes} คน)">
          <span class="heart" aria-hidden="true">${ic("heart", liked ? "ic-fill" : "")}</span> <span class="like-count">${r.likes}</span>
        </button>
        <button type="button" class="act act-reply" data-act="reply" aria-expanded="${formOpen}">
          ${ic("message")} <span>ตอบกลับ${r.replies.length ? ` (${r.replies.length})` : ""}</span>
        </button>
      </div>
      ${r.replies.length ? `<ul class="replies" aria-label="การตอบกลับ">${replies}</ul>` : ""}
      ${formOpen ? replyFormHTML(r.id) : ""}
    </article>`;
  }

  function replyFormHTML(id) {
    return `
      <form class="reply-form" data-reply-for="${esc(id)}" novalidate>
        <label class="field"><span class="sr-only">ชื่อของคุณ</span>
          <input type="text" name="name" maxlength="40" placeholder="ชื่อเล่นของคุณ" required autocomplete="nickname" /></label>
        <label class="field"><span class="sr-only">ข้อความตอบกลับ</span>
          <textarea name="comment" maxlength="400" placeholder="เขียนตอบกลับอย่างใจดีนะคะ" required></textarea></label>
        <details><summary>เจ้าของร้าน? ใส่รหัสเพื่อตอบในนามร้าน</summary>
          <label class="field"><span class="sr-only">รหัสเจ้าของร้าน</span>
            <input type="text" name="ownerPin" maxlength="40" placeholder="รหัสเจ้าของร้าน" autocomplete="off" /></label>
        </details>
        <p class="form-error" role="alert"></p>
        <div class="btns">
          <button type="button" class="btn btn-ghost btn-sm" data-act="cancel-reply">ยกเลิก</button>
          <button type="submit" class="btn btn-sky btn-sm">${ic("send")} ส่งคำตอบ</button>
        </div>
      </form>`;
  }

  function renderList(resetScroll = false) {
    const list = filtered();
    const box = track;
    const keep = resetScroll ? 0 : box.scrollLeft;
    if (!list.length) {
      box.innerHTML = `<div class="card empty">${EMPTY_MASCOT}
        <h3>${state.reviews.length ? "ไม่มีรีวิวที่ตรงกับตัวกรองนี้" : "ยังไม่มีรีวิวเลย"}</h3>
        <a class="btn btn-pink btn-sm" href="#write">${ic("pencil")} เขียนรีวิว</a></div>`;
    } else {
      box.innerHTML = list.map(reviewHTML).join("");
    }
    setupLoop();
    box.scrollLeft = keep;
    carousel.pos = box.scrollLeft;
    updateCarousel();
    setResult(list);
  }

  function setResult(list) {
    const filtersOn = state.stars !== "all" || state.menu !== "all" || state.q || state.hasReply;
    $("#result-line").textContent = filtersOn
      ? `พบ ${list.length} จาก ${state.reviews.length} รีวิว`
      : `ทั้งหมด ${state.reviews.length} รีวิว`;
  }

  // ---------------------------------------------------------------- carousel (วนไม่สิ้นสุด + เลื่อนอัตโนมัติ)
  const track = $("#review-list");
  const carousel = {
    pos: 0, loopW: 0, last: 0,
    playing: !reduceMotion,      // ไม่เลื่อนเองถ้าผู้ใช้ตั้งค่าลดการเคลื่อนไหว
    hover: false, focus: false, visible: true,
    holdUntil: 0,                // หยุดชั่วคราวหลังผู้ใช้แตะ/ปัด/กดปุ่ม
    speed: 32,                   // px ต่อวินาที
  };

  // ทำสำเนาการ์ดต่อท้าย 1 ชุด เพื่อให้เลื่อนวนต่อเนื่องได้
  function setupLoop() {
    const cards = $$(".review", track);
    carousel.loopW = 0;
    if (cards.length < 2) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const setW = cards[cards.length - 1].offsetLeft + cards[cards.length - 1].offsetWidth - cards[0].offsetLeft + gap;
    if (setW - gap <= track.clientWidth) return;           // การ์ดน้อย ไม่ต้องวน
    cards.forEach(c => {
      const k = c.cloneNode(true);
      k.classList.add("clone"); k.setAttribute("aria-hidden", "true");
      k.querySelectorAll("button, a, input, textarea, select, summary").forEach(el => el.setAttribute("tabindex", "-1"));
      track.appendChild(k);
    });
    carousel.loopW = track.querySelector(".clone").offsetLeft - cards[0].offsetLeft;
  }
  const isActive = () =>
    carousel.playing && carousel.loopW && !carousel.hover && !carousel.focus && carousel.visible &&
    !document.hidden && !state.openReply && performance.now() > carousel.holdUntil;

  function wrap() {
    const L = carousel.loopW; if (!L) return;
    if (track.scrollLeft >= L) track.scrollLeft -= L;
    carousel.pos = track.scrollLeft;
  }
  function tick(ts) {
    const dt = carousel.last ? Math.min(64, ts - carousel.last) / 1000 : 0;
    carousel.last = ts;
    const on = isActive();
    track.classList.toggle("is-auto", on);
    if (on) {
      carousel.pos += carousel.speed * dt;
      if (carousel.pos >= carousel.loopW) carousel.pos -= carousel.loopW;
      track.scrollLeft = carousel.pos;
    } else {
      carousel.pos = track.scrollLeft;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function hold(ms = 3500) { carousel.holdUntil = performance.now() + ms; }

  function cardStep() {
    const c = track.querySelector(".review");
    return c ? c.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0) : track.clientWidth * .8;
  }
  function updateCarousel() {
    const L = carousel.loopW;
    const max = track.scrollWidth - track.clientWidth;
    $("#prev").disabled = !L && track.scrollLeft <= 4;
    $("#next").disabled = !L && track.scrollLeft >= max - 4;
    const total = L || track.scrollWidth;
    const ratio = total ? Math.min(1, track.clientWidth / total) : 1;
    const w = Math.max(12, ratio * 100);
    const prog = L ? (track.scrollLeft % L) / L : (max > 0 ? track.scrollLeft / max : 0);
    const bar = $("#progress-bar");
    bar.style.width = w + "%";
    bar.style.marginLeft = prog * (100 - w) + "%";
    $(".carousel-foot").hidden = !L && max <= 4;
  }
  let rafId, idleTimer;
  track.addEventListener("scroll", () => {
    cancelAnimationFrame(rafId); rafId = requestAnimationFrame(updateCarousel);
    if (!track.classList.contains("is-auto")) { clearTimeout(idleTimer); idleTimer = setTimeout(wrap, 160); }
  }, { passive: true });
  let lastW = innerWidth, rzTimer;
  addEventListener("resize", () => {
    if (innerWidth === lastW) return;              // มือถือ: แถบ URL ยืด/หด ไม่ต้องวาดใหม่
    lastW = innerWidth; clearTimeout(rzTimer); rzTimer = setTimeout(() => renderList(), 200);
  });
  const smooth = () => (reduceMotion ? "auto" : "smooth");
  $("#prev").addEventListener("click", () => {
    hold(5000);
    const step = cardStep();
    if (carousel.loopW && track.scrollLeft < step) track.scrollLeft += carousel.loopW;
    track.scrollBy({ left: -step, behavior: smooth() });
  });
  $("#next").addEventListener("click", () => { hold(5000); track.scrollBy({ left: cardStep(), behavior: smooth() }); });

  // หยุดเมื่อผู้ใช้ชี้ / แตะ / โฟกัส / ไม่อยู่บนจอ
  track.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") carousel.hover = true; });
  track.addEventListener("pointerleave", () => { carousel.hover = false; });
  track.addEventListener("pointerdown", () => hold(4000));
  track.addEventListener("touchstart", () => hold(4000), { passive: true });
  track.addEventListener("touchmove", () => hold(4000), { passive: true });
  track.addEventListener("wheel", () => hold(3000), { passive: true });
  track.addEventListener("focusin", () => { carousel.focus = true; });
  track.addEventListener("focusout", e => { if (!track.contains(e.relatedTarget)) carousel.focus = false; });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([en]) => { carousel.visible = en.isIntersecting; }).observe(track);
  }

  function renderSummary() {
    const rs = state.reviews; const n = rs.length;
    const avg = n ? rs.reduce((s, r) => s + r.rating, 0) / n : 0;
    $("#sum-avg").textContent = n ? avg.toFixed(1) : "–";
    $("#sum-stars").innerHTML = starsHTML(avg);
    $("#sum-count").textContent = n ? `จาก ${n} รีวิวของลูกค้าจริง` : "ยังไม่มีรีวิว";
    $("#hero-avg").innerHTML = n ? `${avg.toFixed(1)} ${ic("star", "ic-fill star-ic")}` : "ใหม่!";
    $("#hero-count").textContent = n;

    const counts = [5, 4, 3, 2, 1].map(s => [s, rs.filter(r => r.rating === s).length]);
    $("#sum-bars").innerHTML = counts.map(([s, c]) => `
      <li><button type="button" class="bar-btn ${state.stars === String(s) ? "is-active" : ""}" data-stars="${s}" aria-label="กรองรีวิว ${s} ดาว (${c} รีวิว)">
        <span class="bar-label">${s} ${ic("star", "ic-fill star-ic")}</span>
        <span class="bar-track"><span class="bar-fill" data-w="${n ? (c / n) * 100 : 0}"></span></span>
        <span class="bar-num">${c}</span>
      </button></li>`).join("");
    requestAnimationFrame(() => $$(".bar-fill").forEach(el => el.style.width = el.dataset.w + "%"));

    const menuCount = {};
    rs.forEach(r => { if (r.menu) menuCount[r.menu] = (menuCount[r.menu] || 0) + 1; });
    const top = Object.entries(menuCount).sort((a, b) => b[1] - a[1]).slice(0, 6);
    $("#sum-menus").innerHTML = top.length
      ? top.map(([m, c]) => `<li>${esc(m)} · ${c}</li>`).join("")
      : `<li>รอรีวิวแรกอยู่นะ</li>`;
  }

  function renderMenus() {
    const fromData = state.reviews.map(r => r.menu).filter(Boolean);
    const all = [...new Set([...CFG.MENUS, ...fromData])];
    const sel = $("#menu-filter"); const cur = sel.value;
    sel.innerHTML = `<option value="all">ทุกบริการ</option>` + all.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("");
    sel.value = all.includes(cur) ? cur : "all";
    $("#menu-input").innerHTML = `<option value="">— เลือกบริการ (ไม่บังคับ) —</option>` + CFG.MENUS.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("");
  }

  function renderAll() { renderSummary(); renderList(); }

  function setStars(v) {
    state.stars = String(v);
    $$("#star-filter .chip").forEach(b => {
      const on = b.dataset.stars === state.stars;
      b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", on);
    });
    renderSummary(); renderList(true);
  }

  // ---------------------------------------------------------------- events
  $("#star-filter").addEventListener("click", e => {
    const b = e.target.closest("[data-stars]"); if (b) setStars(b.dataset.stars);
  });
  $("#sum-bars").addEventListener("click", e => {
    const b = e.target.closest("[data-stars]"); if (!b) return;
    setStars(state.stars === b.dataset.stars ? "all" : b.dataset.stars);
    $("#reviews").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  });
  let qTimer;
  $("#search").addEventListener("input", e => {
    clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value; renderList(true); }, 180);
  });
  $("#menu-filter").addEventListener("change", e => { state.menu = e.target.value; renderList(true); });
  $("#sort").addEventListener("change", e => { state.sort = e.target.value; renderList(true); });
  $("#has-reply").addEventListener("change", e => { state.hasReply = e.target.checked; renderList(true); });

  // like / reply (event delegation)
  $("#review-list").addEventListener("click", async e => {
    const btn = e.target.closest("[data-act]"); if (!btn) return;
    const card = btn.closest(".review"); const id = card?.dataset.id;
    const inClone = card?.classList.contains("clone");
    const sel = `.review${inClone ? ".clone" : ":not(.clone)"}[data-id="${CSS.escape(id || "")}"]`;
    const r = state.reviews.find(x => x.id === id);
    const act = btn.dataset.act;

    if (act === "like" && r) {
      const wasLiked = state.liked.has(id); const delta = wasLiked ? -1 : 1;
      // optimistic update
      r.likes = Math.max(0, r.likes + delta);
      wasLiked ? state.liked.delete(id) : state.liked.add(id);
      saveJSON(LIKED_KEY, [...state.liked]);
      likeBtns(id).forEach(b => updateLikeBtn(b, r, !wasLiked));
      if (!wasLiked) { const b = btn.getBoundingClientRect(); confetti(b.left + 20, b.top + 10, 7); }
      try {
        r.likes = await api.like(id, delta);
        likeBtns(id).forEach(b => updateLikeBtn(b, r, !wasLiked));
      } catch (err) {
        r.likes = Math.max(0, r.likes - delta);
        wasLiked ? state.liked.add(id) : state.liked.delete(id);
        saveJSON(LIKED_KEY, [...state.liked]);
        likeBtns(id).forEach(b => updateLikeBtn(b, r, wasLiked));
        toast("กดถูกใจไม่สำเร็จ ลองใหม่อีกครั้งนะคะ", "alert");
      }
    }

    if (act === "more") {
      state.expanded.has(id) ? state.expanded.delete(id) : state.expanded.add(id);
      const open = state.expanded.has(id);
      $$(`.review[data-id="${CSS.escape(id)}"]`).forEach(c => {
        c.classList.toggle("expanded", open);
        const m = $(".read-more", c); m.setAttribute("aria-expanded", open); m.innerHTML = `${open ? "ย่อลง" : "อ่านต่อ"} ${ic("chevron")}`;
      });
      hold(6000);
    }
    if (act === "reply") {
      state.openReply = state.openReply === id ? null : id;
      renderList();
      if (state.openReply) $(`${sel} .reply-form input`)?.focus({ preventScroll: true });
    }
    if (act === "cancel-reply") { state.openReply = null; renderList(); $(`${sel} [data-act="reply"]`)?.focus({ preventScroll: true }); hold(3000); }
  });

  const likeBtns = id => $$(`.review[data-id="${CSS.escape(id)}"] [data-act="like"]`);
  function updateLikeBtn(btn, r, liked) {
    btn.classList.toggle("liked", liked);
    btn.setAttribute("aria-pressed", liked);
    btn.setAttribute("aria-label", `ถูกใจรีวิวนี้ (${r.likes} คน)`);
    $(".heart", btn).innerHTML = ic("heart", liked ? "ic-fill" : "");
    $(".like-count", btn).textContent = r.likes;
  }

  $("#review-list").addEventListener("submit", async e => {
    const form = e.target.closest(".reply-form"); if (!form) return;
    e.preventDefault();
    const id = form.dataset.replyFor;
    const name = form.name.value.trim(); const comment = form.comment.value.trim(); const ownerPin = form.ownerPin.value.trim();
    const errEl = $(".form-error", form);
    if (!ownerPin && !name) { errEl.textContent = "ใส่ชื่อเล่นก่อนนะคะ"; form.name.focus(); return; }
    if (comment.length < 2) { errEl.textContent = "พิมพ์ข้อความตอบกลับก่อนนะคะ"; form.comment.focus(); return; }
    const btn = $('button[type="submit"]', form); btn.disabled = true; btn.textContent = "กำลังส่ง…";
    try {
      const reply = await api.addReply({ reviewId: id, name: name || "เจ้าของร้าน", comment, ownerPin });
      const r = state.reviews.find(x => x.id === id); r.replies.push(reply);
      state.openReply = null; renderList();
      toast(reply.isOwner ? "ตอบกลับในนามร้านเรียบร้อย" : "ส่งคำตอบแล้ว ขอบคุณนะคะ");
    } catch (err) {
      errEl.textContent = err.message || "ส่งไม่สำเร็จ ลองใหม่อีกครั้งนะคะ";
      btn.disabled = false; btn.innerHTML = `${ic("send")} ส่งคำตอบ`;
    }
  });

  // write review form
  const form = $("#review-form");
  const hints = { 1: "ยังไม่ประทับใจ — บอกเราหน่อยนะ", 2: "พอใช้ — เราจะปรับปรุงค่ะ", 3: "โอเคเลย", 4: "ดีมาก!", 5: "ประทับใจที่สุด!" };
  form.addEventListener("change", e => {
    if (e.target.name === "rating") $("#star-hint").textContent = hints[e.target.value];
  });
  form.comment.addEventListener("input", () => { $("#counter").textContent = `${form.comment.value.length} / 600`; });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("#form-error"); err.textContent = "";
    if (form.website.value) return; // bot
    const rating = Number(form.rating.value);
    const name = form.name.value.trim(); const comment = form.comment.value.trim(); const menu = form.menu.value;
    if (!rating) { err.textContent = "อย่าลืมแตะดาวให้คะแนนนะคะ"; $("#s5").focus(); return; }
    if (!name) { err.textContent = "ใส่ชื่อเล่นของคุณก่อนนะคะ"; form.name.focus(); return; }
    if (comment.length < 5) { err.textContent = "เล่าให้ฟังอีกนิดนะคะ (อย่างน้อย 5 ตัวอักษร)"; form.comment.focus(); return; }
    const btn = $("#submit-btn"); btn.disabled = true; btn.textContent = "กำลังส่ง…";
    try {
      const review = await api.addReview({ name, rating, menu, comment });
      review.replies = review.replies || [];
      state.reviews.unshift(review);
      form.reset(); $("#counter").textContent = "0 / 600"; $("#star-hint").textContent = "แตะดาวเพื่อให้คะแนน";
      state.stars = "all"; state.menu = "all"; state.q = ""; state.sort = "new"; state.hasReply = false;
      $("#search").value = ""; $("#sort").value = "new"; $("#has-reply").checked = false;
      renderMenus(); setStars("all");
      const b = btn.getBoundingClientRect(); confetti(b.left + b.width / 2, b.top, 16);
      toast("ขอบคุณสำหรับรีวิวนะคะ โมโม่ดีใจมาก!", "heart");
      setTimeout(() => { $("#reviews").scrollIntoView({ behavior: smooth() }); track.scrollTo({ left: 0 }); hold(6000); }, 600);
    } catch (e2) {
      err.textContent = e2.message || "ส่งไม่สำเร็จ ลองใหม่อีกครั้งนะคะ";
    } finally {
      btn.disabled = false; btn.innerHTML = `${ic("send")} ส่งรีวิว`;
    }
  });

  // ---------------------------------------------------------------- init
  async function init() {
    if (DEMO) $("#mode-badge").textContent = "โหมดสาธิต";
    renderMenus();
    $("#review-list").innerHTML = Array.from({ length: 3 }, () => `<div class="card skeleton" aria-hidden="true"></div>`).join("");
    try {
      const list = await api.list();
      state.reviews = list.map(r => ({ ...r, rating: Number(r.rating), likes: Number(r.likes) || 0, replies: r.replies || [] }));
    } catch (err) {
      console.error(err);
      toast("โหลดรีวิวไม่สำเร็จ ลองรีเฟรชอีกครั้งนะคะ", "alert");
    }
    renderMenus();
    renderAll();
  }
  init();
})();
