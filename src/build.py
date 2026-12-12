"""รวม body.html + app.css + engine.js + app.js
- dist/index.html            : ระบบต้นฉบับ ยังไม่นำเข้าข้อมูล
- dist/index_with_data.html  : ระบบที่ฝังข้อมูล Excel แล้ว (ถ้าส่งไฟล์ Excel มา)
ใช้: python build.py [courses.xlsx]
"""
import json, pathlib, sys
d = pathlib.Path(__file__).parent
html = (d / "body.html").read_text(encoding="utf-8")
html = html.replace("/*CSS*/", (d / "app.css").read_text(encoding="utf-8"))
html = html.replace("/*ENGINE*/", (d / "engine.js").read_text(encoding="utf-8") + "\n" + (d / "importer.js").read_text(encoding="utf-8"))
(d / "dist").mkdir(exist_ok=True)
sample_js = ""
sp = d / "sample.json"
if sp.exists():
    sample_js = "window.SAMPLE=" + sp.read_text(encoding="utf-8") + ";\n"
app = sample_js + (d / "app.js").read_text(encoding="utf-8").replace("/*FEATURES*/", (d / "features.js").read_text(encoding="utf-8") + "\n" + (d / "ux.js").read_text(encoding="utf-8")).replace("/*AUTH*/", (d / "auth.js").read_text(encoding="utf-8"))
# ห่อแอปเป็นฟังก์ชัน ให้ cloud.js ดึงข้อมูลกลางก่อนแล้วค่อยเริ่มแอป
i = app.index("(function () {"); j = app.rindex("})();")
app = app[:i] + "window.__startApp = function () {" + app[i + len("(function () {"):j] + "};" + app[j + len("})();"):]
cloud = "\n" + (d / "cloud-config.js").read_text(encoding="utf-8") + "\n" + (d / "cloud.js").read_text(encoding="utf-8")
# index.html = ไฟล์เปล่า ใช้พื้นที่ข้อมูลแยก (blank_) ไม่ปนกับ index_with_data.html
(d / "dist" / "index.html").write_text(html.replace("/*APP*/", app + '\nwindow.TT_NS = "blank_";' + cloud), encoding="utf-8")
app += cloud
print("built dist/index.html")

if len(sys.argv) > 1:
    import openpyxl
    src = pathlib.Path(sys.argv[1])
    wb = openpyxl.load_workbook(src, data_only=True)
    sheets = [{"name": ws.title, "rows": [[c if not hasattr(c, "isoformat") else str(c) for c in r]
                                          for r in ws.iter_rows(values_only=True)]} for ws in wb.worksheets]
    embed = "window.EMBED=" + json.dumps({"fileName": src.name, "sheets": sheets}, ensure_ascii=False) + ";\n"
    (d / "dist" / "index_with_data.html").write_text(html.replace("/*APP*/", embed + app), encoding="utf-8")
    print("built dist/index_with_data.html")
