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
    const owner = !admin && S.user && S.user.role === "teacher" && rows.some(r => r.teachers.includes(S.user.ref));
    const pending = S.reqs.find(q => q.type === "move" && q.key === d.key && q.start === d.start);
    pop.innerHTML = `
      <button class="x" aria-label="ปิด">✕</button>
      <div class="pk k-${esc(r0.kind)}"></div>
      <h4>${subjects.map(esc).join("<br>")}</h4>
      <p class="when">🕘 ${esc(slotName(d.start))}${d.len > 1 ? " – คาบ " + (end % P + 1) : ""} · ${d.len} คาบ</p>
      <dl><dt>ผู้สอน</dt><dd>${esc(teachers.join(", "))}</dd><dt>กลุ่ม</dt><dd>${esc(groups.join(", "))}</dd><dt>ห้อง/สนาม</dt><dd>${esc(rooms.join(" + ") || "-")}</dd></dl>
      ${admin ? `<div class="row"><button type="button" class="small" id="popSub">🔁 เปลี่ยนผู้สอนวิชานี้</button></div>` : ""}
      <h5>🤖 ทำไมอยู่ช่องนี้</h5>
      <ul class="why">
        <li>✓ ผู้สอน${teachers.length > 1 ? "ทั้ง " + teachers.length + " คน" : ""}ว่างตรงกัน และไม่ติดเวลาประชุม</li>
        <li>✓ ห้อง${rooms.length > 1 ? "และสนาม" : ""}ว่างพร้อมกัน${d.len > 1 ? " ติดกันครบ " + d.len + " คาบ" : ""}</li>
        <li>✓ ไม่ทับคาบพัก/กิจกรรม และกลุ่มเรียนไม่มีวิชาอื่นซ้อน</li>
        <li>✓ วันนี้กลุ่มนี้เรียนรวม ${dayLoad} คาบ (เพดาน ${S.cfg.maxGroupPerDay || "-"})</li>
      </ul>
      <p class="muted small">จาก ${total} ช่องอื่น มีช่องที่ย้ายไปได้ <b>${alts.length}</b> ช่อง${top.length ? " · ช่องที่เหลือติดเพราะ:" : ""}</p>
      ${top.length ? `<div class="bars">${top.map(([k, n]) => `<div><span>${esc(k)}</span><i style="width:${Math.round(n / total * 100)}%"></i><b>${n}</b></div>`).join("")}</div>` : ""}
      ${pending ? `<p class="pendingNote">⏳ มีคำขอย้ายไป ${esc(slotName(pending.to))} รอผู้ดูแลอนุมัติ</p>` : alts.length ? `<h5>${admin ? "ย้ายไปช่องอื่นได้ (กดเพื่อย้าย)" : owner ? "ขอย้ายไปช่องที่ทุกคนว่าง (ส่งให้ผู้ดูแลอนุมัติ)" : "ช่องอื่นที่ว่างพร้อมกัน"}</h5>
        <div class="chips">${alts.slice(0, 8).map(s => `<button type="button" class="chip" data-to="${s}" ${admin || owner ? "" : "disabled"}>${esc(slotName(s))}</button>`).join("")}${alts.length > 8 ? `<span class="muted small">และอีก ${alts.length - 8} ช่อง</span>` : ""}</div>
        ${owner ? `<div class="row mvreq" hidden><input id="mvNote" placeholder="เหตุผล เช่น ติดประชุมภายนอก" style="flex:1"><button type="button" id="mvSend" class="primary small">ส่งคำขอ</button></div>` : ""}` : ""}`;
    pop.querySelector(".x").onclick = closePop;
    if ($("#popSub")) $("#popSub").onclick = () => { closePop(); S.openSubstitute(r0.section); };
    pop.querySelectorAll(".chip[data-to]").forEach(b => b.onclick = () => {
      if (owner) {   // อาจารย์: เลือกช่อง แล้วกรอกเหตุผลก่อนส่งคำขอ
        pop.querySelectorAll(".chip").forEach(c => c.classList.toggle("sel", c === b));
        const f = pop.querySelector(".mvreq"); f.hidden = false; $("#mvNote").focus();
        $("#mvSend").onclick = () => {
          S.reqs.push({ id: Date.now(), type: "move", u: S.user.u, name: S.user.name, ref: S.user.ref, key: d.key, start: d.start, len: d.len, to: +b.dataset.to,
            label: blockText({ row: r0 }), note: $("#mvNote").value.trim(), at: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) });
          try { localStorage.setItem("tt_requests", JSON.stringify(S.reqs)); } catch (e) { /* ignore */ }
          closePop(); toast("ส่งคำขอย้ายคาบถึงผู้ดูแลแล้ว รออนุมัติ", "ok"); S.renderHome();
        };
        return;
      }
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
    const myReqs = S.reqs.filter(r => (r.type === "unavail" || r.type === "move") && r.u === S.user.u);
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
        ${myReqs.length ? `<div class="myreq">${myReqs.map(r => r.type === "move" ? `<span>⏳ ขอย้าย ${esc(r.label)} → ${esc(slotName(r.to))} · รออนุมัติ</span>` : `<span>⏳ ไม่สะดวก ${esc(S.cfg.days[r.day])} คาบ ${r.p1}${r.p2 > r.p1 ? "-" + r.p2 : ""} · รออนุมัติ</span>`).join("")}</div>` : ""}` : ""}`;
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

  // ================= เหตุการณ์ระหว่างภาคเรียน (ผู้ดูแล) =================
  // เช่น อาจารย์ได้เลื่อนเป็นผู้บริหาร / ลาไปราชการ / เปลี่ยนผู้สอนแทน
  // ระบบวิเคราะห์ผลกระทบ แล้ว "ซ่อมเฉพาะจุด" โดยย้ายให้น้อยที่สุด ไม่จัดใหม่ทั้งตาราง
  // แล้วบันทึกประวัติ + แจ้งเตือนอาจารย์/นักศึกษาที่เกี่ยวข้องในหน้าของฉัน
  const loadChanges = () => { try { return JSON.parse(localStorage.getItem("tt_changes") || "[]"); } catch (e) { return []; } };
  const saveChanges = (c) => { try { localStorage.setItem("tt_changes", JSON.stringify(c.slice(-60))); } catch (e) { /* ignore */ } };

  // ค่าที่แก้ระหว่างภาค เก็บใน cfg เพื่อให้คงอยู่หลังรีเฟรช/นำเข้าซ้ำ
  S.applyOverrides = function (data) {
    const ro = S.cfg.roleOverride || {}, subs = S.cfg.teacherSubs || {};
    data.teachers.forEach(t => { if (ro[t.id]) t.role = ro[t.id]; });
    data.sections.forEach(s => { if (subs[s.id]) s.teachers = subs[s.id].slice(); });
  };
  const saveCfg = () => { try { localStorage.setItem("tt_cfg", JSON.stringify(S.cfg)); } catch (e) { /* ignore */ } if ($("#cfg")) $("#cfg").value = JSON.stringify(S.cfg, null, 2); };

  // แบ่งแถวของตารางเป็นบล็อก (วิชาเดียวกัน คาบติดกัน)
  function blocksWhere(pred) {
    const P = S.cfg.periods, seen = new Set(), out = [];
    S.current.rows.forEach(r => {
      if (!pred(r)) return;
      const key = r.set || r.section;
      const all = S.current.rows.filter(x => (x.set || x.section) === key && Math.floor(x.slot / P) === Math.floor(r.slot / P)).map(x => x.slot);
      let st = r.slot; while (all.includes(st - 1)) st--;
      let en = r.slot; while (all.includes(en + 1)) en++;
      const id = key + "@" + st;
      if (!seen.has(id)) { seen.add(id); out.push({ key, start: st, len: en - st + 1, row: r }); }
    });
    return out;
  }
  // ซ่อมเฉพาะจุด: ย้ายแต่ละบล็อกไปช่องที่ไม่ชน เลือกวันเดิมก่อน แล้ววันที่กลุ่มเรียนน้อยที่สุด
  function minimalRepair(blocks) {
    const P = S.cfg.periods, moved = [], stuck = [];
    for (const d of blocks) {
      const groups = d.row.groups, day0 = Math.floor(d.start / P);
      const load = (day) => S.current.rows.filter(r => r.groups.some(g => groups.includes(g)) && Math.floor(r.slot / P) === day).length;
      const cands = [];
      for (let s = 0; s < S.cfg.days.length * P; s++) if (s !== d.start && S.checkMove(d, s).ok) cands.push(s);
      if (!cands.length) { const ch = chainMove(d); if (ch) moved.push(...ch); else stuck.push(d); continue; }
      cands.sort((a, b) => (Math.floor(a / P) !== day0) - (Math.floor(b / P) !== day0) || load(Math.floor(a / P)) - load(Math.floor(b / P)) || a - b);
      if (S.applyMove(d, cands[0], true)) moved.push({ d, to: cands[0] });
      else stuck.push(d);
    }
    return { moved, stuck };
  }
  S.logChange = (title, items) => { const ch = loadChanges(); ch.push({ id: Date.now(), at: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }), title, items }); saveChanges(ch); };
  // ย้อนการย้ายล่าสุด (ใช้ตอนลองย้ายแบบลูกโซ่แล้วไม่สำเร็จ)
  function revertLast() {
    const last = (S.current.undo || []).pop(); if (!last) return;
    const P = S.cfg.periods;
    last.forEach(([r, slot]) => { r.slot = slot; r.day = S.cfg.days[Math.floor(slot / P)]; r.period = slot % P + 1; });
    (S.current.moves || []).pop();
  }
  // หาช่อง s ที่ติดอยู่แค่ "วิชาเดียว" → ย้ายวิชานั้นไปที่อื่นก่อน แล้ววางบล็อกที่ติดลงช่อง s
  function chainMove(d) {
    const P = S.cfg.periods, tm = TT.timeModel(S.data, S.cfg);
    const mine = S.current.rows.filter(r => (r.set || r.section) === d.key && r.slot >= d.start && r.slot < d.start + d.len);
    for (let s = 0; s < S.cfg.days.length * P; s++) {
      if (s === d.start || Math.floor(s / P) !== Math.floor((s + d.len - 1) / P)) continue;
      const slots = Array.from({ length: d.len }, (_, i) => s + i);
      if (slots.some(x => tm.locked[x] !== undefined || mine.some(r => r.teachers.some(t => tm.unav[t] && tm.unav[t].has(x))))) continue;
      const blockers = new Map();
      S.current.rows.forEach(o => {
        if (mine.includes(o) || !slots.includes(o.slot)) return;
        const hit = mine.some(r => r.groups.some(g => o.groups.includes(g)) || r.teachers.some(t => o.teachers.includes(t)) || r.rooms.some(x => o.rooms.includes(x)));
        if (hit) blockers.set((o.set || o.section) + "@" + o.slot, o);
      });
      const keys = new Set([...blockers.values()].map(o => o.set || o.section));
      if (keys.size !== 1) continue;
      const bk = [...keys][0];
      const b = blocksWhere(r => (r.set || r.section) === bk && slots.includes(r.slot))[0];
      if (!b) continue;
      for (let t = 0; t < S.cfg.days.length * P; t++) {
        if (t === b.start || !S.checkMove(b, t).ok) continue;
        S.applyMove(b, t, true);
        if (S.checkMove(d, s).ok && S.applyMove(d, s, true)) return [{ d: b, to: t }, { d, to: s }];
        revertLast();
      }
    }
    return null;
  }
  // จัดใหม่ทั้งตารางด้วยหลาย seed แล้วเลือกตารางที่ "ถูกต้องครบ" และ "ต่างจากตารางเดิมน้อยที่สุด"
  // (ผู้ใช้ไม่ต้องจำตารางใหม่ทั้งหมด) — ค้นหาแบบมีเป้าหมาย 2 ชั้น: ถูกต้องก่อน แล้วรบกวนน้อยที่สุด
  async function reoptimize(title) {
    const btn = $("#reoptBtn"); btn.classList.add("loading"); btn.disabled = true;
    await new Promise(r => setTimeout(r, 30));
    const old = S.current.rows, key = (r) => r.section + "|" + r.groups.join(",") + "|" + r.slot;
    const oldSet = new Set(old.map(key));
    const prefer = {};   // ช่องเดิมของแต่ละตอนเรียน → engine พยายามวางที่เดิมก่อน
    old.forEach(r => (prefer[r.section] = prefer[r.section] || []).push(r.slot));
    let best = null; const N = 30, t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const r = TT.solveOnce(S.data, S.cfg, (S.current.seed || 1) + 1000 + i, { prefer, improve: false });
      if (r.unplacedHours) continue;
      const v = TT.validate(S.data, S.cfg, r.rows);
      if (v.passed !== v.total) continue;
      const diff = r.rows.filter(x => !oldSet.has(key(x))).length;
      if (!best || diff < best.diff) best = { r, v, diff };
      if (i % 10 === 9) await new Promise(res => setTimeout(res, 0));
    }
    btn.classList.remove("loading"); btn.disabled = false;
    if (!best) return toast("ลองแล้ว " + N + " แบบยังจัดให้ครบไม่ได้ ตรวจข้อมูลหรือผ่อนเงื่อนไข", "err");
    const changed = best.r.rows.filter(x => !oldSet.has(key(x)));
    const teachers = [...new Set(changed.flatMap(x => x.teachers))], groups = [...new Set(changed.flatMap(x => x.groups))];
    best.r.v = best.v; best.r.edited = true; best.r.moves = []; best.r.undo = []; best.r.ms = performance.now() - t0; best.r.rounds = N;
    S.current = best.r;
    S.persist(); renderView(); renderValidation();
    S.logChange(title + " (AI จัดใหม่แบบเปลี่ยนน้อยที่สุด)", [{ text: `ตารางถูกปรับ ${changed.length} คาบจากทั้งหมด ${old.length} คาบ — เปิดดูตารางล่าสุด`, teachers, groups }]);
    $("#chgResult").innerHTML = `<div class="res ok"><b>🤖 AI จัดใหม่แบบเปลี่ยนน้อยที่สุด</b>
      <p>ลอง ${N} แบบใน ${(best.r.ms / 1000).toFixed(1)} วินาที เลือกแบบที่ผ่าน <b>${best.v.passed}/${best.v.total}</b> เงื่อนไข และต่างจากเดิมน้อยที่สุด:
      เปลี่ยน <b>${changed.length}</b> จาก ${old.length} คาบ (${Math.round(changed.length / old.length * 100)}%) · กระทบอาจารย์ ${teachers.length} คน กลุ่ม ${groups.length} กลุ่ม</p>
      <p class="muted small">🔔 แจ้งเตือนทุกคนที่ตารางเปลี่ยนแล้ว</p></div>`;
    toast(`จัดใหม่สำเร็จ เปลี่ยน ${changed.length} คาบ`, "ok");
    if (S.celebrate) S.celebrate();
  }
  function blockText(d) { const r = d.row; return `${r.subject} ${r.name} (${r.groups.join(", ")})`; }
  function finish(title, moved, stuck, extra) {
    S.current.v = TT.validate(S.data, S.cfg, S.current.rows);
    S.current.edited = true;
    S.persist(); renderView(); renderValidation();
    const ch = loadChanges();
    const items = moved.map(m => ({ text: `${blockText(m.d)} ย้ายจาก ${slotName(m.d.start)} → ${slotName(m.to)}`, teachers: m.d.row.teachers, groups: m.d.row.groups }));
    (extra || []).forEach(x => items.push(x));
    ch.push({ id: Date.now(), at: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }), title, items });
    saveChanges(ch);
    $("#chgResult").innerHTML = `<div class="res ${stuck.length ? "warn" : "ok"}"><b>${esc(title)}</b>
      <p>${moved.length ? `ย้าย ${moved.length} บล็อก` : stuck.length ? "ยังย้ายไม่ได้" : "ไม่ต้องย้ายวิชาใด"} · ตรวจผลใหม่ผ่าน <b>${S.current.v.passed}/${S.current.v.total}</b> เงื่อนไข · ส่วนอื่นของตารางไม่เปลี่ยน</p>
      ${items.length ? `<ul>${items.map(i => `<li>${esc(i.text)}</li>`).join("")}</ul>` : ""}
      ${stuck.length ? `<p class="err">⚠ ย้ายทีละวิชาไม่ได้ ${stuck.length} บล็อก: ${stuck.map(d => esc(blockText(d))).join(", ")} (ไม่มีช่องที่ทุกคนว่างพร้อมกัน)</p>
        <button type="button" class="primary" id="reoptBtn">🤖 ให้ AI จัดใหม่แบบเปลี่ยนน้อยที่สุด</button>` : ""}
      <p class="muted small">🔔 ระบบแจ้งเตือนอาจารย์และนักศึกษาที่เกี่ยวข้องในหน้าของเขาแล้ว · กด ↶ ย้อนกลับเพื่อยกเลิกทีละขั้น</p></div>`;
    if ($("#reoptBtn")) $("#reoptBtn").onclick = () => reoptimize(title);
    if ($("#chgHist")) renderHist();
    toast(stuck.length ? `ปรับแล้ว แต่ยังมี ${stuck.length} บล็อกที่หาช่องไม่ได้` : "ปรับตารางเฉพาะจุดเรียบร้อย", stuck.length ? "err" : "ok");
    if (!stuck.length && S.current.v.passed === S.current.v.total && S.celebrate) S.celebrate();
  }

  // ---------- กล่องผลกระทบ/ผลลัพธ์ (ใช้ร่วมกันทั้งหน้าข้อมูลอาจารย์และหน้าการเปลี่ยนแปลง) ----------
  const impBox = document.createElement("div"); impBox.id = "chgImpact";
  const resBox = document.createElement("div"); resBox.id = "chgResult";
  const mountImpact = (host, keep) => { host.append(impBox, resBox); if (!keep) { impBox.innerHTML = ""; resBox.innerHTML = ""; } };
  const tOptions = (sel) => S.data.teachers.map(t => `<option value="${esc(t.id)}" ${t.id === sel ? "selected" : ""}>${esc(t.name)}${t.role === "Manager" ? " (ผู้บริหาร)" : ""}</option>`).join("");
  function goTeacher(tid) { showTab("view"); $("#vType").value = "teacher"; $("#vEntity").innerHTML = ""; renderView(); $("#vEntity").value = tid; renderView(); }
  // แสดงผลกระทบ แล้วให้ผู้ดูแลยืนยัน → ซ่อมเฉพาะจุด
  function impact(title, slotsBad, tid, onApply, note) {
    const blocks = S.current ? blocksWhere(r => r.teachers.includes(tid) && slotsBad.has(r.slot)) : [];
    resBox.innerHTML = "";
    impBox.innerHTML = `<div class="imp"><b>${esc(title)}</b>
      <p>${!S.current ? "ยังไม่มีตาราง — บันทึกเงื่อนไขไว้ใช้ตอนจัดตาราง" : blocks.length ? `กระทบ <b>${blocks.length}</b> บล็อก ${blocks.reduce((a, d) => a + d.len, 0)} คาบ — ต้องย้าย:` : "✅ ไม่กระทบตารางปัจจุบันเลย บันทึกได้ทันที"}</p>
      ${blocks.length ? `<ul>${blocks.map(d => `<li>${esc(blockText(d))} · ${esc(slotName(d.start))}${d.len > 1 ? " (" + d.len + " คาบ)" : ""}</li>`).join("")}</ul>` : ""}
      ${note ? `<p class="muted small">${esc(note)}</p>` : ""}
      <div class="row"><button type="button" class="primary" id="impGo">${blocks.length ? "✓ ปรับเฉพาะจุด (ย้ายน้อยที่สุด)" : "✓ บันทึก"}</button><button type="button" class="ghost" id="impNo">ยกเลิก</button></div></div>`;
    impBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#impNo").onclick = () => { impBox.innerHTML = ""; if (S.renderTeachers) S.renderTeachers(); };
    $("#impGo").onclick = () => {
      onApply(); impBox.innerHTML = "";
      if (!S.current) { toast("บันทึกแล้ว", "ok"); S.renderTeachers(); return; }
      const res = minimalRepair(blocksWhere(r => r.teachers.includes(tid) && slotsBad.has(r.slot)));
      finish(title, res.moved, res.stuck);
      resBox.querySelector(".res").insertAdjacentHTML("beforeend", `<button type="button" class="small" id="seeT">📅 ดูตารางสอนของ ${esc(tName(tid))}</button>`);
      $("#seeT").onclick = () => goTeacher(tid);
      if (!$("#teachers").hidden) S.renderTeachers(true);
      if (!$("#changes").hidden) S.renderChanges(true);
    };
  }
  const unavOf = (tid) => (S.cfg.extraUnavailable || []).map((u, i) => [u, i]).filter(([u]) => u.teacher_id === tid);

  // ================= เมนู: ข้อมูลอาจารย์ =================
  S.renderTeachers = function (keepResult) {
    const box = $("#teachersBox");
    if (!S.data) { box.innerHTML = `<p class="muted">นำเข้าข้อมูลก่อน</p>`; return; }
    const P = S.cfg.periods, load = {};
    if (S.current) S.current.rows.forEach(r => r.teachers.forEach(t => { (load[t] = load[t] || new Set()).add(r.slot); }));
    const q = ($("#tSearch").value || "").trim();
    const list = S.data.teachers.filter(t => !q || (t.id + t.name).includes(q));
    const mb = S.cfg.managerBlock.map(b => `${b.day} คาบ ${(b.periods || [b.period]).join(",")}`).join(" · ");
    box.innerHTML = `<p class="muted small">ผู้บริหารต้องว่างช่วงประชุมฝ่ายบริหาร (${esc(mb)}) · ตำแหน่งเป็นเงื่อนไขการจัดตาราง ไม่เกี่ยวกับสิทธิ์เข้าระบบ (สิทธิ์อยู่ที่เมนูจัดการผู้ใช้)</p>
      <div class="scroll"><table class="list tlist"><tr><th>รหัส</th><th>ชื่อ</th><th>ตำแหน่ง</th><th>ภาระสอน</th><th>สอนสูงสุด/วัน</th><th>เวลาไม่ว่างเพิ่มเติม</th><th></th></tr>
      ${list.map(t => { const u = unavOf(t.id); return `<tr data-t="${esc(t.id)}"><td>${esc(t.id)}</td><td>${esc(t.name)}</td>
        <td><select class="tRole" aria-label="ตำแหน่งของ ${esc(t.name)}"><option value="Teacher" ${t.role !== "Manager" ? "selected" : ""}>อาจารย์</option><option value="Manager" ${t.role === "Manager" ? "selected" : ""}>ผู้บริหาร</option></select></td>
        <td>${load[t.id] ? load[t.id].size : 0} คาบ</td>
        <td><input type="number" class="tMax" min="0" max="${P}" value="${(S.cfg.teacherMaxDay || {})[t.id] || ""}" placeholder="ไม่จำกัด" aria-label="สอนสูงสุดต่อวันของ ${esc(t.name)}"></td>
        <td>${u.length ? u.map(([x, i]) => `<span class="uchip">${esc(x.day)} ${x.period ? "คาบ " + x.period : "ทั้งวัน"}${x.reason ? " · " + esc(x.reason) : ""}<button type="button" class="ux" data-del="${i}" aria-label="ลบ">✕</button></span>`).join("") : `<span class="muted small">—</span>`}</td>
        <td class="nowrap"><button type="button" class="small tLeave">🧳 แจ้งลา</button> ${S.current ? `<button type="button" class="small ghost tSee">📅 ตาราง</button>` : ""}</td></tr>`; }).join("")}</table></div>`;
    if (!keepResult) mountImpact($("#teachersImp"));
    box.querySelectorAll("tr[data-t]").forEach(tr => {
      const tid = tr.dataset.t, t = S.data.teachers.find(x => x.id === tid);
      tr.querySelector(".tRole").onchange = (e) => {
        const role = e.target.value;
        const sim = Object.assign({}, S.data, { teachers: S.data.teachers.map(x => x.id === tid ? Object.assign({}, x, { role }) : x) });
        const bad = new Set((TT.timeModel(sim, S.cfg).unav[tid]) || []);
        mountImpact($("#teachersImp"));
        impact(`${t.name} → ${role === "Manager" ? "ผู้บริหาร" : "อาจารย์"}`, role === "Manager" ? bad : new Set(), tid, () => {
          S.cfg.roleOverride = Object.assign({}, S.cfg.roleOverride, { [tid]: role }); t.role = role; saveCfg();
        }, role === "Manager" ? "หลังบันทึก ระบบจะกันเวลาประชุมฝ่ายบริหารให้ทุกครั้งที่จัดตาราง" : "หลังบันทึก สอนช่วงประชุมได้ตามปกติ");
      };
      tr.querySelector(".tMax").onchange = (e) => {
        const v = +e.target.value;
        S.cfg.teacherMaxDay = Object.assign({}, S.cfg.teacherMaxDay);
        if (v > 0) S.cfg.teacherMaxDay[tid] = v; else delete S.cfg.teacherMaxDay[tid];
        saveCfg();
        if (S.current) { S.current.v = TT.validate(S.data, S.cfg, S.current.rows); renderValidation(); }
        const over = S.current && v > 0 ? S.cfg.days.filter((_, d) => (load[tid] ? [...load[tid]].filter(s => Math.floor(s / P) === d).length : 0) > v) : [];
        toast(over.length ? `บันทึกแล้ว — ตารางปัจจุบันเกินในวัน${over.join(", ")} กดจัดตารางใหม่เพื่อใช้เงื่อนไขนี้` : "บันทึกเพดานคาบต่อวันแล้ว", over.length ? "err" : "ok");
      };
      tr.querySelector(".tLeave").onclick = () => { showTab("changes"); $("#lvT").value = tid; $("#lvNote").focus(); };
      const see = tr.querySelector(".tSee"); if (see) see.onclick = () => goTeacher(tid);
      tr.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
        S.cfg.extraUnavailable.splice(+b.dataset.del, 1); saveCfg();
        toast("ลบเวลาไม่ว่างแล้ว มีผลตอนจัดตารางครั้งถัดไป", "ok"); S.renderTeachers();
      });
    });
  };
  $("#tSearch").oninput = () => S.renderTeachers(true);

  // ================= เมนู: การเปลี่ยนแปลง / สอนแทน =================
  const changeReqs = () => S.reqs.map((r, i) => [r, i]).filter(([r]) => r.type === "move" || r.type === "unavail");
  S.updateChangeBadge = () => { const n = changeReqs().length; $("#chgBadge").hidden = !n; $("#chgBadge").textContent = n; };
  S.renderChanges = function (keep) {
    const P = S.cfg.periods;
    S.updateChangeBadge();
    if (!S.data) { $("#changesBox").innerHTML = `<p class="muted">นำเข้าข้อมูลและจัดตารางก่อน</p>`; return; }
    const reqs = changeReqs();
    const secOpts = S.data.sections.map(s => `<option value="${esc(s.id)}">${esc(s.subject + " " + s.name + " · " + s.groups.join(",") + " · " + s.teachers.map(tName).join(", "))}</option>`).join("");
    $("#changesBox").innerHTML = `
      <div class="panel"><h3>🙋 คำขอจากอาจารย์ <span class="pill">${reqs.length} รายการ</span></h3>
        ${reqs.length ? reqs.map(([r, i]) => {
          if (r.type === "move") {
            const chk = S.current ? S.checkMove({ key: r.key, start: r.start, len: r.len }, r.to) : { ok: false, reasons: ["ยังไม่มีตาราง"] };
            return `<div class="req"><span class="ric">↔️</span><div class="rbody"><b>${esc(r.name)}</b> ขอย้าย ${esc(r.label)}<br>${esc(slotName(r.start))} → <b>${esc(slotName(r.to))}</b>
              <small>${esc(r.at)}${r.note ? " · " + esc(r.note) : ""} · ${chk.ok ? "✅ ตรวจแล้วไม่ชนใคร" : "⛔ ตอนนี้ย้ายไม่ได้: " + esc(chk.reasons.join(", "))}</small></div>
              <button class="small primary" data-mvok="${i}" ${chk.ok ? "" : "disabled"}>อนุมัติ</button><button class="small ghost" data-no="${i}">ปฏิเสธ</button></div>`;
          }
          const hit = S.current ? S.current.rows.filter(x => x.teachers.includes(r.ref) && Math.floor(x.slot / P) === r.day && x.period >= r.p1 && x.period <= r.p2).length : 0;
          return `<div class="req"><span class="ric">🧳</span><div class="rbody"><b>${esc(r.name)}</b> แจ้งสอนไม่ได้ วัน${esc(S.cfg.days[r.day] || "")} คาบ ${r.p1}${r.p2 > r.p1 ? "-" + r.p2 : ""}
            <small>${esc(r.at)}${r.note ? " · " + esc(r.note) : ""} · กระทบตารางปัจจุบัน ${hit} คาบ</small></div>
            <button class="small primary" data-unok="${i}">พิจารณา</button><button class="small ghost" data-no="${i}">ปฏิเสธ</button></div>`;
        }).join("") : `<p class="muted">ไม่มีคำขอค้าง</p>`}</div>
      <div class="two2">
        <div class="panel"><h3>🧳 ลา / ไปราชการ</h3>
          <div class="row"><label>ผู้สอน <select id="lvT">${tOptions()}</select></label></div>
          <div class="row"><label>วัน <select id="lvDay">${S.cfg.days.map((d, i) => `<option value="${i}">${esc(d)}</option>`).join("")}</select></label>
          <label>คาบ <select id="lvP1">${Array.from({ length: P }, (_, i) => `<option>${i + 1}</option>`).join("")}</select></label>
          <label>ถึง <select id="lvP2">${Array.from({ length: P }, (_, i) => `<option ${i === P - 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label></div>
          <div class="row"><input id="lvNote" placeholder="เหตุผล เช่น ไปราชการ" style="flex:1"><button type="button" id="lvGo" class="primary">วิเคราะห์ผลกระทบ</button></div></div>
        <div class="panel"><h3>🔁 เปลี่ยนผู้สอน / สอนแทน</h3>
          <div class="row"><label style="flex:1">ตอนเรียน <select id="sbSec" style="max-width:100%">${secOpts}</select></label></div>
          <div class="row"><label>ผู้สอนใหม่ <select id="sbT">${tOptions()}</select></label><button type="button" id="sbGo" class="primary">ตรวจว่าสอนได้ไหม</button></div></div>
      </div>
      <div id="changesImp"></div>
      <div class="panel"><h3>🗂 ประวัติการเปลี่ยนแปลง</h3><div id="chgHist"></div></div>`;
    mountImpact($("#changesImp"), keep);
    renderHist();
    const box = $("#changesBox");
    const dropReq = (i) => { S.reqs.splice(i, 1); try { localStorage.setItem("tt_requests", JSON.stringify(S.reqs)); } catch (e) { /* ignore */ } S.renderChanges(); if (S.renderReqs) S.renderReqs(); };
    box.querySelectorAll("[data-no]").forEach(b => b.onclick = () => { const r = S.reqs[+b.dataset.no]; dropReq(+b.dataset.no); toast(`ปฏิเสธคำขอของ ${r.name} แล้ว`, "ok"); });
    box.querySelectorAll("[data-mvok]").forEach(b => b.onclick = () => {
      const i = +b.dataset.mvok, r = S.reqs[i];
      if (!S.applyMove({ key: r.key, start: r.start, len: r.len }, r.to, true)) return toast("ย้ายไม่ได้แล้ว ตารางเปลี่ยนไปตั้งแต่ส่งคำขอ", "err");
      const blk = S.current.rows.filter(x => (x.set || x.section) === r.key && x.slot >= r.to && x.slot < r.to + r.len);
      S.current.v = TT.validate(S.data, S.cfg, S.current.rows); S.current.edited = true; S.persist(); renderValidation();
      S.logChange(`อนุมัติคำขอย้ายคาบของ ${r.name}`, [{ text: `${r.label} ย้ายจาก ${slotName(r.start)} → ${slotName(r.to)}`, teachers: [...new Set(blk.flatMap(x => x.teachers).concat([r.ref]))], groups: [...new Set(blk.flatMap(x => x.groups))] }]);
      dropReq(i);
      toast(`อนุมัติแล้ว · ตรวจผล ${S.current.v.passed}/${S.current.v.total} เงื่อนไข · แจ้งเตือนผู้เกี่ยวข้องแล้ว`, "ok");
    });
    box.querySelectorAll("[data-unok]").forEach(b => b.onclick = () => {   // คำขอลา: ดูผลกระทบก่อนอนุมัติ
      const i = +b.dataset.unok, r = S.reqs[i];
      $("#lvT").value = r.ref; $("#lvDay").value = r.day; $("#lvP1").value = r.p1; $("#lvP2").value = r.p2; $("#lvNote").value = r.note || "แจ้งไม่สะดวก";
      leave(() => { S.reqs.splice(i, 1); try { localStorage.setItem("tt_requests", JSON.stringify(S.reqs)); } catch (e) { /* ignore */ } S.updateChangeBadge(); });
    });
    $("#lvGo").onclick = () => leave();
    $("#sbGo").onclick = substitute;
  };
  function leave(after) {
    const tid = $("#lvT").value, d = +$("#lvDay").value, p1 = +$("#lvP1").value, p2 = Math.max(p1, +$("#lvP2").value), P = S.cfg.periods;
    const bad = new Set(); for (let p = p1; p <= p2; p++) bad.add(d * P + p - 1);
    const t = S.data.teachers.find(x => x.id === tid), note = $("#lvNote").value.trim() || "ลา/ไปราชการ";
    impact(`${t.name} ${note} วัน${S.cfg.days[d]} คาบ ${p1}${p2 > p1 ? "-" + p2 : ""}`, bad, tid, () => {
      S.cfg.extraUnavailable = S.cfg.extraUnavailable || [];
      for (let p = p1; p <= p2; p++) S.cfg.extraUnavailable.push({ teacher_id: tid, day: S.cfg.days[d], period: p, reason: note });
      saveCfg(); if (after) after();
    });
  }
  function substitute() {
    const sid = $("#sbSec").value, tid = $("#sbT").value, sec = S.data.sections.find(s => s.id === sid), t = S.data.teachers.find(x => x.id === tid);
    if (sec.teachers.includes(tid)) return toast(`${t.name} สอนตอนนี้อยู่แล้ว`, "err");
    const mine = S.current ? S.current.rows.filter(r => r.section === sid) : [];
    const tm = TT.timeModel(S.data, S.cfg);
    const busy = (r) => (tm.unav[tid] && tm.unav[tid].has(r.slot)) || S.current.rows.some(o => o !== r && o.slot === r.slot && o.teachers.includes(tid));
    const clash = mine.filter(busy);
    const old = sec.teachers.map(tName).join(", ");
    resBox.innerHTML = "";
    impBox.innerHTML = `<div class="imp"><b>เปลี่ยนผู้สอน ${esc(sec.subject + " " + sec.name)} จาก ${esc(old)} → ${esc(t.name)}</b>
      <p>${clash.length ? `⚠ ${esc(t.name)} ไม่ว่าง ${clash.length} คาบ (${esc([...new Set(clash.map(r => slotName(r.slot)))].join(", "))}) — ระบบจะย้ายคาบเหล่านั้นไปช่องที่ทุกคนว่าง` : `✅ ${esc(t.name)} ว่างทุกคาบของวิชานี้ เปลี่ยนได้ทันทีโดยไม่ต้องย้ายเวลา`}</p>
      <div class="row"><button type="button" class="primary" id="impGo">✓ เปลี่ยนผู้สอน</button><button type="button" class="ghost" id="impNo">ยกเลิก</button></div></div>`;
    impBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#impNo").onclick = () => { impBox.innerHTML = ""; };
    $("#impGo").onclick = () => {
      const oldIds = sec.teachers.slice(), newT = [tid];
      S.cfg.teacherSubs = Object.assign({}, S.cfg.teacherSubs, { [sid]: newT }); saveCfg();
      sec.teachers = newT.slice(); mine.forEach(r => { r.teachers = newT.slice(); });
      impBox.innerHTML = "";
      const res = minimalRepair(blocksWhere(r => r.section === sid && busy(r)));
      S.renderChanges(true);
      finish(`เปลี่ยนผู้สอน ${sec.subject} ${sec.name} → ${t.name}`, res.moved, res.stuck,
        [{ text: `${sec.subject} ${sec.name} (${sec.groups.join(", ")}) เปลี่ยนผู้สอนจาก ${old} เป็น ${t.name}`, teachers: [tid, ...oldIds], groups: sec.groups }]);
    };
  }
  // จากการ์ดรายละเอียดในตาราง: ผู้ดูแลกด "เปลี่ยนผู้สอน" ได้ทันที
  S.openSubstitute = (sid) => { showTab("changes"); $("#sbSec").value = sid; $("#sbT").focus(); };
  function renderHist() {
    const ch = loadChanges().slice().reverse();
    $("#chgHist").innerHTML = ch.length ? ch.map(c => `<div class="hrow"><b>${esc(c.title)}</b> <small class="muted">${esc(c.at)}</small>${c.items.length ? `<ul>${c.items.map(i => `<li>${esc(i.text)}</li>`).join("")}</ul>` : ""}</div>`).join("") : `<p class="muted">ยังไม่มีการเปลี่ยนแปลง</p>`;
  }

  // แจ้งเตือนในหน้าของฉัน: เฉพาะการเปลี่ยนแปลงที่เกี่ยวกับผู้ใช้คนนี้ และยังไม่ได้กดรับทราบ
  function myNotices() {
    const me = S.user.ref, isT = S.user.role === "teacher";
    let seen = 0; try { seen = +(localStorage.getItem("ux_seen_" + S.user.u) || 0); } catch (e) { /* ignore */ }
    return { seen, list: loadChanges().filter(c => c.id > seen).map(c => ({ c, items: c.items.filter(i => isT ? (i.teachers || []).includes(me) : (i.groups || []).includes(me)) })).filter(x => x.items.length) };
  }
  const _home = S.renderHome;
  S.renderHome = function () {
    _home();
    const el = $("#myHome");
    if (!el || el.hidden) return;
    const { list } = myNotices();
    if (!list.length) return;
    el.insertAdjacentHTML("afterbegin", `<div class="notice"><b>🔔 ตารางของคุณมีการเปลี่ยนแปลง</b><ul>${list.map(x => x.items.map(i => `<li>${esc(i.text)} <small class="muted">· ${esc(x.c.at)}</small></li>`).join("")).join("")}</ul>
      <button type="button" class="small" id="ackBtn">รับทราบ</button></div>`);
    $("#ackBtn").onclick = () => { try { localStorage.setItem("ux_seen_" + S.user.u, String(Math.max(...list.map(x => x.c.id)))); } catch (e) { /* ignore */ } S.renderHome(); };
  };
