/* app.js — หน้าจอระบบจัดตาราง */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = { cfg: null, sheets: null, draft: null, data: null, check: null, runs: [], current: null, baseline: null, cancel: false };

  // ---------- แท็บ ----------
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  function showTab(id) {
    if (S.user && S.user.role !== "admin" && id !== "view") id = "view";
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === id));
    document.querySelectorAll("section.tab").forEach(s => s.hidden = s.id !== id);
    if (id === "view") renderView();
    if (id === "report") renderReport();
    if (id === "teachers" && S.renderTeachers) S.renderTeachers();
    if (id === "changes" && S.renderChanges) S.renderChanges();
  }
  // เอฟเฟกต์คลื่นตอนกดปุ่ม
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button, .filebtn");
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height);
    const sp = document.createElement("span");
    sp.className = "ripple";
    sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(sp);
    setTimeout(() => sp.remove(), 600);
  });
  function markDone() {
    const done = { bench: !!S.benchDone, import: !!S.data, solve: !!S.current, check: !!(S.current && S.current.v.passed === S.current.v.total), view: !!S.current, report: !!S.current };
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("done", !!done[b.dataset.tab]));
  }
  function toast(msg, kind) {
    const t = $("#toast"); t.textContent = msg; t.className = "show " + (kind || "");
    clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 3500);
  }
  const tName = (id) => (S.data.teachers.find(t => t.id === id) || { name: id }).name;

  // ---------- ตั้งค่า ----------
  function loadCfg() {
    let saved = null;
    try { saved = localStorage.getItem("tt_cfg"); } catch (e) { /* ignore */ }
    // รวมค่าเริ่มต้นเข้าไปด้วย เพื่อให้ค่าใหม่ (เช่น maxGroupPerDay) โผล่ในหน้าตั้งค่าแม้เคยบันทึกค่าเก่าไว้
    S.cfg = Object.assign(JSON.parse(JSON.stringify(TT.DEFAULT_CONFIG)), saved ? JSON.parse(saved) : {});
    $("#cfg").value = JSON.stringify(S.cfg, null, 2);
  }
  $("#cfgApply").onclick = () => {
    try {
      S.cfg = S.cfgBase = JSON.parse($("#cfg").value);
      try { localStorage.setItem("tt_cfg", JSON.stringify(S.cfg)); } catch (e) { /* ignore */ }
      toast("บันทึกการตั้งค่าแล้ว", "ok");
      if (S.sheets) parseDraft();
    } catch (e) { toast("รูปแบบ JSON ผิด: " + e.message, "err"); }
  };
  $("#cfgReset").onclick = () => {
    try { localStorage.removeItem("tt_cfg"); } catch (e) { /* ignore */ }
    loadCfg(); S.cfgBase = S.cfg; toast("คืนค่าเริ่มต้นตามคำชี้แจงแล้ว", "ok");
    if (S.sheets) parseDraft();
  };

  // ---------- 1) นำเข้า ----------
  $("#file").onchange = (e) => loadFiles([...e.target.files]);
  const drop = $("#drop");
  ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => loadFiles([...e.dataTransfer.files]));

  // ---------- นำเข้าแบบหลายไฟล์ + จับคู่คอลัมน์ ----------
  async function loadFiles(files) {
    files = files.filter(Boolean);
    if (!files.length) return;
    const csv = files.some(f => /\.csv$/i.test(f.name));
    if (files.length === 1 && !csv) return loadFile(files[0]);
    if (files.some(f => /\.json$/i.test(f.name))) return toast("ไฟล์ JSON ให้นำเข้าทีละไฟล์", "err");
    try {
      const tables = [];
      for (const f of files) {
        if (/\.csv$/i.test(f.name)) tables.push({ name: f.name, rows: TT.Import.parseCSV(await f.text()) });
        else {
          if (typeof XLSX === "undefined") return toast("โหลดไลบรารีอ่าน Excel ไม่ได้ ตรวจอินเทอร์เน็ต", "err");
          const wb = XLSX.read(await f.arrayBuffer());
          wb.SheetNames.forEach(n => tables.push({ name: f.name + " › " + n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null }) }));
        }
      }
      const empty = TT.Import.prepare(tables).filter(t => !t.rows.length).map(t => t.name);
      if (empty.length === tables.length) return toast("ไฟล์ว่างหรือมีแต่หัวตาราง ไม่มีข้อมูลให้นำเข้า: " + empty.join(", "), "err");
      if (empty.length) toast("ไฟล์ที่ไม่มีข้อมูล (ข้ามไป): " + empty.join(", "), "err");
      $("#fileName").textContent = `${files.length} ไฟล์ (${tables.length} ตาราง): ${files.map(f => f.name).join(", ")}`;
      openMapper(tables);
    } catch (err) { toast("อ่านไฟล์ไม่ได้: " + err.message, "err"); }
  }
  function openMapper(tables) {
    const IM = TT.Import;
    let mem = null;
    try { mem = JSON.parse(localStorage.getItem("tt_colmap") || "null"); } catch (e) { /* ignore */ }
    S.map = { P: IM.prepare(tables) };
    S.map.m = IM.guessMapping(S.map.P, mem);
    $("#preview").hidden = true;
    $("#mapBox").hidden = false;
    renderMapper();
    $("#mapBox").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function renderMapper() {
    const IM = TT.Import, { P, m } = S.map;
    $("#mapGrid").innerHTML = Object.entries(IM.SCHEMA).map(([k, def]) => {
      const cur = m[k], src = cur.source >= 0 ? P[cur.source] : null;
      const opts = `<option value="-1">— ไม่มี —</option>` + P.map((t, i) => `<option value="${i}" ${i === cur.source ? "selected" : ""}>${esc(t.name)}</option>`).join("");
      const fields = src ? Object.entries(def.fields).map(([f, fd]) => `<label>${esc(fd.label)}${fd.req ? " *" : ""}
          <select data-k="${k}" data-f="${f}"><option value="">—</option>${src.headers.map((h, i) => `<option value="${i}" ${cur.cols[f] === i ? "selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`).join("") : "";
      const sample = src ? `<small class="muted">ตัวอย่าง: ${esc(src.headers.join(" | "))} → ${esc((src.rows[0] || []).join(" | "))} (${src.rows.length} แถว)</small>` : "";
      return `<div class="mapcard ${src ? "" : "empty"}"><b>${esc(def.label)}</b>${cur.byContent ? ' <span class="tag">ดูจากเนื้อหา</span>' : ""}
        <label>มาจากไฟล์ <select data-src="${k}">${opts}</select></label>${fields}${sample}</div>`;
    }).join("");
    $("#mapGrid").querySelectorAll("select[data-src]").forEach(s => s.onchange = () => {
      const i = +s.value, k = s.dataset.src;
      m[k] = { source: i, cols: i >= 0 ? IM.mapColumns(P[i], k) : {} };
      renderMapper();
    });
    $("#mapGrid").querySelectorAll("select[data-f]").forEach(s => s.onchange = () => {
      const c = m[s.dataset.k].cols;
      if (s.value === "") delete c[s.dataset.f]; else c[s.dataset.f] = +s.value;
      renderMapIssues();
    });
    renderMapIssues();
  }
  function renderMapIssues() {
    const iss = TT.Import.checkMapping(S.map.P, S.map.m);
    $("#mapIssues").innerHTML = iss.length ? iss.map(i => `<li class="${i.level}">⛔ ${esc(i.msg)}<br><small>วิธีแก้: ${esc(i.fix)}</small></li>`).join("")
      : `<li class="ok">✅ จับคู่ครบ พร้อมสร้างชุดข้อมูล</li>`;
    $("#mapApply").disabled = iss.length > 0;
  }
  $("#mapApply").onclick = () => {
    const IM = TT.Import, { P, m } = S.map;
    const list = (s) => s.split(",").map(x => x.trim()).filter(Boolean);
    const base = JSON.parse(JSON.stringify(S.cfgBase || S.cfg));
    base.combinePrefixes = list($("#mapCombine").value);
    base.fixedRooms = list($("#mapFixed").value).map(x => { const [kw, room] = x.split("="); return { kw: (kw || "").trim(), room: (room || "").trim() }; }).filter(x => x.kw && x.room);
    base.managerRoles = list($("#mapMgr").value);
    const ds = IM.buildDataset(P, m, base);
    try { localStorage.setItem("tt_colmap", JSON.stringify(IM.rememberable(P, m))); } catch (e) { /* ignore */ }
    S.cfgBase = S.cfgBase || S.cfg;
    S.cfg = ds.cfg; S.scale = 1;
    S.sheets = { dataset: ds.data };
    S.draft = ds.data;
    $("#cfg").value = JSON.stringify(S.cfg, null, 2);
    $("#mapBox").hidden = true;
    parseDraft(true);
    toast(`สร้างชุดข้อมูลแล้ว: ${ds.data.sections.length} ตอนเรียน ${ds.data.groups.length} กลุ่ม — ตรวจข้อมูลด้านล่าง`, "ok");
  };

  async function loadFile(f) {
    if (!f) return;
    $("#mapBox").hidden = true;
    if (/\.json$/i.test(f.name)) {
      try {
        const ds = JSON.parse(await f.text());
        if (ds.type !== "timetable-dataset" || !ds.data || !ds.cfg) throw new Error("ไม่ใช่ไฟล์ชุดข้อมูลของระบบนี้");
        S.cfgBase = S.cfgBase || S.cfg;
        S.cfg = ds.cfg; S.scale = 1;
        S.sheets = { dataset: ds.data };
        S.draft = JSON.parse(JSON.stringify(ds.data)); S.draft.warnings = [];
        $("#fileName").textContent = `${f.name} — ชุดข้อมูล JSON (${ds.data.sections.length} ตอนเรียน, ${ds.data.groups.length} กลุ่ม)`;
        parseDraft(true);
        toast("อ่านชุดข้อมูล JSON สำเร็จ ตรวจข้อมูลด้านล่าง", "ok");
      } catch (err) { toast("อ่านไฟล์ JSON ไม่ได้: " + err.message, "err"); }
      return;
    }
    if (typeof XLSX === "undefined") { toast("โหลดไลบรารีอ่าน Excel ไม่ได้ ตรวจอินเทอร์เน็ต", "err"); return; }
    try {
      const wb = XLSX.read(await f.arrayBuffer());
      const tables = wb.SheetNames.map(n => ({ name: f.name + " › " + n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null }) }));
      if (TT.Import.looksRelational(tables)) { $("#fileName").textContent = `${f.name} — ${wb.SheetNames.length} ชีต (ชุดตารางหลายตาราง)`; return openMapper(tables); }
      S.sheets = wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, blankrows: true }) }));
      $("#fileName").textContent = `${f.name} — ${wb.SheetNames.length} ชีต (${wb.SheetNames.join(", ")})`;
      parseDraft();
      toast("อ่านไฟล์สำเร็จ ตรวจข้อมูลด้านล่าง", "ok");
      S.scale = 1;
    } catch (err) { toast("อ่านไฟล์ไม่ได้: " + err.message, "err"); }
  }

  function parseDraft(keep) {
    if (!keep) {
      if (S.sheets && S.sheets.dataset) { S.draft = JSON.parse(JSON.stringify(S.sheets.dataset)); S.draft.warnings = []; }
      else { if (S.cfgBase) { S.cfg = S.cfgBase; } S.scale = 1; S.draft = TT.parseWorkbook(S.sheets, S.cfg); }
    }
    const chk = TT.inputCheck(S.draft, S.cfg);
    const d = S.draft;
    $("#preview").hidden = false;
    $("#sumCards").innerHTML = [
      ["ผู้สอน", d.teachers.length], ["กลุ่มที่ต้องจัดตาราง", d.groups.filter(g => chk.groupHours[g.id]).length],
      ["กลุ่มฝึกสอน (ไม่จัดตาราง)", d.groups.filter(g => S.cfg.noScheduleYears.includes(g.year)).length],
      ["รายวิชา", d.subjects.length], ["ตอนเรียน", d.sections.length],
      ["ช่องเวลาที่จัดได้/สัปดาห์", chk.freeSlots]
    ].map(([k, v]) => `<div class="card"><b>${v}</b><span>${k}</span></div>`).join("");
    renderIssues(chk, "#issues");
    $("#gh").innerHTML = "<tr><th>กลุ่ม</th><th>คาบที่ต้องเรียน</th><th>ช่องว่าง</th></tr>" +
      Object.entries(chk.groupHours).map(([g, h]) => `<tr><td>${g}</td><td>${h}</td><td>${chk.freeSlots}</td></tr>`).join("");
    renderSections();
    $("#saveData").disabled = !chk.ok;
    if (S.renderUsers && S.isAdmin()) S.renderUsers();
  }
  S.parseDraft = parseDraft;
  $("#dsExport").onclick = () => {
    const d = S.data || S.draft;
    if (!d) return toast("ยังไม่มีข้อมูลให้ส่งออก", "err");
    const ds = { type: "timetable-dataset", version: 1, created: new Date().toISOString(), cfg: S.cfg,
      data: { teachers: d.teachers, groups: d.groups, subjects: d.subjects, sections: d.sections } };
    download("ชุดข้อมูลตารางเรียน.json", new Blob([JSON.stringify(ds)], { type: "application/json" }));
  };
  function renderIssues(chk, sel) {
    const icon = { error: "⛔", warn: "⚠️", info: "ℹ️" };
    $(sel).innerHTML = chk.issues.length ? chk.issues.map(i =>
      `<li class="${i.level}">${icon[i.level]} ${esc(i.msg)}${i.fix ? `<br><small>วิธีแก้: ${esc(i.fix)}</small>` : ""}</li>`).join("")
      : `<li class="ok">✅ ข้อมูลพร้อมจัดตาราง ไม่พบปัญหา</li>`;
  }
  const kindTH = { theory: "ทฤษฎี", computer: "ห้องคอม", sport: "ทักษะกีฬา", combined: "เรียนรวมทั้งชั้นปี", elective: "วิชาเลือก" };
  function renderSections() {
    const q = ($("#secSearch").value || "").trim();
    const d = S.draft, tn = Object.fromEntries(d.teachers.map(t => [t.id, t.name]));
    const rows = d.sections.filter(s => !q || [s.subject, s.name, s.groups.join(","), s.teachers.map(t => tn[t]).join(",")].join(" ").includes(q));
    $("#secTable").innerHTML = "<tr><th>ตอน</th><th>รหัส</th><th>วิชา</th><th>กลุ่ม</th><th>ผู้สอน</th><th>ห้อง/สนาม</th><th>คาบ</th><th>ประเภท</th></tr>" +
      rows.map(s => `<tr><td>${s.id}</td><td>${esc(s.subject)}</td><td>${esc(s.name)}</td><td>${s.groups.join(", ")}</td>
        <td>${s.teachers.map(t => esc(tn[t])).join("<br>")}</td>
        <td>${esc([...s.rooms, s.anyTheory ? "ห้องทฤษฎีที่ว่าง" : "", s.anyComputer ? "ห้องคอมที่ว่าง" : ""].filter(Boolean).join(" + "))}</td>
        <td>${s.hours}</td><td><span class="tag k-${s.kind}">${kindTH[s.kind]}${s.set ? " " + s.set : ""}</span></td></tr>`).join("");
  }
  $("#secSearch").oninput = renderSections;
  $("#saveData").onclick = () => {
    S.data = S.draft; if (S.applyOverrides) S.applyOverrides(S.data); S.check = TT.inputCheck(S.data, S.cfg);
    S.runs = []; S.current = null; S.baseline = null;
    renderIssues(S.check, "#issues2");
    $("#runBtn").disabled = false;
    $("#vEntity").innerHTML = "";
    if (S.restoreSaved()) {
      renderCompare(); renderRuns(); renderValidation(); markDone();
      toast("กู้คืนตารางที่บันทึกไว้ (รวมการย้ายด้วยมือ) แล้ว", "ok");
      showTab("view");
      return;
    }
    toast("บันทึกข้อมูลแล้ว ไปขั้นจัดตาราง", "ok");
    markDone();
    showTab("solve");
  };

  // ---------- 2) จัดตาราง ----------
  $("#randSeed").onclick = () => $("#seed").value = Math.floor(Math.random() * 100000);
  $("#cancelBtn").onclick = () => { S.cancel = true; };
  $("#runBtn").onclick = async () => {
    if (!S.data) { toast("ยังไม่ได้นำเข้าข้อมูล", "err"); return; }
    const seed0 = parseInt($("#seed").value, 10) || 0, rounds = Math.max(1, parseInt($("#rounds").value, 10) || 1);
    S.cancel = false;
    $("#runBtn").disabled = true; $("#runBtn").classList.add("loading"); $("#cancelBtn").disabled = false;
    const bar = $("#bar"), status = $("#status");
    const t0 = performance.now();
    status.textContent = "กำลังคำนวณวิธีพื้นฐาน (baseline)...";
    await new Promise(r => setTimeout(r, 20));
    const tb = performance.now();
    const base = TT.solveBaseline(S.data, S.cfg);
    base.ms = performance.now() - tb;
    base.v = TT.validate(S.data, S.cfg, base.rows);
    S.baseline = base;
    let best = null;
    for (let i = 0; i < rounds; i++) {
      if (S.cancel) break;
      const r = TT.solveOnce(S.data, S.cfg, seed0 + i);
      if (!best || r.unplacedHours < best.unplacedHours || (r.unplacedHours === best.unplacedHours && r.penalty < best.penalty)) best = r;
      bar.style.width = ((i + 1) / rounds * 100) + "%";
      status.textContent = `รอบ ${i + 1}/${rounds} (seed ${seed0 + i}) — ดีที่สุด: ขาด ${best.unplacedHours} คาบ, โทษ ${best.penalty}`;
      if (i % 3 === 2) await new Promise(r => setTimeout(r, 0));
    }
    $("#runBtn").disabled = false; $("#runBtn").classList.remove("loading"); $("#cancelBtn").disabled = true;
    if (!best) { status.textContent = "ยกเลิกแล้ว"; return; }
    best.ms = performance.now() - t0;
    best.v = TT.validate(S.data, S.cfg, best.rows);
    best.rounds = rounds; best.seed0 = seed0; best.cancelled = S.cancel;
    best.at = new Date().toLocaleTimeString("th-TH");
    S.runs.unshift(best); S.current = best; S.persist();
    status.textContent = (S.cancel ? "ยกเลิกระหว่างทาง ใช้ผลที่ดีที่สุดที่ได้ " : "เสร็จแล้ว ") +
      `seed ${best.seed}: ผ่าน ${best.v.passed}/${best.v.total} เงื่อนไข, ชน ${best.v.conflicts}, ขาด ${best.unplacedHours} คาบ`;
    renderCompare(); renderRuns(); renderValidation(); markDone();
    if (best.v.passed === best.v.total && S.celebrate) S.celebrate();
    toast(best.v.passed === best.v.total ? "จัดตารางสำเร็จ ผ่านทุกเงื่อนไข" : "จัดได้บางส่วน ดูรายละเอียดที่หน้าตรวจผล", best.v.passed === best.v.total ? "ok" : "err");
  };
  function renderCompare() {
    const b = S.baseline, a = S.current;
    if (!b || !a) return;
    const row = (k, x, y, better) => `<tr><td>${k}</td><td>${x}</td><td class="${better ? "good" : ""}">${y}</td></tr>`;
    const lb = TT.loadBalance(S.data, S.cfg, b.rows), la = TT.loadBalance(S.data, S.cfg, a.rows);
    $("#compare").innerHTML = `<tr><th>ตัวชี้วัด</th><th>วิธีพื้นฐาน<br><small>ลำดับตามไฟล์ วางช่องแรกที่ว่าง</small></th><th>ระบบ AI<br><small>Heuristic + seed + ซ่อม + ปรับปรุงการกระจายภาระ</small></th></tr>` +
      row("คาบที่จัดไม่ลง", b.unplacedHours, a.unplacedHours, a.unplacedHours < b.unplacedHours) +
      row("ตอนเรียนที่ได้คาบไม่ครบ", b.v.missing, a.v.missing, a.v.missing < b.v.missing) +
      row("จุดที่ขัดแย้ง", b.v.conflicts, a.v.conflicts, a.v.conflicts <= b.v.conflicts) +
      row("เงื่อนไขที่ผ่าน", `${b.v.passed}/${b.v.total}`, `${a.v.passed}/${a.v.total}`, a.v.passed > b.v.passed) +
      row("คาบสูงสุดต่อวันของกลุ่มเรียน", lb.maxGroupDay, la.maxGroupDay, la.maxGroupDay < lb.maxGroupDay) +
      row(`วันที่กลุ่มเรียนเกิน ${la.maxGroupPerDay} คาบ`, lb.groupDaysOver, la.groupDaysOver, la.groupDaysOver < lb.groupDaysOver) +
      row("คาบสูงสุดต่อวันของผู้สอน", lb.maxTeacherDay, la.maxTeacherDay, la.maxTeacherDay < lb.maxTeacherDay) +
      row(`วันที่ผู้สอนสอนเกิน ${la.maxTeacherPerDay} คาบ`, lb.teacherDaysOver, la.teacherDaysOver, la.teacherDaysOver < lb.teacherDaysOver) +
      row("คะแนนโทษ (กระจายภาระ ยิ่งน้อยยิ่งดี)", "-", a.penalty, true) +
      row("เวลา (ms)", b.ms.toFixed(0), `${a.ms.toFixed(0)} (${a.rounds} รอบ)`, false);
    $("#logBox").textContent = [`seed ที่ได้ผลดีที่สุด: ${a.seed}`, `greedy รอบแรกค้าง ${a.greedyUnplaced} รายการ → ซ่อม ${a.log.length} ครั้ง`,
      `วิชาทฤษฎีที่ถูกแบ่งช่วง: ${a.splits}`, ...a.log.slice(0, 30), ...(a.unplaced.length ? ["ยังจัดไม่ลง:", ...a.unplaced.map(u => " - " + u.label)] : [])].join("\n");
  }
  function renderRuns() {
    $("#runs").innerHTML = "<tr><th>เวลา</th><th>seed เริ่ม</th><th>รอบ</th><th>seed ที่ดีสุด</th><th>ผ่าน</th><th>ขาด</th><th>โทษ</th><th></th></tr>" +
      S.runs.map((r, i) => `<tr class="${r === S.current ? "sel" : ""}"><td>${r.at}</td><td>${r.seed0}</td><td>${r.rounds}</td><td>${r.seed}</td>
        <td>${r.v.passed}/${r.v.total}</td><td>${r.unplacedHours}</td><td>${r.penalty}</td>
        <td><button data-i="${i}" class="small">ใช้ผลนี้</button></td></tr>`).join("");
    $("#runs").querySelectorAll("button").forEach(b => b.onclick = () => { S.current = S.runs[+b.dataset.i]; S.persist(); renderCompare(); renderRuns(); renderValidation(); toast("เลือกผลรอบนี้แล้ว", "ok"); });
  }

  // ---------- 3) ตรวจผล ----------
  function renderValidation() {
    const v = S.current && S.current.v;
    if (!v) return;
    $("#vSummary").innerHTML = `<div class="card ${v.passed === v.total ? "okc" : "errc"}"><b>${v.passed}/${v.total}</b><span>เงื่อนไขที่ผ่าน</span></div>
      <div class="card"><b>${v.conflicts}</b><span>จุดขัดแย้ง</span></div><div class="card"><b>${v.missing}</b><span>ตอนเรียนคาบไม่ครบ</span></div>
      <div class="card"><b>${S.current.rows.length}</b><span>คาบ×ตอนเรียนที่จัดได้</span></div>`;
    $("#vList").innerHTML = v.checks.map(c => `<li class="${c.pass ? "ok" : "error"}">${c.pass ? "✅" : "❌"} ${esc(c.name)}
      ${c.pass ? "" : `<b>(${c.count})</b><ul>${c.items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`}</li>`).join("");
  }

  // ---------- 4) ดูตาราง ----------
  $("#vType").onchange = () => { fillEntities(); renderView(); };
  $("#vEntity").onchange = renderView;
  $("#vSearch").oninput = () => { fillEntities(); renderView(); };
  function entities() {
    const t = $("#vType").value, d = S.data;
    if (t === "group") return S.roleFilter(t, d.groups.map(g => [g.id, "กลุ่ม " + g.id + (S.cfg.noScheduleYears.includes(g.year) ? " (ฝึกสอนในสถานศึกษา)" : " (ห้อง " + g.home + ")")]));
    if (t === "teacher") return S.roleFilter(t, d.teachers.map(x => [x.id, x.name + (x.role === "Manager" ? " (ผู้บริหาร)" : "")]));
    if (S.user && S.user.role !== "admin") return [];
    const used = new Set(S.current ? S.current.rows.flatMap(r => r.rooms) : []);
    const all = [...S.cfg.theoryRooms, ...S.cfg.computerRooms.map(r => r.id), ...S.cfg.facilities.map(f => f.id)];
    return all.map(r => { const f = S.cfg.facilities.find(x => x.id === r); return [r, (f ? f.name : "ห้อง " + r) + (used.has(r) ? "" : " (ว่าง)")]; });
  }
  function fillEntities() {
    if (!S.data) return;
    const q = $("#vSearch").value.trim(), cur = $("#vEntity").value;
    const list = entities().filter(([, n]) => !q || n.includes(q));
    $("#vEntity").innerHTML = list.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join("");
    if (list.some(([id]) => id === cur)) $("#vEntity").value = cur;
  }
  function filterRows(type, id) {
    return S.current.rows.filter(r => type === "group" ? r.groups.includes(id) : type === "teacher" ? r.teachers.includes(id) : r.rooms.includes(id));
  }
  function cellText(type, rs) {
    if (!rs.length) return "";
    const set = rs[0].set;
    if (set && type === "group") return `<b>วิชาเลือก (${new Set(rs.map(r => r.section)).size} วิชา)</b><small>${esc([...new Set(rs.map(r => r.name))].join(" / "))}</small>`;
    const r = rs[0];
    const parts = [`<b>${esc(r.subject)}</b>`, `<span>${esc(r.name)}</span>`];
    if (type !== "teacher") parts.push(`<small>${esc(r.teachers.map(tName).join(", "))}</small>`);
    if (type !== "group") parts.push(`<small>กลุ่ม ${esc(r.groups.join(", "))}</small>`);
    if (type !== "room") parts.push(`<small>📍 ${esc(r.rooms.join(" + "))}</small>`);
    return parts.join("");
  }
  // ปีที่ฝึกสอนทั้งภาค / ครูที่รับผิดชอบวิชาฝึกแต่ไม่มีคาบ
  function fieldNote(type, id) {
    const subs = S.data.subjects.filter(s => s.hours === 0 && S.cfg.noScheduleYears.includes(s.year));
    let list = [];
    if (type === "group") { const g = S.data.groups.find(x => x.id === id); if (g && S.cfg.noScheduleYears.includes(g.year)) list = subs.filter(s => s.year === g.year); }
    if (type === "teacher") list = subs.filter(s => s.teachers.includes(id));
    if (!list.length) return "";
    return `<div class="fieldnote"><span>🏫</span><div><b>${type === "group" ? "ฝึกปฏิบัติการสอนในสถานศึกษาตลอดภาคเรียน — ไม่มีตารางเรียนในมหาวิทยาลัย" : "รับผิดชอบรายวิชาฝึกสอน (ไม่มีคาบสอน)"}</b>
      ${list.map(s => `<p>${esc(s.code)} ${esc(s.name)} ${esc(s.credit)} · ผู้รับผิดชอบ: ${esc(s.teachers.map(tName).join(", "))}</p>`).join("")}</div></div>`;
  }
  function gridHTML(type, id) {
    const tm = TT.timeModel(S.data, S.cfg), P = tm.P;
    const note = fieldNote(type, id);
    if (note && type === "group") return note;
    const rows = filterRows(type, id);
    const bySlot = {};
    rows.forEach(r => (bySlot[r.slot] = bySlot[r.slot] || []).push(r));
    const keyOf = (rs) => rs && rs.length ? (rs[0].set || rs[0].section) : null;
    let h = `<table class="grid"><tr><th>วัน / คาบ</th>`;
    for (let p = 1; p <= P; p++) h += `<th>${p}<br><small>${String(S.cfg.startHour + p - 1).padStart(2, "0")}:00-${String(S.cfg.startHour + p).padStart(2, "0")}:00</small></th>`;
    h += "</tr>";
    S.cfg.days.forEach((day, d) => {
      h += `<tr><th>${day}</th>`;
      for (let p = 1; p <= P;) {
        const s = d * P + p - 1;
        if (tm.locked[s] !== undefined) { h += `<td class="locked" data-slot="${s}">${esc(tm.locked[s])}</td>`; p++; continue; }
        const rs = bySlot[s];
        if (!rs) {
          const un = type === "teacher" && tm.unav[id] && tm.unav[id].has(s);
          h += `<td class="${un ? "unav" : ""}" data-slot="${s}">${un ? "ประชุม" : ""}</td>`; p++; continue;
        }
        let span = 1;
        while (p + span <= P && keyOf(bySlot[s + span]) === keyOf(rs) && tm.locked[s + span] === undefined) span++;
        h += `<td colspan="${span}" class="cell k-${rs[0].kind}" data-slot="${s}" data-len="${span}" data-key="${esc(keyOf(rs))}">${cellText(type, rs)}</td>`;
        p += span;
      }
      h += "</tr>";
    });
    return note + h + "</table>";
  }
  function renderView() {
    if (!S.current) { $("#gridBox").innerHTML = `<p class='muted'>${S.isAdmin() ? "ยังไม่มีผลการจัดตาราง" : "ยังไม่มีตาราง รอผู้ดูแลระบบจัดตารางก่อน"}</p>`; return; }
    if (S.user && S.user.role !== "admin") { $("#vType").value = S.user.role === "teacher" ? "teacher" : "group"; fillEntities(); }
    if (!$("#vEntity").options.length) fillEntities();
    const type = $("#vType").value, id = $("#vEntity").value;
    if (!id) return;
    const opt = $("#vEntity").selectedOptions[0];
    $("#gridTitle").textContent = `ตาราง${{ group: "เรียน", teacher: "สอน", room: "การใช้พื้นที่" }[type]}: ${opt ? opt.textContent : id}`;
    $("#gridBox").innerHTML = gridHTML(type, id);
    if (S.isAdmin()) S.attachDnD();
    if (S.afterView) S.afterView();
    S.renderMine();
    $("#printWho").textContent = $("#gridTitle").textContent;
    $("#printInfo").textContent = `seed ${S.current.seed} · ผ่าน ${S.current.v.passed}/${S.current.v.total} เงื่อนไข · พิมพ์ ${new Date().toLocaleString("th-TH")}`;
  }
  $("#printBtn").onclick = () => window.print();

  // ---------- ส่งออก ----------
  function download(name, blob) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const csvLine = (a) => a.map(x => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",");
  $("#csvBtn").onclick = () => {
    if (!S.current) return toast("ยังไม่มีผล", "err");
    const lines = [csvLine(["day", "period", "start", "end", "section_id", "subject_id", "subject_name", "kind", "elective_set", "group_ids", "teacher_ids", "teacher_names", "room_ids"])];
    const mine = (r) => !S.user || S.user.role === "admin" || (S.user.role === "teacher" ? r.teachers.includes(S.user.ref) : r.groups.includes(S.user.ref));
    S.current.rows.filter(mine).forEach(r => lines.push(csvLine([r.day, r.period, `${String(S.cfg.startHour + r.period - 1).padStart(2, "0")}:00`, `${String(S.cfg.startHour + r.period).padStart(2, "0")}:00`,
      r.section, r.subject, r.name, r.kind, r.set, r.groups.join(";"), r.teachers.join(";"), r.teachers.map(tName).join(";"), r.rooms.join(";")])));
    download(`timetable_seed${S.current.seed}.csv`, new Blob(["﻿" + lines.join("\n")], { type: "text/csv" }));
  };
  $("#xlsxBtn").onclick = () => {
    if (!S.current) return toast("ยังไม่มีผล", "err");
    const tm = TT.timeModel(S.data, S.cfg), P = tm.P, wb = XLSX.utils.book_new();
    const plain = (type, rs) => {
      if (!rs || !rs.length) return "";
      if (rs[0].set && type === "group") return "วิชาเลือก: " + [...new Set(rs.map(r => r.name))].join(" / ");
      const r = rs[0];
      return [r.subject + " " + r.name, type !== "teacher" ? r.teachers.map(tName).join(", ") : "", type !== "group" ? "กลุ่ม " + r.groups.join(",") : "", type !== "room" ? r.rooms.join("+") : ""].filter(Boolean).join("\n");
    };
    const addGrid = (sheetName, type, id) => {
      const rows = filterRows(type, id), bySlot = {};
      rows.forEach(r => (bySlot[r.slot] = bySlot[r.slot] || []).push(r));
      const aoa = [["วัน/คาบ", ...Array.from({ length: P }, (_, i) => `${i + 1} (${S.cfg.startHour + i}:00)`)]];
      S.cfg.days.forEach((day, d) => aoa.push([day, ...Array.from({ length: P }, (_, i) => { const s = d * P + i; return tm.locked[s] !== undefined ? tm.locked[s] : plain(type, bySlot[s]); })]));
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = [{ wch: 10 }, ...Array(P).fill({ wch: 26 })];
      XLSX.utils.book_append_sheet(wb, ws, sheetName.replace(/[\\/?*[\]:]/g, "-").slice(0, 31));
    };
    if (S.user && S.user.role !== "admin") {
      addGrid(S.user.role === "teacher" ? "ตารางสอน " + tName(S.user.ref) : "ตารางเรียน กลุ่ม " + S.user.ref, S.user.role === "teacher" ? "teacher" : "group", S.user.ref);
      XLSX.writeFile(wb, `ตาราง_${S.user.u}.xlsx`); return;
    }
    S.data.groups.filter(g => S.check.groupHours[g.id]).forEach(g => addGrid("กลุ่ม " + g.id, "group", g.id));
    S.data.teachers.forEach(t => addGrid(t.id + " " + t.name, "teacher", t.id));
    const used = [...new Set(S.current.rows.flatMap(r => r.rooms))];
    used.forEach(r => addGrid("ห้อง " + r, "room", r));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(S.current.rows.map(r => ({ day: r.day, period: r.period, section: r.section, subject: r.subject, name: r.name, groups: r.groups.join(";"), teachers: r.teachers.map(tName).join(";"), rooms: r.rooms.join(";") }))), "ข้อมูลดิบ");
    XLSX.writeFile(wb, `timetable_seed${S.current.seed}.xlsx`);
  };

  // ---------- 5) รายงาน ----------
  function renderReport() {
    if (!S.current) { $("#reportBox").innerHTML = "<p class='muted'>ยังไม่มีผลการจัดตาราง</p>"; return; }
    const st = TT.stats(S.data, S.cfg, S.current.rows);
    const tl = S.data.teachers.map(t => [t, st.teacherLoad[t.id] || 0]).sort((a, b) => b[1] - a[1]);
    const maxT = Math.max(...tl.map(x => x[1]), 1);
    const rooms = Object.entries(st.roomUse).sort((a, b) => b[1] - a[1]);
    const totalUse = rooms.reduce((a, [, v]) => a + v, 0);
    $("#reportBox").innerHTML = `
      <div class="cards"><div class="card"><b>${tl.reduce((a, x) => a + x[1], 0)}</b><span>ชั่วโมงสอนรวม/สัปดาห์</span></div>
      <div class="card"><b>${(tl.reduce((a, x) => a + x[1], 0) / tl.filter(x => x[1]).length).toFixed(1)}</b><span>ภาระสอนเฉลี่ย (คาบ/คน)</span></div>
      <div class="card"><b>${rooms.length}</b><span>ห้อง/สนามที่ใช้</span></div>
      <div class="card"><b>${(totalUse / (rooms.length * st.freeSlots) * 100).toFixed(0)}%</b><span>อัตราใช้ห้องเฉลี่ย (เฉพาะที่ใช้)</span></div></div>
      <h3>การกระจายคาบเรียนรายวันของกลุ่มเรียน (เพดาน ${st.maxGroupPerDay} คาบ/วัน)</h3>
      <table class="list"><tr><th>กลุ่ม</th>${S.cfg.days.map(d => `<th>${esc(d)}</th>`).join("")}<th>สูงสุด</th></tr>${Object.keys(st.groupDays).sort().map(g =>
        `<tr><td>${esc(g)}</td>${st.groupDays[g].map(n => `<td class="${n > st.maxGroupPerDay ? "bad" : ""}">${n}</td>`).join("")}<td>${Math.max(...st.groupDays[g])}</td></tr>`).join("")}</table>
      <h3>ภาระสอนของผู้สอน (นับวิชาสอนร่วมให้ทุกคน)</h3>
      <table class="list"><tr><th>ผู้สอน</th><th>บทบาท</th><th>คาบ/สัปดาห์</th><th></th></tr>${tl.map(([t, n]) =>
        `<tr><td>${esc(t.name)}</td><td>${t.role === "Manager" ? "ผู้บริหาร" : "อาจารย์"}</td><td>${n}</td><td><div class="hbar" style="width:${n / maxT * 100}%"></div></td></tr>`).join("")}</table>
      <h3>อัตราการใช้ห้องและสนาม (จาก ${st.freeSlots} ช่องที่จัดได้)</h3>
      <table class="list"><tr><th>ห้อง/สนาม</th><th>คาบที่ใช้</th><th>อัตราใช้</th><th></th></tr>${rooms.map(([r, n]) =>
        `<tr><td>${esc(r)}</td><td>${n}</td><td>${(n / st.freeSlots * 100).toFixed(0)}%</td><td><div class="hbar" style="width:${n / st.freeSlots * 100}%"></div></td></tr>`).join("")}</table>`;
    if (S.afterReport) S.afterReport();
  }

/*FEATURES*/
/*AUTH*/
  // ---------- ไฟล์แม่แบบ ----------
  $("#tplBtn").onclick = () => {
    if (typeof XLSX === "undefined") return toast("โหลดไลบรารีอ่าน Excel ไม่ได้ ตรวจอินเทอร์เน็ต", "err");
    const wb = XLSX.utils.book_new();
    Object.keys(S.cfg.groups).forEach(y => {
      const aoa = [[`คณะ...  ชั้นปีที่ ${y}`], ["ที่", "รหัสวิชา", "ชื่อรายวิชา", "หน่วยกิต", "กลุ่มวิชา", "อาจารย์ผู้สอน", "", "หมายเหตุ (* = ผู้บริหาร)"],
        [1, "", "", "3(2-2-5)", "", "", "", ""], ["", "", "", "", "", "(ผู้สอนร่วม ใส่แถวถัดไป)", "", ""], ["รวม"]];
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = [{ wch: 5 }, { wch: 12 }, { wch: 40 }, { wch: 12 }, { wch: 26 }, { wch: 30 }, { wch: 4 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, ws, "ชั้นปีที่" + y);
    });
    XLSX.writeFile(wb, "แม่แบบรายวิชา.xlsx");
  };

  // ---------- เริ่มต้น ----------
  loadCfg();
  showTab("import");
  const params = new URLSearchParams(location.search);
  if (params.get("m") === "1") { S.renderMobile(params); return; }
  // ล็อกอิน: กู้ session เดิม หรือแสดงหน้าล็อกอิน
  let sess = null;
  try { sess = sessionStorage.getItem("tt_session"); } catch (e) { /* ignore */ }
  const su = S.userFromSess(sess);
  if (su) { S.user = su; S.applyRole(); } else $("#loginView").classList.add("show");
  // ไฟล์ฉบับฝังข้อมูล: โหลดข้อมูล -> บันทึก -> จัดตารางอัตโนมัติ
  if (window.EMBED) {
    S.sheets = window.EMBED.sheets;
    $("#fileName").textContent = `ข้อมูลที่นำเข้าแล้ว: ${window.EMBED.fileName}`;
    parseDraft();
    if (!$("#saveData").disabled) {
      $("#saveData").click();
      if (!S.current) $("#runBtn").onclick().then(() => showTab("view"));
    }
  } else {
    // ไฟล์ปกติ: ถ้าเคยจัดตารางไว้ ให้โหลดข้อมูลเดิมกลับมา แล้วกู้ตาราง (seed + การย้ายด้วยมือ)
    let sv = null;
    try { sv = JSON.parse(localStorage.getItem("tt_sched") || "null"); } catch (e) { /* ignore */ }
    if (sv && sv.sheets && sv.data && sv.cfg) {
      S.cfgBase = S.cfgBase || S.cfg;
      S.sheets = sv.sheets; S.scale = sv.scale || 1; S.cfg = sv.cfg;
      S.draft = JSON.parse(JSON.stringify(sv.data));
      $("#fileName").textContent = sv.fileName || "ข้อมูลที่บันทึกไว้";
      parseDraft(true);
      if (!$("#saveData").disabled) $("#saveData").click();
    }
  }
})();
