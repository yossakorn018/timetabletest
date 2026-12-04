// ทดสอบตัวนำเข้าหลายไฟล์: node src/test_importer.js [โฟลเดอร์ CSV]
const fs = require("fs"), path = require("path");
const TT = require("./engine.js"), IM = require("./importer.js");
const dir = process.argv[2] || path.join(__dirname, "..", "samples", "ชุดตาราง_7ไฟล์");
const tables = fs.readdirSync(dir).filter(f => /\.csv$/i.test(f)).map(f => ({ name: f, rows: IM.parseCSV(fs.readFileSync(path.join(dir, f), "utf8")) }));
const P = IM.prepare(tables), map = IM.guessMapping(P);
for (const [k, m] of Object.entries(map)) console.log(k.padEnd(12), m.source < 0 ? "-" : P[m.source].name, m.byContent ? "(ดูจากเนื้อหา)" : "");
const iss = IM.checkMapping(P, map);
if (iss.length) { iss.forEach(i => console.log("✗", i.msg)); process.exit(1); }
const cfg0 = Object.assign({}, TT.DEFAULT_CONFIG, { combinePrefixes: ["20000-1", "30000-1"], fixedRooms: [{ kw: "IOT", room: "R6201" }],
  extraUnavailable: [{ teacher_id: "T05", day: "ศุกร์", period: null }] });
const { cfg, data } = IM.buildDataset(P, map, cfg0);
const ic = TT.inputCheck(data, cfg);
console.log(`กลุ่ม ${data.groups.length} ครู ${data.teachers.length} ตอนเรียน ${data.sections.length} | ตรวจข้อมูลผ่าน: ${ic.ok}`);
const b = TT.solveBaseline(data, cfg), vb = TT.validate(data, cfg, b.rows);
let best = null, full = 0; const t0 = Date.now();
for (let i = 0; i < 20; i++) { const r = TT.solveOnce(data, cfg, 42 + i); if (!r.unplacedHours) full++; if (!best || r.unplacedHours < best.unplacedHours || (r.unplacedHours === best.unplacedHours && r.penalty < best.penalty)) best = r; }
const v = TT.validate(data, cfg, best.rows);
console.log(`วิธีพื้นฐาน: ขาด ${b.unplacedHours} คาบ ผ่าน ${vb.passed}/${vb.total} | ระบบ: ขาด ${best.unplacedHours} คาบ ผ่าน ${v.passed}/${v.total} | ครบ ${full}/20 seed | ${Date.now() - t0} ms`);
v.checks.filter(c => !c.pass).forEach(c => console.log("✗", c.name, c.items.slice(0, 2).join(" | ")));
process.exit(v.passed === v.total ? 0 : 1);
