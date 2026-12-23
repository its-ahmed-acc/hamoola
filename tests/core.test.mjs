/* core.test.mjs - quantities, dates, the store and the legacy import.
 * Quantities are integers in thousandths of a cubic metre, so every sum is
 * exact and the property tests below can assert equality, not closeness. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

const { H } = loadApp();
const F = H.format;

/* ------------------------------------------------------------- quantities */

test("quantities parse the forms people actually type", () => {
  const cases = [
    ["12", 12000],
    ["12.5", 12500],
    ["12,5", 12500],
    ["١٢٫٥", 12500],
    ["0.333", 333],
    [" 18 ", 18000],
    ["1000", 1000000]
  ];
  for (const [input, expected] of cases) {
    const parsed = F.parseQty(input);
    assert.equal(parsed.ok, true, `should parse ${input}`);
    assert.equal(parsed.value, expected, `${input} -> ${expected}`);
  }
});

test("quantities reject what is not a quantity", () => {
  for (const input of ["", " ", "abc", "-5", "0", "0.0", "12.3456", "1/2", "12 5"]) {
    assert.equal(F.parseQty(input).ok, false, `should reject "${input}"`);
  }
});

test("formatQty keeps three decimals without trailing zeros", () => {
  assert.equal(F.formatQty(12000), "12");
  assert.equal(F.formatQty(12500), "12.5");
  assert.equal(F.formatQty(333), "0.333");
  assert.equal(F.formatQty(1000), "1");
  assert.equal(F.formatQty(12050), "12.05");
});

test("property: every generated quantity survives format -> parse unchanged", () => {
  let seed = 12345;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 500; i += 1) {
    const value = 1 + Math.floor(next() * 99999000);
    const text = F.formatQty(value);
    const parsed = F.parseQty(text);
    assert.equal(parsed.ok, true, `formatQty(${value}) = "${text}" should parse back`);
    assert.equal(parsed.value, value, `"${text}" must round-trip to ${value}`);
  }
});

test("property: a total equals the exact sum of its parts", () => {
  let seed = 999;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let round = 0; round < 50; round += 1) {
    const parts = [];
    const count = 1 + Math.floor(next() * 60);
    for (let i = 0; i < count; i += 1) {
      parts.push(1 + Math.floor(next() * 30000));
    }
    const expected = parts.reduce((sum, value) => sum + value, 0);
    const formatted = parts.map((value) => F.parseQty(F.formatQty(value)).value);
    const actual = formatted.reduce((sum, value) => sum + value, 0);
    assert.equal(actual, expected, `round ${round}: ${count} parts must add up exactly`);
  }
});

/* ------------------------------------------------------------- dates */

test("dates are written dd/mm/yyyy and read back", () => {
  assert.equal(F.formatDate("2026-12-23"), "23/12/2026");
  assert.equal(F.formatDate("2026-01-05"), "05/01/2026");
  for (const input of ["23/12/2026", "23-12-2026", "23.12.2026", "23122026", "٢٣/١٢/٢٠٢٦", "2026-12-23"]) {
    const parsed = F.parseDate(input);
    assert.equal(parsed.ok, true, `should parse ${input}`);
    assert.equal(parsed.iso, "2026-12-23", `${input} -> 2026-12-23`);
  }
});

test("impossible dates are refused", () => {
  for (const input of ["31/02/2026", "32/01/2026", "00/01/2026", "23/13/2026", "2026", ""]) {
    assert.equal(F.parseDate(input).ok, false, `should refuse ${input}`);
  }
});

test("the weekday matches the calendar", () => {
  assert.equal(F.weekdayName("2026-12-23"), "الأربعاء");
  const date = new Date(2026, 11, 23);
  assert.equal(date.getDay(), 3);
});

test("report periods are computed from the calendar, not from a guess", () => {
  const week = F.lastNDaysRange("2026-12-23", 7);
  assert.equal(week.from, "2026-12-17");
  assert.equal(week.to, "2026-12-23");
  const prev = F.prevMonthRange("2027-01-15");
  assert.equal(prev.from, "2026-12-01");
  assert.equal(prev.to, "2026-12-31");
  const prevFeb = F.prevMonthRange("2028-03-31");
  assert.equal(prevFeb.from, "2028-02-01");
  assert.equal(prevFeb.to, "2028-02-29");
});

test("addDays crosses month and year boundaries", () => {
  assert.equal(F.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(F.addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(F.addDays("2028-03-01", -1), "2028-02-29");
});

test("a month range covers the whole month", () => {
  const cases = [
    ["2026-02-14", "2026-02-01", "2026-02-28"],
    ["2028-02-14", "2028-02-01", "2028-02-29"],
    ["2026-12-01", "2026-12-01", "2026-12-31"]
  ];
  for (const [iso, from, to] of cases) {
    const range = F.monthRange(iso);
    assert.equal(range.from, from, `${iso} starts ${from}`);
    assert.equal(range.to, to, `${iso} ends ${to}`);
  }
});

/* ------------------------------------------------------------- store */

function freshStore() {
  const loaded = loadApp();
  loaded.H.store.load();
  const store = loaded.H.store;
  store.app = loaded;
  return store;
}

function seed(store) {
  const type = store.addSupplyType("تربة ورمال");
  const vehicle = store.addVehicle({ plate: "أ ب ج 1234", capacity: "20", trailerNo: "ط ر 5678" });
  assert.equal(type.ok, true);
  assert.equal(vehicle.ok, true);
  return { typeId: type.id, vehicleId: vehicle.id };
}

test("a load needs a date, a vehicle, a type and a positive quantity", () => {
  const store = freshStore();
  const { typeId, vehicleId } = seed(store);
  const bad = store.addLoad({ date: "32/01/2026", vehicleId: "", supplyTypeId: "", qty: "" });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.date);
  assert.ok(bad.errors.vehicleId);
  assert.ok(bad.errors.supplyTypeId);
  assert.ok(bad.errors.qty);

  const zero = store.addLoad({ date: "23/12/2026", vehicleId, supplyTypeId: typeId, qty: "0" });
  assert.equal(zero.ok, false);
  assert.ok(zero.errors.qty);

  const good = store.addLoad({ date: "23/12/2026", vehicleId, supplyTypeId: typeId, qty: "12.5" });
  assert.equal(good.ok, true);
  assert.equal(store.loads()[0].qty, 12500);
  assert.equal(store.loads()[0].date, "2026-12-23");
});

test("a plate cannot be registered twice, with or without Arabic digits", () => {
  const store = freshStore();
  seed(store);
  const clash = store.addVehicle({ plate: "أ ب ج ١٢٣٤" });
  assert.equal(clash.ok, false);
  assert.equal(clash.errors.plate, "الرقم ده مسجل لعربية تانية");
  const spaced = store.addVehicle({ plate: "ابج1234" });
  assert.equal(spaced.ok, false);
});

test("deleting a vehicle takes its loads with it and reports the count", () => {
  const store = freshStore();
  const { typeId, vehicleId } = seed(store);
  store.addLoad({ date: "23/12/2026", vehicleId, supplyTypeId: typeId, qty: "10" });
  store.addLoad({ date: "22/12/2026", vehicleId, supplyTypeId: typeId, qty: "5" });
  assert.equal(store.loads().length, 2);
  const result = store.deleteVehicle(vehicleId);
  assert.equal(result.loads, 2);
  assert.equal(store.loads().length, 0);
  assert.equal(store.vehicles().length, 0);
});

test("a supply type in use cannot be deleted", () => {
  const store = freshStore();
  const { typeId, vehicleId } = seed(store);
  store.addLoad({ date: "23/12/2026", vehicleId, supplyTypeId: typeId, qty: "10" });
  const refused = store.deleteSupplyType(typeId);
  assert.equal(refused.ok, false);
  assert.equal(refused.used, 1);
  assert.equal(store.supplyTypes().length, 1);
});

test("reports add up: per vehicle, per type and the total agree", () => {
  const store = freshStore();
  const sand = store.addSupplyType("تربة ورمال").id;
  const stone = store.addSupplyType("سن").id;
  const v1 = store.addVehicle({ plate: "1111" }).id;
  const v2 = store.addVehicle({ plate: "2222" }).id;
  const rows = [
    ["2026-12-01", v1, sand, "12.5"],
    ["2026-12-01", v2, stone, "7"],
    ["2026-12-02", v1, stone, "0.333"],
    ["2026-12-03", v2, sand, "18"]
  ];
  rows.forEach(([date, vehicleId, supplyTypeId, qty]) => {
    assert.equal(store.addLoad({ date, vehicleId, supplyTypeId, qty }).ok, true);
  });
  const all = store.loads();
  const total = store.totals(all);
  assert.equal(total.count, 4);
  assert.equal(total.qty, 12500 + 7000 + 333 + 18000);

  const perVehicle = store.byVehicle(all);
  const perType = store.bySupplyType(all);
  assert.equal(perVehicle.reduce((sum, row) => sum + row.qty, 0), total.qty);
  assert.equal(perType.reduce((sum, row) => sum + row.qty, 0), total.qty);
  assert.equal(perVehicle.reduce((sum, row) => sum + row.count, 0), total.count);

  const december = store.filterLoads({ from: "2026-12-01", to: "2026-12-31" });
  assert.equal(december.length, 4);
  const single = store.filterLoads({ from: "2026-12-02", to: "2026-12-02" });
  assert.equal(single.length, 1);
  const none = store.filterLoads({ from: "2027-01-01", to: "2027-01-31" });
  assert.equal(none.length, 0);
});

test("search by plate ignores spaces, letter variants and Arabic digits", () => {
  assert.equal(F.matches("أ ب ج 1234", "ابج"), true);
  assert.equal(F.matches("أ ب ج 1234", "أ ب ج"), true);
  assert.equal(F.matches("أ ب ج ١٢٣٤", "1234"), true);
  assert.equal(F.matches("أ ب ج 1234", "1234"), true);
  assert.equal(F.matches("أ ب ج 1234", " 1234 "), true);
  assert.equal(F.matches("س ص ع 9087", "1234"), false);
  assert.equal(F.matches("أ ب ج 1234", ""), true);
  assert.equal(F.matches("ق ر 8877 مقطورة كبيرة", "مقطورة"), true);
});

test("the loads filter combines the plate search with the other filters", () => {
  const store = freshStore();
  const sand = store.addSupplyType("تربة ورمال").id;
  const stone = store.addSupplyType("سن").id;
  const one = store.addVehicle({ plate: "أ ب ج 1234" }).id;
  const two = store.addVehicle({ plate: "س ص ع 9087" }).id;
  store.addLoad({ date: "2026-12-01", vehicleId: one, supplyTypeId: sand, qty: "10" });
  store.addLoad({ date: "2026-12-02", vehicleId: one, supplyTypeId: stone, qty: "5" });
  store.addLoad({ date: "2026-12-02", vehicleId: two, supplyTypeId: sand, qty: "7" });

  assert.equal(store.filterLoads({ text: "1234" }).length, 2);
  assert.equal(store.filterLoads({ text: "1234", supplyTypeId: stone }).length, 1);
  assert.equal(store.filterLoads({ text: "1234", from: "2026-12-02", to: "2026-12-02" }).length, 1);
  assert.equal(store.filterLoads({ text: "9087" }).length, 1);
  assert.equal(store.filterLoads({ text: "ابج" }).length, 2, "Arabic letters without hamza must match");
  assert.equal(store.filterLoads({ text: "٩٠٨٧" }).length, 1, "Arabic-Indic digits must match");
});

test("a supply type added later is usable at once and shows up in the reports", () => {
  const store = freshStore();
  const vehicle = store.addVehicle({ plate: "1111" }).id;
  const created = store.addSupplyType("ردم ودفان");
  assert.equal(created.ok, true);
  assert.equal(store.supplyTypeById(created.id).name, "ردم ودفان");
  store.addLoad({ date: "2026-12-05", vehicleId: vehicle, supplyTypeId: created.id, qty: "3" });
  const rows = store.bySupplyType(store.filterLoads({ from: "2026-12-01", to: "2026-12-31" }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, "ردم ودفان");
  assert.equal(rows[0].qty, 3000);
});

test("a type added for a vehicle that only allows some types is allowed on it", () => {
  const store = freshStore();
  const stone = store.addSupplyType("سن").id;
  const vehicle = store.addVehicle({ plate: "2222", supplyTypeIds: [stone] }).id;
  const created = store.addSupplyType("رمل");
  store.allowTypeForVehicle(vehicle, created.id);
  assert.equal(store.vehicleById(vehicle).supplyTypeIds.length, 2);
  assert.equal(store.typesForVehicle(vehicle).length, 2);
  assert.equal(store.typesForVehicle(null).length, 2);
});

test("loads group by date, newest first", () => {
  const store = freshStore();
  const { typeId, vehicleId } = seed(store);
  store.addLoad({ date: "2026-12-01", vehicleId, supplyTypeId: typeId, qty: "5" });
  store.addLoad({ date: "2026-12-03", vehicleId, supplyTypeId: typeId, qty: "6" });
  store.addLoad({ date: "2026-12-01", vehicleId, supplyTypeId: typeId, qty: "7" });
  const groups = store.groupByDate(store.loads());
  assert.equal(groups.length, 2);
  assert.equal(groups[0].date, "2026-12-03");
  assert.equal(groups[1].date, "2026-12-01");
  assert.equal(groups[1].count, 2);
  assert.equal(groups[1].qty, 12000);
});

test("state survives a reload and a corrupt store is kept, not deleted", () => {
  const app = loadApp();
  app.H.store.load();
  app.H.store.addSupplyType("تربة");
  app.H.store.addVehicle({ plate: "9999" });
  const raw = app.storage.getItem(app.H.store.KEY);
  assert.ok(raw.includes("9999"));

  const broken = loadApp();
  broken.storage.setItem(broken.H.store.KEY, "{not json");
  broken.H.store.load();
  assert.equal(broken.H.store.issue(), "unreadable");
  assert.equal(broken.H.store.vehicles().length, 0);
  assert.equal(broken.storage.getItem(broken.H.store.RAW_KEY), "{not json");
});

/* ------------------------------------------------------------- legacy import */

const OLD_RECORDS = [
  {
    id: "old-1",
    plateNumber: "أ ب ج ١٢٣٤",
    capacityM3: 20,
    trailerNumber: "ط ر 5678",
    trailerCapacityM3: 8,
    supplyTypes: ["تربة ورمال", "سن ومواد تكسير"],
    notes: "من التطبيق القديم",
    createdAt: "2026-11-07T10:00:00.000Z",
    updatedAt: "2026-11-07T10:00:00.000Z",
    version: 1
  },
  { id: "old-2", plateNumber: "س ص ع 9087", supplyTypes: [] }
];

test("the old backup is detected in every shape it can arrive in", () => {
  const shapes = [
    OLD_RECORDS,
    { records: OLD_RECORDS },
    { exportedAt: "2026-11-07", records: OLD_RECORDS },
    { data: { records: OLD_RECORDS } },
    { key: "@hamoola/fleet-records:v1", value: JSON.stringify(OLD_RECORDS) },
    { "@hamoola/fleet-records:v1": JSON.stringify(OLD_RECORDS) },
    [["@hamoola/fleet-records:v1", JSON.stringify(OLD_RECORDS)]]
  ];
  for (const shape of shapes) {
    assert.equal(H.legacy.detect(shape), "legacy", JSON.stringify(shape).slice(0, 60));
    assert.equal(H.legacy.extractRecords(shape, 0).length, 2);
  }
  assert.equal(H.legacy.detect({ hello: "world" }), "unknown");
  assert.equal(H.legacy.detect({ format: "hamoola-backup", data: { vehicles: [], loads: [] } }), "backup-v2");
});

test("importing the old records keeps the plate, capacity, trailer and types", () => {
  const store = freshStore();
  const report = store.app.H.legacy.importRecords(OLD_RECORDS);
  assert.equal(report.added, 2);
  assert.equal(report.skipped, 0);
  assert.equal(report.typesAdded, 2);

  const vehicles = store.vehicles();
  assert.equal(vehicles.length, 2);
  const first = vehicles[0];
  assert.equal(first.plate, "أ ب ج 1234");
  assert.equal(first.capacity, 20000);
  assert.equal(first.trailerNo, "ط ر 5678");
  assert.equal(first.trailerCapacity, 8000);
  assert.equal(first.notes, "من التطبيق القديم");
  assert.equal(first.supplyTypeIds.length, 2);
  assert.equal(store.supplyTypeName(first.supplyTypeIds[0]), "تربة ورمال");
});

test("importing twice adds nothing and never overwrites an existing vehicle", () => {
  const store = freshStore();
  store.app.H.legacy.importRecords(OLD_RECORDS);
  store.updateVehicle(store.vehicles()[0].id, {
    plate: "أ ب ج 1234",
    capacity: "25",
    trailerNo: "",
    trailerCapacity: "",
    status: "stopped",
    supplyTypeIds: [],
    notes: "معدلة بعد الاستيراد"
  });
  const second = store.app.H.legacy.importRecords(OLD_RECORDS);
  assert.equal(second.added, 0);
  assert.equal(second.skipped, 2);
  assert.equal(store.vehicles().length, 2);
  assert.equal(store.vehicles()[0].capacity, 25000);
  assert.equal(store.vehicles()[0].notes, "معدلة بعد الاستيراد");
});

test("importing through the file path reports what happened", () => {
  const store = freshStore();
  const ok = store.app.H.legacy.importJSON(JSON.stringify({ records: OLD_RECORDS }));
  assert.equal(ok.ok, true);
  assert.equal(ok.kind, "legacy");
  assert.match(ok.message, /2 عربية جديدة/);
  assert.equal(store.vehicles().length, 2);

  const broken = store.app.H.legacy.importJSON("{oops");
  assert.equal(broken.ok, false);
  assert.equal(broken.code, "json");

  const unknown = store.app.H.legacy.importJSON(JSON.stringify({ something: [1, 2, 3] }));
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, "shape");
});

test("a backup taken by this app restores every record", () => {
  const store = freshStore();
  const { typeId, vehicleId } = seed(store);
  store.addLoad({ date: "2026-12-23", vehicleId, supplyTypeId: typeId, qty: "12.5" });
  const text = JSON.stringify(store.exportPayload());

  const other = freshStore();
  const restored = other.app.H.legacy.importJSON(text);
  assert.equal(restored.ok, true);
  assert.equal(restored.kind, "backup-v2");
  assert.equal(other.vehicles().length, 1);
  assert.equal(other.loads().length, 1);
  assert.equal(other.loads()[0].qty, 12500);
});
