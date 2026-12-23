/* make-sample.mjs - writes a real export from the real export code, so the
 * workbook can be opened and judged, and reads it back to prove the styles
 * survived the round trip.
 *
 *   node tools/make-sample.mjs /downloads/hamoola-sample.xlsx
 */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { loadApp, tokensPalette } from "../tests/helpers.mjs";

const require = createRequire(import.meta.url);
const ExcelJS = require("exceljs");
const { H } = loadApp(["format.js", "store.js", "legacy.js", "xlsx.js"]);
const F = H.format;

const target = process.argv[2] || "/downloads/hamoola-sample.xlsx";

const tokens = tokensPalette();
const palette = {
  accent: H.xlsx.argb(tokens["--accent"]),
  accentSoft: H.xlsx.argb(tokens["--accent-soft"]),
  onAccent: H.xlsx.argb(tokens["--on-accent"]),
  text: H.xlsx.argb(tokens["--text"]),
  muted: H.xlsx.argb(tokens["--text-muted"]),
  line: H.xlsx.argb(tokens["--line"]),
  lineStrong: H.xlsx.argb(tokens["--line-strong"]),
  raised: H.xlsx.argb(tokens["--surface-raised"])
};

const types = ["تربة ورمال", "سن ومواد تكسير", "زلط مغسول"];
const vehicles = [
  { plate: "أ ب ج 1234", capacity: 20000 },
  { plate: "س ص ع 9087", capacity: 18000 },
  { plate: "ق ر 8877", capacity: 24000 },
  { plate: "د ه و 5566", capacity: 16500 }
];
const rows = [];
for (let i = 0; i < 26; i += 1) {
  const vehicle = vehicles[i % vehicles.length];
  rows.push({
    date: `2026-12-${String(22 - Math.floor(i / 4)).padStart(2, "0")}`,
    plate: vehicle.plate,
    type: types[i % types.length],
    qty: [12500, 20000, 18000, 9500, 24000, 333][i % 6],
    notes: i % 9 === 0 ? "تكعيبة على الحساب" : ""
  });
}
rows.sort((a, b) => (a.date < b.date ? 1 : -1));

const totals = rows.reduce((sum, row) => ({ count: sum.count + 1, qty: sum.qty + row.qty }), { count: 0, qty: 0 });
const byVehicleMap = new Map();
const byTypeMap = new Map();
for (const row of rows) {
  const vehicle = byVehicleMap.get(row.plate) || { label: row.plate, capacity: (vehicles.find((v) => v.plate === row.plate) || {}).capacity || 0, count: 0, qty: 0 };
  vehicle.count += 1;
  vehicle.qty += row.qty;
  byVehicleMap.set(row.plate, vehicle);
  const type = byTypeMap.get(row.type) || { label: row.type, count: 0, qty: 0 };
  type.count += 1;
  type.qty += row.qty;
  byTypeMap.set(row.type, type);
}

const model = {
  period: { from: "2026-12-01", to: "2026-12-31" },
  rows,
  byVehicle: [...byVehicleMap.values()].sort((a, b) => b.qty - a.qty),
  bySupplyType: [...byTypeMap.values()].sort((a, b) => b.qty - a.qty),
  totals
};

const workbook = H.xlsx.build(ExcelJS, model, palette);
const buffer = await workbook.xlsx.writeBuffer();
writeFileSync(target, Buffer.from(buffer));

const reopened = new ExcelJS.Workbook();
await reopened.xlsx.load(buffer);
const sheet = reopened.getWorksheet("التكعيبات");
console.log(`wrote ${target} (${(buffer.byteLength / 1024).toFixed(0)} KB)`);
console.log("sheets:", reopened.worksheets.map((s) => `${s.name} rtl=${s.views[0].rightToLeft} frozen=${s.views[0].state}`).join(" | "));
console.log("title:", sheet.getCell("A1").value, "| fill", sheet.getCell("A1").fill.fgColor.argb);
console.log("header:", sheet.getRow(3).values.slice(1).join(" | "), "| fill", sheet.getRow(3).getCell(1).fill.fgColor.argb);
console.log("first data row:", sheet.getRow(4).values.slice(1).join(" | "), "| numFmt", sheet.getRow(4).getCell(4).numFmt);
console.log("total row:", sheet.getRow(4 + rows.length).values.slice(1).join(" | "));
console.log("rows:", rows.length, "qty total:", F.formatQty(totals.qty), "m3");
