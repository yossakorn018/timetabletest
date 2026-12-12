/* importer.js — นำเข้าข้อมูลหลายรูปแบบ แล้วแปลงเป็นชุดข้อมูลเดียวกับที่ engine ใช้
 * รองรับ:
 *   A) Excel รายวิชาแบบมหาวิทยาลัย (รอบภาค)        -> ใช้ TT.parseWorkbook เดิม
 *   B) ชุดตารางหลายไฟล์ (CSV/ชีต) แบบ room, teacher, subject, group, timeslot, teach, register
 * ขั้นตอน: readTables -> guessMapping (เดาเอง + ผู้ใช้แก้ได้) -> buildDataset -> {cfg, data}
 * ไม่ผูกกับชื่อไฟล์หรือชื่อคอลัมน์ตายตัว: ใช้คำพ้อง + ดูเนื้อหาข้อมูลช่วยตัดสิน
 */
(function () {
  const TT = (typeof module !== "undefined" && module.exports) ? require("./engine.js") : window.TT;
  const IM = {};

  // ---------- โครงตารางที่ระบบต้องการ: field -> คำพ้อง (ไทย/อังกฤษ) ----------
  IM.SCHEMA = {
    group:    { label: "กลุ่มเรียน", file: ["group", "class", "กลุ่ม", "student_group"], fields: {
      id: { label: "รหัสกลุ่ม", req: true, syn: ["group_id", "groupid", "class", "class_id", "รหัสกลุ่ม", "กลุ่ม", "กลุ่มเรียน", "g"] },
      name: { label: "ชื่อกลุ่ม", syn: ["group_name", "ชื่อกลุ่ม", "ชื่อกลุ่มเรียน", "name"] },
      size: { label: "จำนวนผู้เรียน", syn: ["student_count", "students", "size", "จำนวนนักเรียน", "จำนวนนักศึกษา", "จำนวน"] },
      year: { label: "ชั้นปี", syn: ["year", "ชั้นปี", "ปี", "level"] } } },
    teacher:  { label: "ผู้สอน", file: ["teacher", "ครู", "อาจารย์", "staff"], fields: {
      id: { label: "รหัสผู้สอน", req: true, syn: ["teacher_id", "teacherid", "รหัสครู", "รหัสอาจารย์", "id", "t"] },
      name: { label: "ชื่อผู้สอน", syn: ["teacher_name", "ชื่อ-สกุล", "ชื่อสกุล", "ชื่อครู", "ชื่อ", "name"] },
      role: { label: "ตำแหน่ง/บทบาท", syn: ["role", "ตำแหน่ง", "บทบาท", "position"] },
      maxDay: { label: "สอนสูงสุดต่อวัน", syn: ["max_per_day", "maxperday", "สอนสูงสุดต่อวัน", "คาบสูงสุดต่อวัน"] } } },
    room:     { label: "ห้อง", file: ["room", "ห้อง"], fields: {
      id: { label: "รหัสห้อง", req: true, syn: ["room_id", "roomid", "รหัสห้อง", "ห้อง", "room"] },
      name: { label: "ชื่อห้อง", syn: ["room_name", "roomname", "ชื่อห้อง", "name"] },
      type: { label: "ประเภทห้อง", syn: ["room_type", "roomtype", "type", "ประเภท", "ประเภทห้อง"] },
      cap: { label: "ความจุ", syn: ["capacity", "cap", "ความจุ", "จำนวนที่นั่ง", "seats"] } } },
    subject:  { label: "รายวิชา", file: ["subject", "course", "วิชา", "รายวิชา"], fields: {
      id: { label: "รหัสวิชา", req: true, syn: ["subject_id", "subjectid", "รหัสวิชา", "code", "subject", "s"] },
      name: { label: "ชื่อวิชา", syn: ["subject_name", "ชื่อวิชา", "ชื่อรายวิชา", "name"] },
      theory: { label: "ชั่วโมงทฤษฎี", req: true, syn: ["theory", "lecture", "ท", "ทฤษฎี", "บรรยาย"] },
      practice: { label: "ชั่วโมงปฏิบัติ", syn: ["practice", "lab", "ป", "ปฏิบัติ"] },
      credit: { label: "หน่วยกิต", syn: ["credit", "น", "หน่วยกิต"] },
      room: { label: "ห้องที่บังคับ (ถ้ามี)", syn: ["room_id", "fixed_room", "ห้องเฉพาะ", "ห้องบังคับ"] } } },
    timeslot: { label: "ช่วงเวลา", file: ["timeslot", "time", "slot", "คาบ", "เวลา"], fields: {
      day: { label: "วัน", req: true, syn: ["day", "วัน"] },
      period: { label: "คาบ", req: true, syn: ["period", "คาบ", "คาบที่"] },
      start: { label: "เวลาเริ่ม", syn: ["start", "start_time", "เวลาเริ่ม", "เริ่ม"] },
      locked: { label: "ล็อก/หมายเหตุ", syn: ["locked", "lock", "ล็อก", "หมายเหตุ", "note"] } } },
    teach:    { label: "ผู้สอน-วิชา (ใครสอนวิชาไหน)", file: ["teach", "สอน"], fields: {
      teacher: { label: "รหัสผู้สอน", req: true, syn: ["teacher_id", "teacher", "รหัสครู", "ครู", "t"] },
      subject: { label: "รหัสวิชา", req: true, syn: ["subject_id", "subject", "รหัสวิชา", "วิชา", "s"] } } },
    register: { label: "การลงทะเบียน (กลุ่มเรียนวิชาไหน)", file: ["register", "regis", "ลงทะเบียน", "enroll"], fields: {
      group: { label: "รหัสกลุ่ม", req: true, syn: ["group_id", "group", "class", "กลุ่ม", "g"] },
      subject: { label: "รหัสวิชา", req: true, syn: ["subject_id", "subject", "รหัสวิชา", "วิชา", "s"] } } },
    unavailable: { label: "เวลาที่ผู้สอนไม่ว่าง (ถ้ามี)", optional: true, file: ["unavailable", "ไม่ว่าง", "busy"], fields: {
      teacher: { label: "รหัสผู้สอน", req: true, syn: ["teacher_id", "teacher", "รหัสครู"] },
      day: { label: "วัน", req: true, syn: ["day", "วัน"] },
      period: { label: "คาบ (เว้นว่าง = ทั้งวัน)", syn: ["period", "คาบ"] } } }
  };
  const REQUIRED_TABLES = ["group", "teacher", "room", "subject", "teach", "register"];

  const norm = (s) => String(s == null ? "" : s).replace(/^﻿/, "").toLowerCase().replace(/[\s_\-.()]/g, "");
  const cell = (v) => (v === null || v === undefined) ? "" : String(v).replace(/^﻿/, "").trim();

  // ---------- อ่าน CSV (รองรับเครื่องหมายคำพูด) ----------
  IM.parseCSV = function (text) {
    text = String(text).replace(/^﻿/, "");
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { f += '"'; i++; }
        else if (c === '"') q = false;
        else f += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(f); rows.push(row); row = []; f = "";
      } else f += c;
    }
    if (f !== "" || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => cell(x) !== ""));
  };

  // tables: [{name, rows}] -> ตัดแถวว่างด้านบน หาแถวหัวตาราง
  IM.prepare = function (tables) {
    return tables.map(t => {
      const rows = t.rows.filter(r => r && r.some(x => cell(x) !== ""));
      const h = rows.findIndex(r => r.filter(x => cell(x) !== "").length >= 2);
      const headers = h >= 0 ? rows[h].map(cell) : [];
      return { name: t.name, headers, rows: h >= 0 ? rows.slice(h + 1).map(r => headers.map((_, i) => cell(r[i]))) : [] };
    });
  };

  // ข้อมูลชุดนี้เป็นแบบหลายตาราง (B) หรือไม่ — ใช้ตัดสินว่าจะเปิดหน้าจับคู่คอลัมน์
  IM.looksRelational = function (tables) {
    const P = IM.prepare(tables);
    if (P.length < 3) return false;
    const g = IM.guessMapping(P);
    return REQUIRED_TABLES.filter(k => g[k].source >= 0).length >= 4;
  };

  // ---------- เดาการจับคู่ ----------
  function colScore(header, syn) {
    const h = norm(header);
    if (!h) return 0;
    let best = 0;
    for (const s of syn) {
      const n = norm(s);
      if (h === n) best = Math.max(best, n.length <= 1 ? 2 : 10);
      else if (n.length >= 3 && (h.includes(n) || n.includes(h) && h.length >= 3)) best = Math.max(best, 5);
    }
    return best;
  }
  function mapColumns(t, key) {
    const fields = IM.SCHEMA[key].fields, used = new Set(), cols = {};
    // ช่องที่ตรงชื่อแน่นอนได้ก่อน
    const cand = [];
    for (const [f, def] of Object.entries(fields))
      t.headers.forEach((h, i) => { const s = colScore(h, def.syn); if (s) cand.push({ f, i, s }); });
    cand.sort((a, b) => b.s - a.s);
    for (const c of cand) if (cols[c.f] === undefined && !used.has(c.i)) { cols[c.f] = c.i; used.add(c.i); }
    return cols;
  }
  IM.mapColumns = mapColumns;
  function tableScore(t, key) {
    const def = IM.SCHEMA[key], cols = mapColumns(t, key);
    const req = Object.entries(def.fields).filter(([, d]) => d.req).map(([f]) => f);
    const reqHit = req.filter(f => cols[f] !== undefined).length;
    let s = reqHit * 10 + (Object.keys(cols).length - reqHit) * 3;
    if (reqHit < req.length) s -= 15;
    const fname = norm(t.name);
    if (def.file.some(w => fname.includes(norm(w)))) s += 8;
    // ตารางความสัมพันธ์มี 2 คอลัมน์ ตารางหลักมีหลายคอลัมน์
    if ((key === "teach" || key === "register") && t.headers.length > 3) s -= 10;
    return s;
  }

  // ใช้เนื้อหาช่วยตัดสินตาราง 2 คอลัมน์ที่ชื่อไม่บอกอะไร (เช่น data7.csv หัว G,S)
  function contentHint(P, map) {
    const ids = (key) => {
      const m = map[key]; if (!m || m.source < 0 || m.cols.id === undefined) return new Set();
      return new Set(P[m.source].rows.map(r => r[m.cols.id]));
    };
    const G = ids("group"), T = ids("teacher"), S = ids("subject");
    const frac = (vals, set) => vals.length ? vals.filter(v => set.has(v)).length / vals.length : 0;
    for (const key of ["teach", "register"]) {
      const taken = new Set(Object.values(map).map(m => m.source));
      if (map[key].source >= 0) continue;
      let best = null;
      P.forEach((t, i) => {
        if (taken.has(i) || t.headers.length < 2) return;
        const c0 = t.rows.map(r => r[0]), c1 = t.rows.map(r => r[1]);
        const who = key === "teach" ? T : G;
        const sA = frac(c0, who) + frac(c1, S), sB = frac(c1, who) + frac(c0, S);
        const s = Math.max(sA, sB);
        if (s > 1.5 && (!best || s > best.s)) best = { i, s, swap: sB > sA };
      });
      if (best) {
        const a = key === "teach" ? "teacher" : "group";
        map[key] = { source: best.i, cols: best.swap ? { [a]: 1, subject: 0 } : { [a]: 0, subject: 1 }, byContent: true };
      }
    }
  }

  IM.guessMapping = function (P, remembered) {
    const keys = Object.keys(IM.SCHEMA), map = {};
    keys.forEach(k => { map[k] = { source: -1, cols: {} }; });
    // จับคู่ตาราง: เลือกคู่ (ตาราง, ประเภท) ที่คะแนนสูงสุดก่อน ไม่ใช้ซ้ำ
    const pairs = [];
    P.forEach((t, i) => keys.forEach(k => pairs.push({ i, k, s: tableScore(t, k) })));
    pairs.sort((a, b) => b.s - a.s);
    const usedT = new Set();
    for (const p of pairs) {
      if (p.s < 15 || map[p.k].source >= 0 || usedT.has(p.i)) continue;
      map[p.k] = { source: p.i, cols: mapColumns(P[p.i], p.k) };
      usedT.add(p.i);
    }
    contentHint(P, map);
    // การจับคู่ที่ผู้ใช้เคยแก้ไว้ (จำตามชื่อหัวคอลัมน์)
    if (remembered) keys.forEach(k => {
      const r = remembered[k]; if (!r) return;
      const i = P.findIndex(t => t.headers.join("|") === r.headers);
      if (i >= 0) map[k] = { source: i, cols: Object.assign({}, r.cols) };
    });
    return map;
  };
  IM.rememberable = function (P, map) {
    const out = {};
    for (const [k, m] of Object.entries(map)) if (m.source >= 0) out[k] = { headers: P[m.source].headers.join("|"), cols: m.cols };
    return out;
  };

  // ---------- ตรวจการจับคู่ ----------
  IM.checkMapping = function (P, map) {
    const issues = [];
    for (const [k, def] of Object.entries(IM.SCHEMA)) {
      const m = map[k];
      if (!m || m.source < 0) {
        if (!def.optional && k !== "timeslot") issues.push({ level: "error", msg: `ยังไม่ได้เลือกไฟล์/ชีตสำหรับ "${def.label}"`, fix: "เลือกในช่อง 'มาจากไฟล์' ของหัวข้อนี้" });
        continue;
      }
      for (const [f, fd] of Object.entries(def.fields))
        if (fd.req && m.cols[f] === undefined) issues.push({ level: "error", msg: `${def.label}: ยังไม่ได้เลือกคอลัมน์ "${fd.label}"`, fix: "เลือกคอลัมน์ในช่องนี้" });
    }
    return issues;
  };

  const DAY_ALIASES = [
    ["จันทร์", "จ", "mon", "monday"], ["อังคาร", "อ", "tue", "tuesday"], ["พุธ", "พ", "wed", "wednesday"],
    ["พฤหัสบดี", "พฤหัส", "พฤ", "thu", "thursday"], ["ศุกร์", "ศ", "fri", "friday"], ["เสาร์", "ส", "sat", "saturday"], ["อาทิตย์", "อา", "sun", "sunday"]
  ];
  IM.dayName = function (s) {
    const n = norm(s).replace(/^วัน/, "");
    for (const a of DAY_ALIASES) if (a.some(x => norm(x) === n)) return a[0];
    return cell(s);
  };

  // ---------- สร้างชุดข้อมูล ----------
  IM.buildDataset = function (P, map, baseCfg) {
    const cfg = JSON.parse(JSON.stringify(baseCfg || TT.DEFAULT_CONFIG));
    const W = [];
    const rowsOf = (k) => { const m = map[k]; return m && m.source >= 0 ? P[m.source].rows.map(r => {
      const o = {}; for (const [f, i] of Object.entries(m.cols)) o[f] = cell(r[i]); return o; }) : []; };
    const num = (v, d) => { const n = parseFloat(String(v).replace(/[^\d.]/g, "")); return isFinite(n) ? n : d; };

    // ช่วงเวลา
    const ts = rowsOf("timeslot");
    if (ts.length) {
      const days = [...new Set(ts.map(r => IM.dayName(r.day)))];
      const P_ = Math.max(...ts.map(r => num(r.period, 0)));
      cfg.days = days; cfg.periods = P_;
      const lk = ts.filter(r => r.locked && !/^(no|false|0|-)$/i.test(r.locked));
      if (lk.length) cfg.locked = lk.map(r => ({ day: IM.dayName(r.day), period: num(r.period), label: r.locked }));
      const st = ts.find(r => num(r.period) === 1 && r.start);
      if (st) cfg.startHour = num(st.start.split(":")[0], cfg.startHour);
    }
    cfg.locked = cfg.locked.filter(l => l.period <= cfg.periods);

    // ห้อง
    const roomRows = rowsOf("room");
    const isTheory = (t) => /ทฤษฎี|บรรยาย|theory|lecture|class/i.test(t);
    cfg.theoryRooms = []; cfg.computerRooms = []; cfg.facilities = []; cfg.roomCap = {}; cfg.roomName = {};
    const seenRoom = new Set();
    roomRows.forEach(r => {
      if (!r.id) return;
      if (seenRoom.has(r.id)) { W.push({ level: "error", msg: `รหัสห้อง ${r.id} ซ้ำ`, fix: "ลบแถวที่ซ้ำในไฟล์ห้อง" }); return; }
      seenRoom.add(r.id);
      const cap = num(r.cap, 0);
      if (cap) cfg.roomCap[r.id] = cap;
      if (r.name) cfg.roomName[r.id] = r.name;
      if (isTheory(r.type || "")) cfg.theoryRooms.push(r.id);
      else cfg.computerRooms.push({ id: r.id, cap: cap || 999 });
    });
    if (!roomRows.length) W.push({ level: "error", msg: "ไม่มีข้อมูลห้อง", fix: "เลือกไฟล์ห้องในหน้าจับคู่" });
    cfg.theoryCapacity = Math.max(0, ...cfg.theoryRooms.map(r => cfg.roomCap[r] || 0)) || 999;
    cfg.labLabel = "ห้องปฏิบัติ";

    // ผู้สอน
    const mgrRe = new RegExp((cfg.managerRoles || ["manager", "ผู้บริหาร", "หัวหน้า", "รองผู้อำนวยการ", "ผู้อำนวยการ"]).join("|"), "i");
    const teachers = [], tSet = new Set();
    cfg.teacherMaxDay = {};
    rowsOf("teacher").forEach(r => {
      if (!r.id || tSet.has(r.id)) return;
      tSet.add(r.id);
      teachers.push({ id: r.id, name: r.name || r.id, role: mgrRe.test(r.role || "") ? "Manager" : "Teacher", title: r.role || "" });
      const mx = num(r.maxDay, 0); if (mx) cfg.teacherMaxDay[r.id] = mx;
    });

    // กลุ่ม
    const groups = [];
    rowsOf("group").forEach(r => {
      if (!r.id) return;
      const y = num(r.year, NaN);
      groups.push({ id: r.id, name: r.name || r.id, year: isFinite(y) ? y : 1, size: num(r.size, 0), home: "" });
      if (!num(r.size, 0)) W.push({ level: "warn", msg: `กลุ่ม ${r.id} ไม่มีจำนวนผู้เรียน`, fix: "ใส่จำนวนผู้เรียน ระบบจะตรวจความจุห้องไม่ได้ถ้าไม่มี" });
    });
    const gById = Object.fromEntries(groups.map(g => [g.id, g]));
    cfg.groups = {}; groups.forEach(g => { cfg.groups[g.year] = cfg.groups[g.year] || [0, g.size]; cfg.groups[g.year][0]++; });
    cfg.homeRooms = {}; cfg.noScheduleYears = [];

    // รายวิชา
    const subj = {};
    rowsOf("subject").forEach(r => {
      if (!r.id) return;
      subj[r.id] = { code: r.id, name: r.name || r.id, lec: num(r.theory, 0), pra: num(r.practice, 0), credit: r.credit, room: r.room || "" };
    });
    // ห้องบังคับตามคำในชื่อวิชา (ตั้งค่าได้) เช่น [{kw:"IOT", room:"R6201"}]
    (cfg.fixedRooms || []).forEach(fr => Object.values(subj).forEach(s => { if (!s.room && (s.name + " " + s.code).includes(fr.kw)) s.room = fr.room; }));

    // ใครสอนอะไร
    const canTeach = {};
    rowsOf("teach").forEach(r => {
      if (!tSet.has(r.teacher)) { W.push({ level: "warn", msg: `ไฟล์ผู้สอน-วิชา: ไม่รู้จักผู้สอน ${r.teacher}`, fix: "ตรวจรหัสผู้สอนให้ตรงกับไฟล์ผู้สอน" }); return; }
      (canTeach[r.subject] = canTeach[r.subject] || []).push(r.teacher);
    });

    // ตอนเรียน: 1 แถวลงทะเบียน = 1 ตอนเรียน; วิชาที่ตั้งให้เรียนรวม จับคู่ 2 กลุ่ม
    const reg = rowsOf("register");
    const load = {}; teachers.forEach(t => { load[t.id] = 0; });
    const sections = [], subjects = [], subjUsed = new Set();
    const combineRe = (cfg.combinePrefixes || []).length ? new RegExp("^(" + cfg.combinePrefixes.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")") : null;
    const bySubject = {};
    reg.forEach(r => {
      if (!gById[r.group]) { W.push({ level: "error", msg: `ลงทะเบียน: ไม่รู้จักกลุ่ม ${r.group}`, fix: "ตรวจรหัสกลุ่มให้ตรงกับไฟล์กลุ่มเรียน" }); return; }
      if (!subj[r.subject]) { W.push({ level: "error", msg: `ลงทะเบียน: ไม่รู้จักวิชา ${r.subject}`, fix: "เพิ่มวิชานี้ในไฟล์รายวิชา" }); return; }
      (bySubject[r.subject] = bySubject[r.subject] || []).push(r.group);
    });
    for (const [code, gs] of Object.entries(bySubject)) {
      const s = subj[code], hours = s.lec + s.pra;
      subjUsed.add(code);
      if (!hours) { W.push({ level: "warn", msg: `${code} ${s.name}: ชั่วโมง ท+ป = 0 จึงไม่จัดคาบ`, fix: "ตรวจคอลัมน์ทฤษฎี/ปฏิบัติ" }); continue; }
      const cand = canTeach[code] || [];
      if (!cand.length) { W.push({ level: "error", msg: `${code} ${s.name}: ไม่มีผู้สอนที่สอนวิชานี้ได้`, fix: "เพิ่มแถวในไฟล์ผู้สอน-วิชา" }); continue; }
      const units = [];
      if (combineRe && combineRe.test(code)) { for (let i = 0; i < gs.length; i += 2) units.push(gs.slice(i, i + 2)); }
      else gs.forEach(g => units.push([g]));
      for (const u of units) {
        // เลือกผู้สอนที่ภาระน้อยที่สุดในบรรดาคนที่สอนวิชานี้ได้ (ล็อก 1 คนต่อวิชาต่อกลุ่ม)
        const t = cand.slice().sort((a, b) => load[a] - load[b] || (a < b ? -1 : 1))[0];
        load[t] += hours;
        const lab = s.pra > 0;
        const fixed = s.room ? [s.room] : [];
        if (s.room && !seenRoom.has(s.room)) W.push({ level: "error", msg: `${code}: ห้องบังคับ ${s.room} ไม่มีในไฟล์ห้อง`, fix: "ตรวจรหัสห้อง" });
        sections.push({ id: "S" + String(sections.length + 1).padStart(3, "0"), subject: code, name: s.name, year: gById[u[0]].year,
          teachers: [t], hours, groups: u, rooms: fixed, anyTheory: !fixed.length && !lab, anyComputer: !fixed.length && lab,
          kind: u.length > 1 ? "combined" : (lab ? "computer" : "theory"), consecutive: false, set: null, cap: null });
      }
      subjects.push({ code, name: s.name, year: gById[gs[0]].year, cat: s.pra > 0 ? "ปฏิบัติ" : "ทฤษฎี",
        credit: `${s.credit || ""}(${s.lec}-${s.pra})`, lec: s.lec, pra: s.pra, hours, facility: s.room, teachers: [...new Set(sections.filter(x => x.subject === code).flatMap(x => x.teachers))] });
    }
    // ตรวจล่วงหน้า: มีห้องที่จุผู้เรียนได้ไหม
    sections.forEach(x => {
      const size = x.groups.reduce((a, g) => a + gById[g].size, 0);
      const pool = x.rooms.length ? x.rooms : x.anyComputer ? cfg.computerRooms.map(r => r.id) : cfg.theoryRooms;
      const big = Math.max(0, ...pool.map(r => cfg.roomCap[r] || 999));
      if (!pool.length) { W.push({ level: "error", msg: `${x.subject} ${x.name} [${x.groups.join(",")}]: ไม่มี${x.anyComputer ? "ห้องปฏิบัติ" : "ห้องทฤษฎี"}ในข้อมูลห้องเลย`, fix: "ตรวจไฟล์ห้องว่าครบไหม และคอลัมน์ประเภทห้องเขียนว่า ทฤษฎี/ปฏิบัติ ถูกต้องไหม" }); return; }
      if (size > big) W.push({ level: "error", msg: `${x.subject} ${x.name} [${x.groups.join(",")}]: ผู้เรียน ${size} คน แต่ห้อง${x.anyComputer ? "ปฏิบัติ" : x.rooms.length ? " " + x.rooms[0] : "ทฤษฎี"}จุได้มากสุด ${big} คน`,
        fix: x.groups.length > 1 ? "วิชานี้ถูกตั้งให้เรียนรวม ตรวจการตั้งค่าเรียนรวม (combinePrefixes) ว่าครอบคลุมวิชานี้จริงไหม" : "เพิ่มห้องที่ใหญ่ขึ้น หรือแก้ประเภทห้อง" });
    });
    Object.keys(subj).filter(c => !subjUsed.has(c)).forEach(c => W.push({ level: "info", msg: `วิชา ${c} ไม่มีกลุ่มลงทะเบียน จึงไม่จัด`, fix: "" }));

    // เวลาไม่ว่างเพิ่มเติม
    cfg.extraUnavailable = (cfg.extraUnavailable || []).concat(rowsOf("unavailable").map(r => ({
      teacher_id: r.teacher, day: IM.dayName(r.day), period: r.period ? num(r.period) : null })));

    cfg.managers = [];
    cfg.categories = cfg.categories || {};
    return { cfg, data: { teachers, groups, subjects, sections, warnings: W } };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = IM;
  else (window.TT || {}).Import = IM;
})();
