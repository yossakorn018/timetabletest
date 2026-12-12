  // ================= ux.js — ลูกเล่นเพื่อผู้ใช้ =================
  // 1) คลิกช่องวิชา: รายละเอียด + AI อธิบายว่าทำไมอยู่ช่องนี้ + ช่องอื่นที่ย้ายไปได้
  // 2) ชี้ช่องวิชา: ไฮไลต์วิชาเดียวกันทั้งตาราง
  // 3) แถบ "ตอนนี้ / คาบถัดไป" ของตารางที่เปิดอยู่
  // 4) แผนที่ความร้อนการใช้ห้อง (หน้ารายงาน)
  // 5) พลุฉลองเมื่อผ่านทุกเงื่อนไข
  // 6) ทัวร์แนะนำการใช้งานครั้งแรก + คีย์ลัด
  const pad2 = (n) => String(n).padStart(2, "0");
  const slotName = (s) => { const P = S.cfg.periods; const p = s % P + 1; return `${S.cfg.days[Math.floor(s / P)]} คาบ ${p} (${pad2(S.cfg.startHour + p - 1)}:00)`; };
  const roomLabel = (r) => (S.cfg.roomName && S.cfg.roomName[r]) || r;

  // ---------- 1) การ์ดรายละเอียดช่องวิชา ----------
  const pop = document.createElement("div");
  pop.id = "cellPop"; pop.hidden = true;
  document.body.appendChild(pop);
  const closePop = () => { pop.hidden = true; document.querySelectorAll("#gridBox td.picked").forEach(t => t.classList.remove("picked")); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePop(); });
  document.addEventListener("click", (e) => { if (!pop.hidden && !pop.contains(e.target) && !e.target.closest("#gridBox td.cell")) closePop(); });

  function explain(td) {
    const d = { key: td.dataset.key, start: +td.dataset.slot, len: +td.dataset.len || 1 };
    const rows = S.current.rows.filter(r => (r.set || r.section) === d.key && r.slot >= d.start && r.slot < d.start + d.len);
    if (!rows.length) return;
    const r0 = rows[0], P = S.cfg.periods;
    const subjects = [...new Set(rows.map(r => r.subject + " " + r.name))];
    const teachers = [...new Set(rows.flatMap(r => r.teachers))].map(tName);
    const groups = [...new Set(rows.flatMap(r => r.groups))];
    const rooms = [...new Set(rows.flatMap(r => r.rooms))].map(roomLabel);
    const end = d.start + d.len - 1;
    // ไล่ทุกช่องที่วางบล็อกนี้ได้ แล้วนับว่าช่องอื่นติดเหตุผลอะไร
    const tally = {}, alts = [];
    for (let s = 0; s < S.cfg.days.length * P; s++) {
      if (s === d.start) continue;
      const res = S.checkMove(d, s);
      if (res.ok) alts.push(s);
      else res.reasons.forEach(x => { const k = x.replace(/ (เรียน|สอน|มี) .*$/, " $1 วิชาอื่นอยู่"); tally[k] = (tally[k] || 0) + 1; });
    }
    const total = S.cfg.days.length * P - 1;
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const dayLoad = S.current.rows.filter(r => groups.some(g => r.groups.includes(g)) && Math.floor(r.slot / P) === Math.floor(d.start / P)).length;
    const admin = S.isAdmin && S.isAdmin();
    pop.innerHTML = `
      <button class="x" aria-label="ปิด">✕</button>
      <div class="pk k-${esc(r0.kind)}"></div>
      <h4>${subjects.map(esc).join("<br>")}</h4>
      <p class="when">🕘 ${esc(slotName(d.start))}${d.len > 1 ? " – คาบ " + (end % P + 1) : ""} · ${d.len} คาบ</p>
      <dl><dt>ผู้สอน</dt><dd>${esc(teachers.join(", "))}</dd><dt>กลุ่ม</dt><dd>${esc(groups.join(", "))}</dd><dt>ห้อง/สนาม</dt><dd>${esc(rooms.join(" + ") || "-")}</dd></dl>
      <h5>🤖 ทำไมอยู่ช่องนี้</h5>
      <ul class="why">
        <li>✓ ผู้สอน${teachers.length > 1 ? "ทั้ง " + teachers.length + " คน" : ""}ว่างตรงกัน และไม่ติดเวลาประชุม</li>
        <li>✓ ห้อง${rooms.length > 1 ? "และสนาม" : ""}ว่างพร้อมกัน${d.len > 1 ? " ติดกันครบ " + d.len + " คาบ" : ""}</li>
        <li>✓ ไม่ทับคาบพัก/กิจกรรม และกลุ่มเรียนไม่มีวิชาอื่นซ้อน</li>
        <li>✓ วันนี้กลุ่มนี้เรียนรวม ${dayLoad} คาบ (เพดาน ${S.cfg.maxGroupPerDay || "-"})</li>
      </ul>
      <p class="muted small">จาก ${total} ช่องอื่น มีช่องที่ย้ายไปได้ <b>${alts.length}</b> ช่อง${top.length ? " · ช่องที่เหลือติดเพราะ:" : ""}</p>
      ${top.length ? `<div class="bars">${top.map(([k, n]) => `<div><span>${esc(k)}</span><i style="width:${Math.round(n / total * 100)}%"></i><b>${n}</b></div>`).join("")}</div>` : ""}
      ${alts.length ? `<h5>${admin ? "ย้ายไปช่องอื่นได้ (กดเพื่อย้าย)" : "ช่องอื่นที่ว่างพร้อมกัน"}</h5>
        <div class="chips">${alts.slice(0, 8).map(s => `<button type="button" class="chip" data-to="${s}" ${admin ? "" : "disabled"}>${esc(slotName(s))}</button>`).join("")}${alts.length > 8 ? `<span class="muted small">และอีก ${alts.length - 8} ช่อง</span>` : ""}</div>` : ""}`;
    pop.querySelector(".x").onclick = closePop;
    pop.querySelectorAll(".chip[data-to]").forEach(b => b.onclick = () => {
      if (S.applyMove(d, +b.dataset.to)) { closePop(); renderView(); toast("ย้ายแล้ว ตรวจเงื่อนไขใหม่ผ่าน · กด ↶ ย้อนกลับได้", "ok"); }
    });
    pop.hidden = false;
    const r = td.getBoundingClientRect(), w = Math.min(380, window.innerWidth - 24);
    pop.style.width = w + "px";
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
    pop.style.left = left + "px";
    const below = r.bottom + 10, h = pop.offsetHeight;
    pop.style.top = (below + h < window.innerHeight ? below : Math.max(12, r.top - h - 10)) + "px";
  }

  // ---------- 2) ไฮไลต์ + ผูกเหตุการณ์ทุกครั้งที่วาดตาราง ----------
  S.afterView = function () {
    const box = $("#gridBox");
    box.querySelectorAll("td.cell").forEach(td => {
      td.tabIndex = 0;
      td.title = "คลิกเพื่อดูรายละเอียดและเหตุผล";
      td.addEventListener("click", () => { closePop(); td.classList.add("picked"); explain(td); });
      td.addEventListener("keydown", (e) => { if (e.key === "Enter") { td.classList.add("picked"); explain(td); } });
      td.addEventListener("mouseenter", () => {
        const k = td.dataset.key;
        box.querySelectorAll("td.cell").forEach(o => o.classList.toggle("dim", o.dataset.key !== k));
      });
      td.addEventListener("mouseleave", () => box.querySelectorAll("td.dim").forEach(o => o.classList.remove("dim")));
    });
    renderNowNext();
    if (S.renderHome) S.renderHome();
  };

  // ---------- 3) ตอนนี้ / คาบถัดไป ----------
  function renderNowNext() {
    let el = $("#nowNext");
    if (!el) { el = document.createElement("div"); el.id = "nowNext"; el.className = "noprint"; $("#gridTitle").after(el); }
    const type = $("#vType").value, id = $("#vEntity").value;
    if (!S.current || !id) { el.hidden = true; return; }
    const P = S.cfg.periods, now = new Date();
    const jsDay = now.getDay(); // 0 = อาทิตย์
    const thaiDays = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
    const di = S.cfg.days.indexOf(thaiDays[jsDay]);
    const minutes = now.getHours() * 60 + now.getMinutes();
    const curP = Math.floor((minutes - S.cfg.startHour * 60) / 60) + 1;  // คาบปัจจุบัน (คาบละ 60 นาที)
    const mine = S.current.rows.filter(r => type === "group" ? r.groups.includes(id) : type === "teacher" ? r.teachers.includes(id) : r.rooms.includes(id));
    const label = (r) => `${r.subject} ${r.name}${type !== "room" && r.rooms.length ? " · " + r.rooms.map(roomLabel).join("+") : ""}`;
    let html = "";
    const cur = di >= 0 && mine.find(r => r.slot === di * P + curP - 1);
    if (cur) html += `<span class="live">● กำลังเรียน</span> ${esc(label(cur))}`;
    // หาคาบถัดไป เริ่มจากตอนนี้ ไล่ไปทั้งสัปดาห์
    const nowSlot = di >= 0 ? di * P + Math.max(0, curP) : (jsDay === 6 || jsDay === 0 ? -1 : -1);
    const after = mine.filter(r => r.slot > (cur ? cur.slot : nowSlot - 1) && !(cur && (r.set || r.section) === (cur.set || cur.section) && r.slot === cur.slot + 1)).sort((a, b) => a.slot - b.slot);
    const nx = after.find(r => !mine.some(o => o.slot === r.slot - 1 && (o.set || o.section) === (r.set || r.section)));
    if (nx) {
      const sameDay = di >= 0 && Math.floor(nx.slot / P) === di;
      let wait = "";
      if (sameDay) { const m = (S.cfg.startHour * 60 + (nx.slot % P) * 60) - minutes; wait = m > 0 ? ` · อีก ${m >= 60 ? Math.floor(m / 60) + " ชม. " : ""}${m % 60} นาที` : ""; }
      html += `${html ? "<span class='sep'></span>" : ""}<span class="nx">ถัดไป</span> ${esc(slotName(nx.slot))} — ${esc(label(nx))}${wait}`;
    } else if (!cur) html = `<span class="nx">สัปดาห์นี้</span> ไม่มีคาบที่เหลือแล้ว พักผ่อนได้ 🎉`;
    el.innerHTML = html; el.hidden = !html;
  }
  setInterval(() => { if (!$("#view").hidden) renderNowNext(); }, 60000);

  // ---------- 4) แผนที่ความร้อนการใช้ห้อง ----------
  S.afterReport = function () {
    const box = $("#reportBox"), tm = TT.timeModel(S.data, S.cfg), P = tm.P, D = S.cfg.days.length;
    const use = {};
    S.current.rows.forEach(r => r.rooms.forEach(x => { (use[x] = use[x] || new Set()).add(r.slot); }));
    const rooms = Object.keys(use).sort((a, b) => use[b].size - use[a].size);
    if (!rooms.length) return;
    let h = `<h3>🔥 แผนที่การใช้ห้อง/สนาม รายคาบ (สีเข้ม = มีคนใช้ · ลายเทา = คาบล็อก)</h3><div class="heat scroll"><table><tr><th></th>`;
    S.cfg.days.forEach(d => h += `<th colspan="${P}">${esc(d)}</th>`);
    h += "</tr>";
    rooms.forEach(x => {
      h += `<tr><th title="${esc(roomLabel(x))}">${esc(roomLabel(x))}</th>`;
      for (let s = 0; s < D * P; s++) h += `<td class="${tm.locked[s] !== undefined ? "lk" : use[x].has(s) ? "on" : ""}${s % P === 0 ? " d0" : ""}" title="${esc(roomLabel(x) + " · " + slotName(s))}"></td>`;
      h += `<td class="n">${Math.round(use[x].size / tm.free * 100)}%</td></tr>`;
    });
    box.insertAdjacentHTML("beforeend", h + "</table></div>");
  };

  // ---------- 5) พลุฉลอง ----------
  S.celebrate = function () {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = document.createElement("canvas"); c.id = "confetti"; document.body.appendChild(c);
    const W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext("2d");
    const cols = ["#2563eb", "#7c3aed", "#16a34a", "#f59e0b", "#ec4899", "#0d9488"];
    const ps = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - .5) * 200, y: H * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4,
      s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[(Math.random() * cols.length) | 0] }));
    let t = 0;
    (function frame() {
      g.clearRect(0, 0, W, H);
      ps.forEach(p => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); });
      if (++t < 150) requestAnimationFrame(frame); else c.remove();
    })();
  };

  // ---------- 6) ทัวร์แนะนำ + คีย์ลัด ----------
  const TOUR = [
    ["nav button[data-tab=import]", "1. นำเข้าข้อมูล", "ลากไฟล์ Excel หรือ CSV หลายไฟล์มาวาง ระบบเดาเองว่าไฟล์ไหนคืออะไร หรือลองชุดข้อมูลตัวอย่างก่อนก็ได้"],
    ["nav button[data-tab=solve]", "2. จัดตาราง", "ตั้ง seed แล้วกดเริ่ม AI จะจัดวิชาที่ยากก่อนและซ่อมตัวเองจนไม่ชน"],
    ["nav button[data-tab=check]", "3. ตรวจผล", "ดูเช็กลิสต์ทุกเงื่อนไข ผ่าน/ไม่ผ่าน พร้อมเหตุผล"],
    ["nav button[data-tab=view]", "4. ดูตาราง", "คลิกช่องวิชาเพื่อดูว่าทำไมอยู่ตรงนั้น ลากเพื่อย้าย แล้วส่งออก Excel / PDF / QR ได้"]
  ];
  S.startTour = function () {
    let i = 0;
    const tip = document.createElement("div"); tip.id = "tourTip";
    document.body.appendChild(tip);
    const done = () => { tip.remove(); document.querySelectorAll(".tourOn").forEach(e => e.classList.remove("tourOn")); try { localStorage.setItem("ux_tour_done", "1"); } catch (e) { /* ignore */ } };
    const show = () => {
      document.querySelectorAll(".tourOn").forEach(e => e.classList.remove("tourOn"));
      const [sel, title, text] = TOUR[i], el = document.querySelector(sel);
      if (!el || el.offsetParent === null) { if (++i < TOUR.length) return show(); return done(); }
      el.classList.add("tourOn");
      tip.innerHTML = `<b>${title}</b><p>${text}</p><div><button type="button" class="ghost small" data-a="skip">ข้าม</button>
        <span class="muted small">${i + 1}/${TOUR.length}</span><button type="button" class="primary small" data-a="next">${i < TOUR.length - 1 ? "ถัดไป →" : "เริ่มใช้งาน"}</button></div>`;
      const r = el.getBoundingClientRect(), w = Math.min(300, innerWidth - 24);
      tip.style.width = w + "px";
      tip.style.left = Math.min(Math.max(12, r.left), innerWidth - w - 12) + "px";
      tip.style.top = (r.bottom + 12) + "px";
      tip.querySelector("[data-a=skip]").onclick = done;
      tip.querySelector("[data-a=next]").onclick = () => { if (++i < TOUR.length) show(); else done(); };
    };
    show();
  };
  S.maybeTour = function () {
    let seen = null;
    try { seen = localStorage.getItem("ux_tour_done"); } catch (e) { /* ignore */ }
    if (!seen && S.isAdmin && S.isAdmin()) setTimeout(S.startTour, 600);
  };
  // คีย์ลัดในหน้าดูตาราง: ← → เปลี่ยนตาราง, / ค้นหา, ? เปิดทัวร์
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || "")) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "?") { S.startTour(); return; }
    if ($("#view").hidden) return;
    const sel = $("#vEntity");
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && sel.options.length && S.isAdmin && S.isAdmin()) {
      const n = sel.options.length;
      sel.selectedIndex = (sel.selectedIndex + (e.key === "ArrowRight" ? 1 : n - 1)) % n;
      closePop(); renderView(); e.preventDefault();
    }
    if (e.key === "/" && $("#vSearch")) { e.preventDefault(); $("#vSearch").focus(); }
  });

  // ================= หน้าของฉัน (อาจารย์ / นักศึกษา) =================
  // วันนี้เรียน/สอนอะไร · สลับดูรายวัน · คาบว่าง · ภาระสอน · แจ้งเวลาไม่สะดวก · เพิ่มลงปฏิทิน · ตัวอักษรใหญ่
  const TH_DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  let homeDay = null;
  const loadBig = () => { try { return localStorage.getItem("ux_big") === "1"; } catch (e) { return false; } };
  document.body.classList.toggle("big", loadBig());

  function myRows() {
    const me = S.user.ref, isT = S.user.role === "teacher";
    return S.current.rows.filter(r => isT ? r.teachers.includes(me) : r.groups.includes(me));
  }
  // รวมคาบติดกันของวิชาเดียวกันเป็นบล็อก
  function blocksOfDay(rows, d) {
    const P = S.cfg.periods, out = [];
    rows.filter(r => Math.floor(r.slot / P) === d).sort((a, b) => a.slot - b.slot).forEach(r => {
      const k = r.set || r.section, last = out[out.length - 1];
      if (last && last.key === k && last.end === r.slot - 1) { last.end = r.slot; last.rows.push(r); }
      else if (!(last && last.key === k && last.start <= r.slot && r.slot <= last.end)) out.push({ key: k, start: r.slot, end: r.slot, rows: [r] });
    });
    return out;
  }
  S.renderHome = function () {
    let el = $("#myHome");
    if (!el) { el = document.createElement("div"); el.id = "myHome"; el.className = "noprint"; $("#gridTitle").before(el); }
    if (!S.user || S.user.role === "admin" || !S.current) { el.hidden = true; return; }
    const isT = S.user.role === "teacher", P = S.cfg.periods, now = new Date();
    const rows = myRows();
    const todayIdx = S.cfg.days.indexOf(TH_DAYS[now.getDay()]);
    if (homeDay === null) homeDay = todayIdx >= 0 ? todayIdx : 0;
    const perDay = S.cfg.days.map((_, d) => new Set(rows.filter(r => Math.floor(r.slot / P) === d).map(r => r.slot)).size);
    const maxDay = Math.max(1, ...perDay);
    const blocks = blocksOfDay(rows, homeDay);
    const tm = TT.timeModel(S.data, S.cfg);
    // เส้นเวลาของวันที่เลือก: วิชา + คาบว่างระหว่างวัน + คาบล็อก
    const items = [];
    if (blocks.length) {
      const first = blocks[0].start % P, lastP = blocks[blocks.length - 1].end % P;
      let p = first;
      while (p <= lastP) {
        const s = homeDay * P + p, b = blocks.find(x => x.start === s);
        if (b) { items.push({ b }); p = b.end % P + 1; continue; }
        if (tm.locked[s] !== undefined) { items.push({ lock: tm.locked[s], p }); p++; continue; }
        let q = p; while (q + 1 <= lastP && !blocks.some(x => x.start === homeDay * P + q + 1) && tm.locked[homeDay * P + q + 1] === undefined) q++;
        items.push({ free: [p, q] }); p = q + 1;
      }
    }
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const isNow = (b) => homeDay === todayIdx && nowMin >= S.cfg.startHour * 60 + (b.start % P) * 60 && nowMin < S.cfg.startHour * 60 + (b.end % P + 1) * 60;
    const who = (r) => isT ? "กลุ่ม " + [...new Set(r.groups)].join(", ") : [...new Set(r.teachers)].map(tName).join(", ");
    const all = S.data.teachers.map(t => new Set(S.current.rows.filter(r => r.teachers.includes(t.id)).map(r => r.slot)).size).filter(Boolean);
    const avg = all.length ? (all.reduce((a, b) => a + b, 0) / all.length) : 0;
    const total = perDay.reduce((a, b) => a + b, 0);
    const myReqs = S.reqs.filter(r => r.type === "unavail" && r.u === S.user.u);
    el.hidden = false;
    el.innerHTML = `
      <div class="hello"><div><h3>สวัสดี ${esc(S.user.name)} 👋</h3>
        <p class="muted">${now.toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · สัปดาห์นี้${isT ? "สอน" : "เรียน"} <b>${total}</b> คาบ</p></div>
        <div class="tools"><button type="button" id="icsBtn" class="small">📅 เพิ่มลงปฏิทิน</button>
        <button type="button" id="bigBtn" class="small ghost" aria-pressed="${loadBig()}">ก ก+ ตัวอักษรใหญ่</button></div></div>
      <div class="daychips" role="tablist">${S.cfg.days.map((d, i) => `<button type="button" role="tab" aria-selected="${i === homeDay}" data-day="${i}" class="${i === homeDay ? "on" : ""}">
        <span>${esc(d)}${i === todayIdx ? " · วันนี้" : ""}</span><i style="width:${perDay[i] / maxDay * 100}%"></i><small>${perDay[i]} คาบ</small></button>`).join("")}</div>
      <div class="dayline">${items.length ? items.map(it => it.b ? (() => { const r = it.b.rows[0], names = [...new Set(it.b.rows.map(x => x.name))];
          return `<div class="blk k-${esc(r.kind)} ${isNow(it.b) ? "now" : ""}"><time>${hhmm(it.b.start % P + 1)}<br>–${hhmm(it.b.end % P + 2)}</time>
            <div><b>${esc(names.join(" / "))}</b>${isNow(it.b) ? ' <span class="live">● ตอนนี้</span>' : ""}<br><small>${esc(r.subject)} · ${esc(who(r))}</small></div>
            <span class="room">📍 ${esc([...new Set(it.b.rows.flatMap(x => x.rooms))].map(roomLabel).join(" + ") || "-")}</span></div>`; })()
        : it.lock ? `<div class="gap lock">☕ ${esc(it.lock)} · ${hhmm(it.p + 1)}</div>`
        : `<div class="gap">🕊️ ว่าง ${hhmm(it.free[0] + 1)}–${hhmm(it.free[1] + 2)} (${it.free[1] - it.free[0] + 1} คาบ)${isT ? "" : " · พักผ่อนหรือทบทวนบทเรียน"}</div>`).join("")
        : `<p class="empty">วัน${esc(S.cfg.days[homeDay])}ไม่มีคาบ${isT ? "สอน" : "เรียน"} 🎉</p>`}</div>
      ${isT ? `<div class="tcard"><div><b>ภาระสอน ${total} คาบ/สัปดาห์</b><div class="meter"><i style="width:${Math.min(100, total / Math.max(avg * 1.6, 1) * 100)}%"></i><em style="left:${Math.min(100, avg / Math.max(avg * 1.6, 1) * 100)}%"></em></div>
          <small class="muted">เส้นตั้ง = ค่าเฉลี่ยอาจารย์ทั้งคณะ ${avg.toFixed(1)} คาบ</small></div>
          <div><button type="button" id="unavBtn" class="small primary">🙋 แจ้งเวลาไม่สะดวก</button></div></div>
        <form id="unavForm" class="panel" hidden><b>แจ้งเวลาที่สอนไม่ได้ (ส่งถึงผู้ดูแลระบบ)</b>
          <div class="row"><label>วัน <select id="uaDay">${S.cfg.days.map((d, i) => `<option value="${i}">${esc(d)}</option>`).join("")}</select></label>
          <label>คาบ <select id="uaP1">${Array.from({ length: P }, (_, i) => `<option value="${i + 1}">${i + 1} (${hhmm(i + 1)})</option>`).join("")}</select></label>
          <label>ถึง <select id="uaP2">${Array.from({ length: P }, (_, i) => `<option value="${i + 1}" ${i === P - 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label></div>
          <div class="row"><label style="flex:1">เหตุผล <input id="uaNote" placeholder="เช่น ไปราชการ / ประชุมภายนอก" style="flex:1"></label>
          <button type="submit" class="primary small">ส่งคำขอ</button><button type="button" id="uaCancel" class="ghost small">ยกเลิก</button></div></form>
        ${myReqs.length ? `<div class="myreq">${myReqs.map(r => `<span>⏳ ${esc(S.cfg.days[r.day])} คาบ ${r.p1}${r.p2 > r.p1 ? "-" + r.p2 : ""} · รออนุมัติ</span>`).join("")}</div>` : ""}` : ""}`;
    el.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { homeDay = +b.dataset.day; S.renderHome(); });
    $("#bigBtn").onclick = () => { const v = !document.body.classList.contains("big"); document.body.classList.toggle("big", v); try { localStorage.setItem("ux_big", v ? "1" : "0"); } catch (e) { /* ignore */ } S.renderHome(); };
    $("#icsBtn").onclick = () => exportICS(rows, isT);
    if (isT) {
      const f = $("#unavForm");
      $("#unavBtn").onclick = () => { f.hidden = !f.hidden; };
      $("#uaCancel").onclick = () => { f.hidden = true; };
      f.onsubmit = (e) => {
        e.preventDefault();
        const day = +$("#uaDay").value, p1 = +$("#uaP1").value, p2 = Math.max(p1, +$("#uaP2").value);
        S.reqs.push({ id: Date.now(), type: "unavail", u: S.user.u, name: S.user.name, ref: S.user.ref, day, p1, p2, note: $("#uaNote").value.trim(),
          at: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) });
        try { localStorage.setItem("tt_requests", JSON.stringify(S.reqs)); } catch (e2) { /* ignore */ }
        toast("ส่งคำขอถึงผู้ดูแลระบบแล้ว", "ok"); S.renderHome();
      };
    }
  };

  // ไฟล์ปฏิทิน .ics: นำเข้า Google Calendar / ปฏิทิน iPhone ได้ ซ้ำทุกสัปดาห์ 16 สัปดาห์ (1 ภาคเรียน)
  function exportICS(rows, isT) {
    const P = S.cfg.periods, now = new Date();
    const monday = new Date(now); monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7) - (monday.getDay() === 1 ? 7 : 0));
    const dayOffset = (name) => { const i = TH_DAYS.indexOf(name); return i <= 0 ? 6 : i - 1; };
    const fmt = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
    const escI = (s) => String(s).replace(/[\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//timetable//TH", "CALSCALE:GREGORIAN"];
    S.cfg.days.forEach((dn, d) => blocksOfDay(rows, d).forEach((b, k) => {
      const r = b.rows[0], st = new Date(monday); st.setDate(monday.getDate() + dayOffset(dn)); st.setHours(S.cfg.startHour + b.start % P, 0, 0, 0);
      const en = new Date(st); en.setHours(S.cfg.startHour + b.end % P + 1);
      L.push("BEGIN:VEVENT", `UID:${r.section}-${d}-${k}@timetable`, `DTSTAMP:${fmt(now)}`, `DTSTART:${fmt(st)}`, `DTEND:${fmt(en)}`, "RRULE:FREQ=WEEKLY;COUNT=16",
        `SUMMARY:${escI(r.subject + " " + [...new Set(b.rows.map(x => x.name))].join(" / "))}`,
        `LOCATION:${escI([...new Set(b.rows.flatMap(x => x.rooms))].map(roomLabel).join(" + "))}`,
        `DESCRIPTION:${escI(isT ? "กลุ่ม " + [...new Set(r.groups)].join(", ") : "ผู้สอน " + [...new Set(r.teachers)].map(tName).join(", "))}`, "END:VEVENT");
    }));
    L.push("END:VCALENDAR");
    download(`ตาราง_${S.user.u}.ics`, new Blob([L.join("\r\n")], { type: "text/calendar" }));
    toast("ดาวน์โหลดไฟล์ปฏิทินแล้ว เปิดไฟล์เพื่อเพิ่มลงปฏิทินในมือถือ", "ok");
  }
