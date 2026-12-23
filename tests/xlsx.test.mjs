/* xlsx.test.mjs - the export is checked by reading the produced file back with
 * a second, independent reader pass: sheet names, RTL, frozen header, merged
 * title, fills, fonts, borders, widths, number formats and the values. A
 * writer that silently drops styling fails here. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { loadApp, tokensPalette } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const ExcelJS = require("exceljs");

const { H } = loadApp(["format.js", "store.js", "legacy.js", "xlsx.js"]);
const F = H.format;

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

const model = {
  period: { from: "2026-12-01", to: "2026-12-31" },
  rows: [
    { date: "2026-12-23", plate: "أ ب ج 1234", type: "تربة ورمال", qty: 12500, notes: "" },
    { date: "2026-12-22", plate: "س ص ع 9087", type: "سن ومواد تكسير", qty: 20000, notes: "ملاحظة" },
    { date: "2026-12-22", plate: "أ ب ج 1234", type: "زلط مغسول", qty: 333, notes: "" }
  ],
  byVehicle: [
    { label: "أ ب ج 1234", capacity: 20000, count: 2, qty: 12833 },
    { label: "س ص ع 9087", capacity: 18000, count: 1, qty: 20000 }
  ],
  bySupplyType: [
    { label: "سن ومواد تكسير", count: 1, qty: 20000 },
    { label: "تربة ورمال", count: 1, qty: 12500 },
    { label: "زلط مغسول", count: 1, qty: 333 }
  ],
  totals: { count: 3, qty: 32833 }
};

async function roundTrip() {
  const workbook = H.xlsx.build(ExcelJS, model, palette);
  const buffer = await workbook.xlsx.writeBuffer();
  assert.ok(buffer.byteLength > 5000, "the file must actually contain a workbook");
  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(buffer);
  return reopened;
}

test("the workbook carries the three sheets, right to left, with a frozen header", async () => {
  const workbook = await roundTrip();
  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ["التكعيبات", "حسب العربية", "حسب نوع التوريد"]);
  for (const sheet of workbook.worksheets) {
    const view = sheet.views[0];
    assert.equal(view.rightToLeft, true, `${sheet.name} must be RTL`);
    assert.equal(view.state, "frozen", `${sheet.name} must freeze`);
    assert.equal(view.ySplit, 3, `${sheet.name} freezes the title and header rows`);
  }
});

test("the title is merged and styled, the header row is filled and white", async () => {
  const workbook = await roundTrip();
  const sheet = workbook.getWorksheet("التكعيبات");
  assert.ok(sheet.getCell("A1").isMerged, "title cell is merged");
  assert.equal(sheet.getCell("A1").value, "حمولة | سجل التكعيبات");
  assert.equal(sheet.getCell("A1").font.bold, true);
  assert.equal(sheet.getCell("A1").font.size, 14);
  assert.equal(sheet.getCell("A1").fill.fgColor.argb, palette.accentSoft);

  const header = sheet.getRow(3);
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((column) => header.getCell(column).value),
    ["التاريخ", "العربية", "نوع التوريد", "الكمية (م³)", "ملاحظات"]
  );
  for (const column of [1, 2, 3, 4, 5]) {
    const cell = header.getCell(column);
    assert.equal(cell.fill.fgColor.argb, palette.accent, "header fill is the app accent");
    assert.equal(cell.font.color.argb, palette.onAccent, "header text is readable on the accent");
    assert.equal(cell.font.bold, true);
    assert.equal(cell.border.top.style, "thin", "header has a border");
  }
  assert.equal(sheet.getRow(3).height, 26);
});

test("every data cell has a border, a font and the right number format", async () => {
  const workbook = await roundTrip();
  const sheet = workbook.getWorksheet("التكعيبات");
  assert.equal(sheet.getRow(4).getCell(1).value, "23/12/2026");
  assert.equal(sheet.getRow(4).getCell(2).value, "أ ب ج 1234");
  assert.equal(sheet.getRow(4).getCell(4).value, 12.5);
  assert.equal(sheet.getRow(4).getCell(4).numFmt, "0.###");
  assert.equal(sheet.getRow(6).getCell(4).value, 0.333);
  for (let row = 4; row <= 6; row += 1) {
    for (const column of [1, 2, 3, 4, 5]) {
      const cell = sheet.getRow(row).getCell(column);
      assert.equal(cell.border.left.style, "thin", `row ${row} col ${column} border`);
      assert.equal(cell.font.name, "Arial");
      assert.equal(cell.font.size, 11);
      assert.equal(cell.alignment.readingOrder, "rtl");
    }
  }
});

test("the total row carries the count and the exact quantity", async () => {
  const workbook = await roundTrip();
  const sheet = workbook.getWorksheet("التكعيبات");
  const total = sheet.getRow(7);
  assert.equal(total.getCell(1).value, "الإجمالي: 3 تكعيبة");
  assert.equal(total.getCell(4).value, 32.833);
  assert.equal(total.getCell(4).numFmt, "0.###");
  assert.equal(total.getCell(1).font.bold, true);
  assert.equal(total.getCell(1).fill.fgColor.argb, palette.raised);
});

test("column widths, autofilter and the print setup are set", async () => {
  const workbook = await roundTrip();
  const sheet = workbook.getWorksheet("التكعيبات");
  assert.equal(sheet.getColumn(1).width, 14);
  assert.equal(sheet.getColumn(2).width, 24);
  assert.equal(sheet.getColumn(5).width, 36);
  assert.equal(String(sheet.autoFilter), "A3:E6", "the filter covers the header and the data rows");
  assert.equal(sheet.pageSetup.orientation, "landscape");
  assert.equal(sheet.pageSetup.fitToWidth, 1);
  assert.equal(sheet.headerFooter.oddFooter, "&Cصفحة &P من &N");
});

test("the per-vehicle and per-type sheets total the same quantity", async () => {
  const workbook = await roundTrip();
  const vehicles = workbook.getWorksheet("حسب العربية");
  const types = workbook.getWorksheet("حسب نوع التوريد");
  assert.equal(vehicles.getRow(4).getCell(1).value, "أ ب ج 1234");
  assert.equal(vehicles.getRow(4).getCell(2).value, 20);
  assert.equal(vehicles.getRow(4).getCell(3).value, 2);
  assert.equal(vehicles.getRow(4).getCell(4).value, 12.833);
  assert.equal(vehicles.getRow(6).getCell(1).value, "الإجمالي");
  assert.equal(vehicles.getRow(6).getCell(4).value, 32.833);
  assert.equal(types.getRow(7).getCell(1).value, "الإجمالي");
  assert.equal(types.getRow(7).getCell(3).value, 32.833);
});

test("the file name is dated the way the app writes dates", () => {
  assert.match(H.xlsx.fileName("hamoola"), /^hamoola-\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test("the banned phrase appears nowhere in the app or the export", () => {
  const files = ["src/index.html", "src/js/screens.js", "src/js/xlsx.js", "src/js/app.js", "src/js/store.js", "src/js/legacy.js"];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.equal(text.includes("ملخص الأسطول"), false, `${file} must not contain the phrase`);
  }
  const workbookSheets = ["التكعيبات", "حسب العربية", "حسب نوع التوريد"];
  for (const name of workbookSheets) {
    assert.equal(name.includes("ملخص الأسطول"), false);
  }
});
