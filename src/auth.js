  // =====================================================================
  //  ล็อกอิน + บทบาท (admin / teacher / student) + จัดการผู้ใช้
  //  รหัสผ่านเก็บเป็น SHA-256 + salt ไม่เก็บรหัสจริง
  // =====================================================================
  function sha256(s) {
    const K = [], H = []; let p = 2, c = 0;
    const isP = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
    while (c < 64) { if (isP(p)) { if (c < 8) H[c] = (Math.pow(p, 1 / 2) * 2 ** 32) | 0; K[c++] = (Math.pow(p, 1 / 3) * 2 ** 32) | 0; } p++; }
    const b = unescape(encodeURIComponent(s)), w = [], l = b.length * 8;
    for (let i = 0; i < b.length; i++) w[i >> 2] |= b.charCodeAt(i) << ((3 - i % 4) * 8);
    w[l >> 5] |= 0x80 << (24 - l % 32); w[((l + 64 >> 9) << 4) + 15] = l;
    for (let j = 0; j < w.length; j += 16) {
      const a = H.slice(0, 8), W = [];
      for (let i = 0; i < 64; i++) {
        if (i < 16) W[i] = w[j + i] | 0;
        else { const x = W[i - 15], y = W[i - 2]; W[i] = (((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + W[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10)) + W[i - 16]) | 0; }
        const e = a[4], t1 = a[7] + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & a[5]) ^ (~e & a[6])) + K[i] + W[i];
        const A = a[0], t2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + ((A & a[1]) ^ (A & a[2]) ^ (a[1] & a[2]));
        a.unshift((t1 + t2) | 0); a[4] = (a[4] + t1) | 0; a.pop();
      }
      for (let i = 0; i < 8; i++) H[i] = (H[i] + a[i]) | 0;
    }
    return H.map(h => (h >>> 0).toString(16).padStart(8, "0")).join("");
  }
  S.sha256 = sha256;
  const EYE = '<button type="button" class="eye" data-for="%s" aria-label="แสดงรหัสผ่าน" title="แสดง/ซ่อนรหัสผ่าน"></button>';
  const ROLE_TH = { admin: "ผู้ดูแลระบบ", teacher: "อาจารย์", student: "นักศึกษา" };
  const newSalt = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  function makeUser(u, name, role, ref, pw) { const salt = newSalt(); return { u: u.trim().toLowerCase(), name, role, ref: ref || "", salt, hash: sha256(salt + pw), pwAt: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) }; }
  function loadUsers() {
    let us = null;
    try { us = JSON.parse(localStorage.getItem("tt_users") || "null"); } catch (e) { /* ignore */ }
    if (!us || !us.length) us = [makeUser("admin", "ผู้ดูแลระบบ", "admin", "", "admin1234")];
    return us;
  }
  function saveUsers() { try { localStorage.setItem("tt_users", JSON.stringify(S.users)); } catch (e) { /* ignore */ } }
  S.users = loadUsers();
  // บัญชีทดสอบ: มีในทุกเครื่องตั้งแต่เปิดครั้งแรก (ถ้าผู้ดูแลลบทิ้ง จะไม่ถูกสร้างกลับ)
  const DEMO = [["t01", "อาจารย์ (บัญชีทดสอบ)", "teacher", "T01"], ["g1-1", "นักศึกษากลุ่ม 1/1", "student", "1/1"]];
  let seeded = null;
  try { seeded = localStorage.getItem("tt_demo_v1"); } catch (e) { /* ignore */ }
  if (!seeded) {
    DEMO.forEach(([u, n, r, ref]) => { if (!S.users.some(x => x.u === u)) { const nu = makeUser(u, n, r, ref, "1234"); nu.demo = true; S.users.push(nu); } });
    try { localStorage.setItem("tt_demo_v1", "1"); } catch (e) { /* ignore */ }
  }
  saveUsers();
  S.user = null;

  // ---------- ล็อกอิน ----------
  function doLogin() {
    const u = $("#lgUser").value.trim().toLowerCase(), pw = $("#lgPass").value;
    const usr = S.users.find(x => x.u === u);
    if (usr && usr.status === "pending" && usr.hash === sha256(usr.salt + pw)) {
      $("#lgErr").textContent = "บัญชีนี้รอผู้ดูแลระบบอนุมัติ — ลองใหม่ภายหลัง";
      return;
    }
    if (!usr || usr.status === "pending" || usr.hash !== sha256(usr.salt + pw)) {
      $("#lgErr").textContent = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";
      $("#loginCard").classList.remove("shake"); void $("#loginCard").offsetWidth; $("#loginCard").classList.add("shake");
      return;
    }
    S.user = usr;
    if (usr.demo && usr.role === "teacher" && S.data) { const t = S.data.teachers.find(x => x.id === usr.ref); if (t) { usr.name = t.name; saveUsers(); } }
    try { sessionStorage.setItem("tt_session", S.sessFor(usr)); } catch (e) { /* ignore */ }
    $("#lgPass").value = ""; $("#lgErr").textContent = ""; $("#lgPass").type = "password"; $("#paneLogin .eye").classList.remove("on");
    applyRole();
    toast(`ยินดีต้อนรับ ${usr.name}`, "ok");
  }
  $("#lgBtn").onclick = doLogin;
  // session = ชื่อผู้ใช้ + ลายเซ็นจาก hash รหัสผ่าน: พิมพ์ชื่อผู้ใช้ลง sessionStorage เองไม่ได้แล้ว
  // และเปลี่ยนรหัสผ่านเมื่อไหร่ session เก่าใช้ไม่ได้ทันที (ระบบที่ใช้จริงควรตรวจฝั่งเซิร์ฟเวอร์ด้วย)
  S.sessFor = (usr) => usr.u + "|" + sha256("sess|" + usr.salt + "|" + usr.hash);
  S.userFromSess = (v) => {
    const i = String(v || "").lastIndexOf("|"); if (i < 0) return null;
    const usr = S.users.find(x => x.u === v.slice(0, i));
    return usr && usr.status !== "pending" && S.sessFor(usr) === v ? usr : null;
  };
  // ล้างข้อมูลเก่าที่ค้างในเบราว์เซอร์เครื่องนี้ (ไม่ลบข้อมูลบนเซิร์ฟเวอร์)
  $("#localReset").onclick = (e) => {
    e.preventDefault();
    const a = e.target;
    if (!a.dataset.armed) {
      a.dataset.armed = "1"; a.textContent = "กดอีกครั้งเพื่อยืนยัน: ล้างตาราง/บัญชีที่ค้างในเครื่องนี้";
      setTimeout(() => { delete a.dataset.armed; a.textContent = "ล้างข้อมูลที่ค้างในเครื่องนี้"; }, 3000);
      return;
    }
    if (window.CLOUD) window.CLOUD.applying = true;   // ไม่ส่งการลบขึ้นเซิร์ฟเวอร์
    ["tt_sched", "tt_users", "tt_requests", "tt_cfg", "tt_demo_v1"].forEach(k => { try { localStorage.removeItem(k); } catch (err) { /* ignore */ } });
    try { sessionStorage.removeItem("tt_session"); } catch (err) { /* ignore */ }
    location.reload();
  };
  document.querySelectorAll("[data-demo]").forEach(b => b.onclick = () => { const [u, p] = b.dataset.demo.split("|"); $("#lgUser").value = u; $("#lgPass").value = p; $("#lgBtn").focus(); });
  $("#lgPass").onkeydown = $("#lgUser").onkeydown = (e) => { if (e.key === "Enter") doLogin(); };
  $("#logoutBtn").onclick = () => {
    S.user = null;
    try { sessionStorage.removeItem("tt_session"); } catch (e) { /* ignore */ }
    document.body.classList.remove("role-admin", "role-teacher", "role-student");
    $("#loginView").classList.add("show");
  };

  S.isAdmin = () => S.user && S.user.role === "admin";
  function applyRole() {
    const r = S.user.role;
    document.body.classList.remove("role-admin", "role-teacher", "role-student");
    document.body.classList.add("role-" + r);
    $("#loginView").classList.remove("show");
    $("#userName").textContent = S.user.name;
    $("#userRole").textContent = ROLE_TH[r];
    document.querySelectorAll("nav button").forEach(b => {
      const roles = (b.dataset.roles || "admin").split(",");
      b.hidden = !roles.includes(r);
    });
    $("#xlsxBtn").textContent = r === "admin" ? "ส่งออก Excel (ทุกตาราง)" : "ส่งออก Excel";
    $("#viewNavLabel").textContent = r === "teacher" ? "ตารางสอนของฉัน" : r === "student" ? "ตารางเรียนของฉัน" : "ดูตาราง/ส่งออก";
    if (r === "admin") {
      $("#vType").value = "group"; $("#vEntity").innerHTML = "";   // เริ่มที่มุมมองตารางกลุ่มเสมอ
      showTab(S.current ? "view" : "import"); renderUsers();
      if (S.maybeTour) S.maybeTour();
      if (S.reqs.length) setTimeout(() => toast(`🔔 มีคำขอรอดำเนินการ ${S.reqs.length} รายการ (เมนูจัดการผู้ใช้)`, "ok"), 1200);
      return;
    }
    // ครู/นักศึกษา: ล็อกมุมมองให้เห็นเฉพาะของตัวเอง
    $("#vType").value = r === "teacher" ? "teacher" : "group";
    showTab("view");
  }
  // ใช้ใน entities(): จำกัดรายการตามบทบาท
  S.roleFilter = (type, list) => {
    if (!S.user || S.user.role === "admin") return list;
    return list.filter(([id]) => id === S.user.ref);
  };
  S.renderMine = () => {
    const box = $("#mySubjects");
    if (!S.user || S.user.role === "admin" || !S.current) { box.hidden = true; return; }
    const me = S.user.ref, isT = S.user.role === "teacher";
    const rows = S.current.rows.filter(r => isT ? r.teachers.includes(me) : r.groups.includes(me));
    if (!rows.length) { box.hidden = false; box.innerHTML = `<p class="muted">ยังไม่พบรายวิชาของบัญชีนี้ (รหัสที่ผูกไว้: ${esc(me)}) — ติดต่อผู้ดูแลระบบ</p>`; return; }
    const agg = {};
    rows.forEach(r => {
      const k = r.section;
      if (!agg[k]) agg[k] = { subject: r.subject, name: r.name, groups: r.groups, teachers: r.teachers, kind: r.kind, hours: 0, rooms: new Set(), when: new Set() };
      agg[k].hours++; r.rooms.forEach(x => agg[k].rooms.add(x)); agg[k].when.add(r.day);
    });
    const list = Object.values(agg);
    const total = new Set(rows.map(r => r.slot)).size;
    box.hidden = false;
    box.innerHTML = `<h3>${isT ? "รายวิชาที่ฉันสอน" : "รายวิชาที่ฉันเรียน"} <span class="pill">${list.length} ตอนเรียน · ${total} คาบ/สัปดาห์</span></h3>
      <table class="list"><tr><th>รหัส</th><th>วิชา</th><th>${isT ? "กลุ่ม" : "ผู้สอน"}</th><th>วัน</th><th>ห้อง/สนาม</th><th>คาบ</th></tr>${list.map(a => `
      <tr><td><span class="tag k-${a.kind}">${esc(a.subject)}</span></td><td>${esc(a.name)}</td>
      <td>${esc(isT ? a.groups.join(", ") : a.teachers.map(tName).join(", "))}</td><td>${[...a.when].join(", ")}</td>
      <td>${esc([...a.rooms].join(", "))}</td><td>${a.hours}</td></tr>`).join("")}</table>`;
  };

  // ---------- ปุ่มรูปตา: แสดง/ซ่อนรหัสผ่าน ----------
  document.querySelectorAll("button.eye").forEach(b => b.onclick = () => {
    const inp = document.getElementById(b.dataset.for);
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    b.classList.toggle("on", show);
    b.setAttribute("aria-label", show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน");
    inp.focus();
  });

  // ---------- สลับหน้า: เข้าสู่ระบบ / ลืมรหัส / สมัคร ----------
  function showPane(id) {
    document.querySelectorAll(".lgpane").forEach(p => p.hidden = p.id !== id);
    $("#loginCard").classList.remove("swap"); void $("#loginCard").offsetWidth; $("#loginCard").classList.add("swap");
    ["#lgErr", "#fgMsg", "#rgMsg"].forEach(s => { $(s).textContent = ""; $(s).className = "lgerr"; });
    if (id === "paneReg") fillRegRef();
  }
  document.querySelectorAll("[data-pane]").forEach(a => a.onclick = (e) => { e.preventDefault(); showPane(a.dataset.pane); });

  // ---------- คำขอถึงผู้ดูแล ----------
  function loadReqs() { try { return JSON.parse(localStorage.getItem("tt_requests") || "[]"); } catch (e) { return []; } }
  function saveReqs() { try { localStorage.setItem("tt_requests", JSON.stringify(S.reqs)); } catch (e) { /* ignore */ } }
  S.reqs = loadReqs();
  const nowTH = () => new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
  const okMsg = (sel, m) => { $(sel).textContent = m; $(sel).className = "lgerr okmsg"; };

  $("#fgBtn").onclick = () => {
    const u = $("#fgUser").value.trim().toLowerCase();
    if (!u) { $("#fgMsg").textContent = "กรอกชื่อผู้ใช้ก่อน"; return; }
    const usr = S.users.find(x => x.u === u);
    // ไม่บอกว่ามีบัญชีนี้หรือไม่ เพื่อไม่ให้คนอื่นเดาชื่อผู้ใช้ได้
    if (usr && !S.reqs.some(r => r.type === "forgot" && r.u === u)) {
      S.reqs.push({ id: Date.now(), type: "forgot", u, name: usr.name, note: $("#fgNote").value.trim(), at: nowTH() });
      saveReqs();
    }
    okMsg("#fgMsg", "✔ ส่งคำขอแล้ว ผู้ดูแลระบบจะรีเซ็ตรหัสผ่านและแจ้งรหัสใหม่ให้คุณ");
    $("#fgUser").value = ""; $("#fgNote").value = "";
  };

  function fillRegRef() {
    const role = $("#rgRole").value, opts = refOptions(role);
    $("#rgRefLbl").firstChild.textContent = role === "teacher" ? "ชื่ออาจารย์ในระบบ" : "กลุ่มเรียน";
    $("#rgRef").innerHTML = opts.length ? opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")
      : `<option value="">— ให้ผู้ดูแลระบบเลือกให้ —</option>`;
  }
  $("#rgRole").onchange = fillRegRef;
  $("#rgBtn").onclick = () => {
    const u = $("#rgUser").value.trim().toLowerCase(), name = $("#rgName").value.trim();
    const pw = $("#rgPass").value, pw2 = $("#rgPass2").value, role = $("#rgRole").value, ref = $("#rgRef").value;
    const err = (m) => { $("#rgMsg").textContent = m; $("#rgMsg").className = "lgerr"; };
    if (!/^[a-z0-9._-]{3,}$/.test(u)) return err("ชื่อผู้ใช้ต้องเป็น a-z 0-9 . _ - อย่างน้อย 3 ตัว");
    if (!name) return err("กรอกชื่อ-นามสกุล");
    if (pw.length < 4) return err("รหัสผ่านอย่างน้อย 4 ตัวอักษร");
    if (pw !== pw2) return err("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
    if (S.users.some(x => x.u === u)) return err("มีชื่อผู้ใช้นี้แล้ว ลองชื่ออื่น");
    const nu = makeUser(u, name, role, ref, pw);
    nu.status = "pending"; nu.at = nowTH();
    S.users.push(nu); saveUsers();
    S.reqs.push({ id: Date.now(), type: "register", u, name, role, ref, at: nowTH() }); saveReqs();
    ["#rgUser", "#rgName", "#rgPass", "#rgPass2"].forEach(s => $(s).value = "");
    okMsg("#rgMsg", "✔ สมัครแล้ว รอผู้ดูแลระบบอนุมัติ แล้วจึงเข้าสู่ระบบได้");
  };

  function renderReqs() {
    S.reqs = loadReqs();
    if (S.updateChangeBadge) S.updateChangeBadge();
    const acct = (r) => r.type === "forgot" || r.type === "register";   // คำขอเรื่องตาราง ไปอยู่เมนูการเปลี่ยนแปลง
    const n = S.reqs.filter(acct).length;
    $("#navBadge").hidden = !n; $("#navBadge").textContent = n;
    $("#reqPanel").hidden = !n;
    if (!n) return;
    $("#reqCount").textContent = n + " รายการ";
    $("#reqList").innerHTML = S.reqs.map((r, i) => !acct(r) ? "" : r.type === "move" ? (() => {
      const chk = S.current && S.checkMove ? S.checkMove({ key: r.key, start: r.start, len: r.len }, r.to) : { ok: false, reasons: ["ยังไม่มีตาราง"] };
      return `<div class="req"><span class="ric">↔️</span><div class="rbody"><b>${esc(r.name)}</b> ขอย้าย ${esc(r.label)}
        <br>${esc(S.cfg.days[Math.floor(r.start / S.cfg.periods)])} คาบ ${r.start % S.cfg.periods + 1} → <b>${esc(S.cfg.days[Math.floor(r.to / S.cfg.periods)])} คาบ ${r.to % S.cfg.periods + 1}</b>
        <small>${esc(r.at)}${r.note ? " · " + esc(r.note) : ""} · ${chk.ok ? "✅ ตรวจแล้วไม่ชนใคร" : "⛔ ตอนนี้ย้ายไม่ได้: " + esc(chk.reasons.join(", "))}</small></div>
        <button class="small primary" data-mvok="${i}" ${chk.ok ? "" : "disabled"}>อนุมัติ</button><button class="small ghost" data-dismiss="${i}">ปฏิเสธ</button></div>`; })() : r.type === "unavail" ? `
      <div class="req"><span class="ric">🙋</span><div class="rbody"><b>${esc(r.name)}</b> แจ้งสอนไม่ได้ วัน${esc(S.cfg.days[r.day] || "")} คาบ ${r.p1}${r.p2 > r.p1 ? "-" + r.p2 : ""}
        <small>${esc(r.at)}${r.note ? " · " + esc(r.note) : ""}${S.current ? " · ชนกับตารางปัจจุบัน " + S.current.rows.filter(x => x.teachers.includes(r.ref) && Math.floor(x.slot / S.cfg.periods) === r.day && x.period >= r.p1 && x.period <= r.p2).length + " คาบ" : ""}</small></div>
        <button class="small primary" data-unav="${i}">อนุมัติ</button><button class="small ghost" data-dismiss="${i}">ปฏิเสธ</button></div>` : r.type === "forgot" ? `
      <div class="req"><span class="ric">🔑</span><div class="rbody"><b>${esc(r.name)}</b> (<code>${esc(r.u)}</code>) ขอรีเซ็ตรหัสผ่าน
        <small>${esc(r.at)}${r.note ? " · " + esc(r.note) : ""}</small></div>
        <span class="pwwrap sm"><input type="password" id="rq-pw-${i}" value="1234">${EYE.replace("%s", "rq-pw-" + i)}</span>
        <button class="small primary" data-reset="${i}">ตั้งรหัสใหม่</button><button class="small ghost" data-dismiss="${i}">ปิด</button></div>` : `
      <div class="req"><span class="ric">📝</span><div class="rbody"><b>${esc(r.name)}</b> (<code>${esc(r.u)}</code>) สมัครเป็น <span class="rbadge r-${r.role}">${ROLE_TH[r.role]}</span>
        <small>${esc(r.at)}</small></div>
        <select id="rq-ref-${i}">${refOptions(r.role).map(([v, nm]) => `<option value="${esc(v)}" ${v === r.ref ? "selected" : ""}>${esc(nm)}</option>`).join("")}</select>
        <button class="small primary" data-approve="${i}">อนุมัติ</button><button class="small danger" data-reject="${i}">ปฏิเสธ</button></div>`).join("");
    const box = $("#reqList");
    box.querySelectorAll("button.eye").forEach(b => b.onclick = () => { const inp = document.getElementById(b.dataset.for); const s = inp.type === "password"; inp.type = s ? "text" : "password"; b.classList.toggle("on", s); });
    const done = (i, msg) => { S.reqs.splice(i, 1); saveReqs(); saveUsers(); renderReqs(); renderUsersTable(); toast(msg, "ok"); };
    box.querySelectorAll("[data-reset]").forEach(b => b.onclick = () => {
      const i = +b.dataset.reset, r = S.reqs[i], usr = S.users.find(x => x.u === r.u), pw = $("#rq-pw-" + i).value;
      if (!usr) return done(i, "ไม่พบบัญชีนี้แล้ว ปิดคำขอ");
      if (pw.length < 4) return toast("รหัสผ่านอย่างน้อย 4 ตัวอักษร", "err");
      askAdminPassword(`ยืนยันตัวตนเพื่อตั้งรหัสผ่านใหม่ให้ "${r.u}"`).then(ok => {
        if (!ok) return toast("ยกเลิกการเปลี่ยนรหัสผ่าน", "err");
        setPassword(usr, pw);
        done(i, `ตั้งรหัสผ่านใหม่ให้ ${r.u} แล้ว — แจ้งรหัส "${pw}" ให้ผู้ใช้`);
      });
    });
    box.querySelectorAll("[data-mvok]").forEach(b => b.onclick = () => {
      const i = +b.dataset.mvok, r = S.reqs[i], d = { key: r.key, start: r.start, len: r.len };
      const row = S.current.rows.find(x => (x.set || x.section) === r.key && x.slot === r.start);
      if (!S.applyMove(d, r.to, true)) return toast("ย้ายไม่ได้แล้ว ตารางเปลี่ยนไปตั้งแต่ส่งคำขอ", "err");
      S.current.v = TT.validate(S.data, S.cfg, S.current.rows); S.current.edited = true; S.persist();
      const blk = S.current.rows.filter(x => (x.set || x.section) === r.key && x.slot >= r.to && x.slot < r.to + r.len);
      if (S.logChange && row) S.logChange(`อนุมัติคำขอย้ายคาบของ ${r.name}`, [{ text: `${r.label} ย้ายจาก ${S.cfg.days[Math.floor(r.start / S.cfg.periods)]} คาบ ${r.start % S.cfg.periods + 1} → ${S.cfg.days[Math.floor(r.to / S.cfg.periods)]} คาบ ${r.to % S.cfg.periods + 1}`, teachers: [...new Set(blk.flatMap(x => x.teachers).concat([r.ref]))], groups: [...new Set(blk.flatMap(x => x.groups))] }]);
      done(i, `อนุมัติแล้ว ย้ายคาบให้ ${r.name} · ตรวจผล ${S.current.v.passed}/${S.current.v.total} เงื่อนไข · แจ้งเตือนผู้เกี่ยวข้องแล้ว`);
    });
    box.querySelectorAll("[data-unav]").forEach(b => b.onclick = () => {
      const i = +b.dataset.unav, r = S.reqs[i];
      S.cfg.extraUnavailable = S.cfg.extraUnavailable || [];
      for (let p = r.p1; p <= r.p2; p++) S.cfg.extraUnavailable.push({ teacher_id: r.ref, day: S.cfg.days[r.day], period: p, reason: r.note || "แจ้งไม่สะดวก" });
      try { localStorage.setItem("tt_cfg", JSON.stringify(S.cfg)); } catch (e) { /* ignore */ }
      if ($("#cfg")) $("#cfg").value = JSON.stringify(S.cfg, null, 2);
      done(i, `อนุมัติแล้ว — กด "จัดตาราง" ใหม่เพื่อเลี่ยงเวลานี้ของ ${r.name}`);
    });
    box.querySelectorAll("[data-dismiss]").forEach(b => b.onclick = () => done(+b.dataset.dismiss, "ปิดคำขอแล้ว"));
    box.querySelectorAll("[data-approve]").forEach(b => b.onclick = () => {
      const i = +b.dataset.approve, r = S.reqs[i], usr = S.users.find(x => x.u === r.u), ref = ($("#rq-ref-" + i) || {}).value;
      if (!usr) return done(i, "ไม่พบบัญชีนี้แล้ว ปิดคำขอ");
      if (!ref) return toast("เลือกอาจารย์/กลุ่มที่ผูกกับบัญชีก่อน (ต้องนำเข้าข้อมูลก่อน)", "err");
      usr.ref = ref; usr.status = "active";
      done(i, `อนุมัติบัญชี ${r.u} แล้ว`);
    });
    box.querySelectorAll("[data-reject]").forEach(b => b.onclick = () => {
      const i = +b.dataset.reject, r = S.reqs[i];
      if (!confirmInline(b, `ปฏิเสธการสมัครของ ${r.u}?`)) return;
      S.users = S.users.filter(x => !(x.u === r.u && x.status === "pending"));
      done(i, `ปฏิเสธการสมัครของ ${r.u} แล้ว`);
    });
  }
  S.renderReqs = renderReqs;

  // ---------- จัดการผู้ใช้ (admin) ----------
  function refOptions(role) {
    if (role === "teacher") return S.data ? S.data.teachers.map(t => [t.id, `${t.id} ${t.name}`]) : [];
    if (role === "student") return S.data ? S.data.groups.map(g => [g.id, "กลุ่ม " + g.id]) : [];
    return [];
  }
  function fillRef() {
    const role = $("#nuRole").value, opts = refOptions(role);
    $("#nuRefWrap").hidden = role === "admin";
    $("#nuRef").innerHTML = opts.length ? opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")
      : `<option value="">— นำเข้าข้อมูลก่อน —</option>`;
  }
  $("#nuRole").onchange = fillRef;
  function refName(u) {
    if (u.role === "teacher") return tNameSafe(u.ref);
    if (u.role === "student") return "กลุ่ม " + u.ref;
    return "ทุกเมนู";
  }
  const tNameSafe = (id) => (S.data && S.data.teachers.find(t => t.id === id) || { name: id }).name;
  function renderUsers() { renderReqs(); renderUsersTable(); }
  // ---------- ยืนยันตัวตนด้วยรหัส admin ก่อนเปลี่ยนรหัสผ่าน ----------
  function askAdminPassword(reason) {
    return new Promise((resolve) => {
      const m = $("#authModal");
      $("#amReason").textContent = reason;
      $("#amPass").value = ""; $("#amPass").type = "password"; $("#amErr").textContent = "";
      m.querySelector(".eye").classList.remove("on");
      m.classList.add("show");
      setTimeout(() => $("#amPass").focus(), 50);
      const close = (ok) => { m.classList.remove("show"); $("#amOk").onclick = $("#amCancel").onclick = $("#amPass").onkeydown = null; resolve(ok); };
      const check = () => {
        if (S.user && S.user.hash === sha256(S.user.salt + $("#amPass").value)) return close(true);
        $("#amErr").textContent = "รหัสผ่านผู้ดูแลไม่ถูกต้อง";
        const box = m.querySelector(".modal"); box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
      };
      $("#amOk").onclick = check;
      $("#amCancel").onclick = () => close(false);
      $("#amPass").onkeydown = (e) => { if (e.key === "Enter") check(); if (e.key === "Escape") close(false); };
    });
  }
  S.askAdminPassword = askAdminPassword;
  function setPassword(u, pw) { u.salt = newSalt(); u.hash = sha256(u.salt + pw); u.pwAt = nowTH(); }

  let editIdx = -1;
  function renderUsersTable() {
    fillRef();
    const roleSel = (cur) => Object.entries(ROLE_TH).map(([v, n]) => `<option value="${v}" ${v === cur ? "selected" : ""}>${n}</option>`).join("");
    const refSel = (role, cur) => role === "admin" ? `<span class="muted">ทุกเมนู</span>` :
      `<select class="e-ref">${refOptions(role).map(([v, n]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(n)}</option>`).join("") || `<option value="${esc(cur)}">${esc(cur || "— นำเข้าข้อมูลก่อน —")}</option>`}</select>`;
    $("#userTable").innerHTML = `<tr><th>ชื่อผู้ใช้</th><th>ชื่อที่แสดง</th><th>บทบาท</th><th>สิทธิ์เห็นข้อมูล</th><th>รหัสผ่าน</th><th></th></tr>` +
      S.users.map((u, i) => i === editIdx ? `<tr class="editing">
        <td><input class="e-u" value="${esc(u.u)}"></td>
        <td><input class="e-name" value="${esc(u.name)}"></td>
        <td><select class="e-role" ${u.u === S.user?.u ? "disabled" : ""}>${roleSel(u.role)}</select></td>
        <td class="e-refcell">${refSel(u.role, u.ref)}</td>
        <td><span class="pwwrap sm"><input type="password" class="e-pw" id="e-pw" placeholder="เว้นว่าง = ไม่เปลี่ยน">${EYE.replace("%s", "e-pw")}</span></td>
        <td class="acts"><button class="small primary" data-save="${i}">บันทึก</button><button class="small ghost" data-cancel="1">ยกเลิก</button></td></tr>`
      : `<tr><td><b>${esc(u.u)}</b></td><td>${esc(u.name)}</td><td><span class="rbadge r-${u.role}">${ROLE_TH[u.role]}</span></td>
        <td>${esc(refName(u))}${u.status === "pending" ? ' <span class="rbadge r-pending">รออนุมัติ</span>' : ""}</td>
        <td><span class="pwmask" title="เก็บเป็น SHA-256 + salt จึงดูรหัสเดิมไม่ได้ เปลี่ยนเป็นรหัสใหม่ได้">🔒 ••••••</span><small class="muted pwat">${u.pwAt ? "ตั้งเมื่อ " + esc(u.pwAt) : "เข้ารหัสแล้ว"}</small></td>
        <td class="acts"><button class="small" data-edit="${i}">✏️ แก้ไข</button>
        <button class="small danger" data-del="${i}" ${u.u === S.user?.u ? "disabled" : ""}>ลบ</button></td></tr>`).join("");
    const T = $("#userTable");
    T.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
      const u = S.users[+b.dataset.del];
      if (!confirmInline(b, `ลบ ${u.u}?`)) return;
      S.users.splice(+b.dataset.del, 1); editIdx = -1; saveUsers(); renderUsers(); toast(`ลบผู้ใช้ ${u.u} แล้ว`, "ok");
    });
    T.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { editIdx = +b.dataset.edit; renderUsersTable(); T.querySelector(".e-u").focus(); });
    T.querySelectorAll("[data-cancel]").forEach(b => b.onclick = () => { editIdx = -1; renderUsersTable(); });
    const row = T.querySelector("tr.editing");
    if (row) {
      row.querySelector(".eye").onclick = () => { const inp = row.querySelector(".e-pw"); const s = inp.type === "password"; inp.type = s ? "text" : "password"; row.querySelector(".eye").classList.toggle("on", s); };
      row.querySelector(".e-role").onchange = (e) => { row.querySelector(".e-refcell").innerHTML = refSel(e.target.value, ""); };
      row.querySelectorAll("input").forEach(inp => inp.onkeydown = (e) => { if (e.key === "Enter") row.querySelector("[data-save]").click(); if (e.key === "Escape") { editIdx = -1; renderUsersTable(); } });
      row.querySelector("[data-save]").onclick = async () => {
        const i = editIdx, u = S.users[i];
        const nu = row.querySelector(".e-u").value.trim().toLowerCase(), name = row.querySelector(".e-name").value.trim();
        const role = row.querySelector(".e-role").value, refEl = row.querySelector(".e-ref"), ref = role === "admin" ? "" : (refEl ? refEl.value : "");
        const pw = row.querySelector(".e-pw").value;
        if (!/^[a-z0-9._-]{3,}$/.test(nu)) return toast("ชื่อผู้ใช้ต้องเป็น a-z 0-9 . _ - อย่างน้อย 3 ตัว", "err");
        if (S.users.some((x, j) => j !== i && x.u === nu)) return toast("มีชื่อผู้ใช้นี้แล้ว", "err");
        if (!name) return toast("กรอกชื่อที่แสดง", "err");
        if (role !== "admin" && !ref) return toast("เลือกอาจารย์/กลุ่มที่ผูกกับบัญชีก่อน", "err");
        if (pw && pw.length < 4) return toast("รหัสผ่านอย่างน้อย 4 ตัวอักษร", "err");
        if (u.role === "admin" && role !== "admin" && S.users.filter(x => x.role === "admin").length === 1) return toast("ต้องมีผู้ดูแลระบบอย่างน้อย 1 บัญชี", "err");
        if (pw && !(await askAdminPassword(`ยืนยันตัวตนเพื่อเปลี่ยนรหัสผ่านของ "${u.u}"`))) return toast("ยกเลิกการเปลี่ยนรหัสผ่าน", "err");
        const old = u.u, self = S.user && S.user.u === old;
        S.reqs.forEach(r => { if (r.u === old) r.u = nu; }); saveReqs();
        Object.assign(u, { u: nu, name, role, ref });
        if (pw) setPassword(u, pw);
        if (self) { try { sessionStorage.setItem("tt_session", S.sessFor(u)); } catch (e) { /* ignore */ } $("#userName").textContent = name; }
        editIdx = -1; saveUsers(); renderUsers();
        toast(`บันทึก ${nu} แล้ว${old !== nu ? ` (เปลี่ยนชื่อผู้ใช้จาก ${old})` : ""}${pw ? " · เปลี่ยนรหัสผ่านแล้ว" : ""}`, "ok");
      };
    }
    $("#userCount").textContent = `${S.users.length} บัญชี · ผู้ดูแล ${S.users.filter(u => u.role === "admin").length} · อาจารย์ ${S.users.filter(u => u.role === "teacher").length} · นักศึกษา ${S.users.filter(u => u.role === "student").length}`;
  }
  // ยืนยันด้วยการกดซ้ำ (ไม่ใช้ confirm() ของเบราว์เซอร์)
  function confirmInline(btn, msg) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = "1"; const old = btn.textContent; btn.textContent = "กดอีกครั้งเพื่อยืนยัน";
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; }, 2500);
    toast(msg + " กดปุ่มอีกครั้งเพื่อยืนยัน", "err");
    return false;
  }
  S.renderUsers = renderUsers;
  S.applyRole = applyRole;
  $("#nuAdd").onclick = () => {
    const u = $("#nuUser").value.trim().toLowerCase(), pw = $("#nuPass").value, role = $("#nuRole").value, ref = role === "admin" ? "" : $("#nuRef").value;
    if (!/^[a-z0-9._-]{3,}$/.test(u)) return toast("ชื่อผู้ใช้ต้องเป็น a-z 0-9 . _ - อย่างน้อย 3 ตัว", "err");
    if (pw.length < 4) return toast("รหัสผ่านอย่างน้อย 4 ตัวอักษร", "err");
    if (role !== "admin" && !ref) return toast("เลือกอาจารย์/กลุ่มที่ผูกกับบัญชีนี้ก่อน", "err");
    if (S.users.some(x => x.u === u)) return toast("มีชื่อผู้ใช้นี้แล้ว", "err");
    const name = $("#nuName").value.trim() || (role === "teacher" ? tNameSafe(ref) : role === "student" ? "นักศึกษากลุ่ม " + ref : u);
    S.users.push(makeUser(u, name, role, ref, pw)); saveUsers(); renderUsersTable();
    $("#nuUser").value = ""; $("#nuName").value = "";
    toast(`สร้างบัญชี ${u} (${ROLE_TH[role]}) แล้ว`, "ok");
  };
  $("#bulkTeacher").onclick = () => {
    if (!S.data) return toast("นำเข้าข้อมูลก่อน", "err");
    const pw = $("#nuPass").value || "1234"; let n = 0;
    S.data.teachers.forEach(t => { const u = t.id.toLowerCase(); if (!S.users.some(x => x.u === u)) { S.users.push(makeUser(u, t.name, "teacher", t.id, pw)); n++; } });
    saveUsers(); renderUsers(); toast(`สร้างบัญชีอาจารย์ ${n} บัญชี (ชื่อผู้ใช้ t01, t02, ... รหัส ${pw})`, "ok");
  };
  $("#bulkStudent").onclick = () => {
    if (!S.data) return toast("นำเข้าข้อมูลก่อน", "err");
    const pw = $("#nuPass").value || "1234"; let n = 0;
    S.data.groups.forEach(g => {
      const u = "g" + g.id.replace("/", "-");
      if (!S.users.some(x => x.u === u)) { S.users.push(makeUser(u, "นักศึกษากลุ่ม " + g.id, "student", g.id, pw)); n++; }
    });
    saveUsers(); renderUsers(); toast(`สร้างบัญชีนักศึกษา ${n} บัญชี (ชื่อผู้ใช้ g1-1, g1-2, ... รหัส ${pw})`, "ok");
  };
  $("#usersExport").onclick = () => download("users.json", new Blob([JSON.stringify(S.users, null, 2)], { type: "application/json" }));
  $("#usersImport").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const arr = JSON.parse(await f.text());
      if (!Array.isArray(arr) || !arr.every(x => x.u && x.role && x.salt && x.hash)) throw new Error("รูปแบบไฟล์ไม่ถูกต้อง");
      S.users = arr; saveUsers(); renderUsers(); toast(`นำเข้าผู้ใช้ ${arr.length} บัญชีแล้ว`, "ok");
    } catch (err) { toast("นำเข้าไม่ได้: " + err.message, "err"); }
  };
