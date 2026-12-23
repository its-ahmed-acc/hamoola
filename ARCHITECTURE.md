# ARCHITECTURE.md

حمولة is an offline Android app that records what each truck carried: the
vehicle register, the loads (تكعيبات) and the reports and exports that come out
of them. It replaces the Expo/React Native 1.0.1 build that Manus generated,
keeping that app's storage key and backup format so existing records survive.

## 1. Shape of the system

```
src/                     the whole app, plain ES5-friendly scripts, no bundler
  index.html             one page, RTL, loads the scripts in order
  styles/tokens.css      every colour, space and radius (the only file with raw values)
  styles/app.css         layout and components, logical properties only
  js/format.js           quantities (integer thousandths), dates (dd/mm/yyyy), plate keys
  js/store.js            state, persistence, validation, aggregation
  js/legacy.js           reading the old app's backup and AsyncStorage shape
  js/xlsx.js             the Excel workbook (ExcelJS), styled, RTL, frozen header
  js/ui.js               DOM helpers, sheet, toast, file in/out
  js/screens.js          home, loads, vehicles, vehicle detail, types, data + forms
  js/app.js              router, tab bar, boot
  vendor/exceljs.min.js  ExcelJS 4.4.0 browser build, vendored (no network at runtime)
android/                 the Android shell: one activity, one WebView
  AndroidManifest.xml    no INTERNET permission at all
  java/.../MainActivity.java  WebView setup, file save bridge, file picker, back key
  res/                   label, theme, adaptive icon built from the old app's icon
build.sh                 aapt2 -> javac -> d8 -> zipalign -> apksigner
tests/                   node:test unit, property and Excel round-trip tests
tools/browser-check.mjs  drives the real app in Chrome at 375 and 320
```

The APK is the web app in `src/` inside a single WebView. That choice keeps the
build reproducible with the Android build tools alone (no Gradle, no Metro, no
network at build time beyond npm) and keeps the app fully offline.

## 2. Invariants that must not break

1. **Quantities are integers in thousandths of a cubic metre.** 12.5 m³ is
   `12500`. Nothing stores a float quantity. `format.parseQty` and
   `format.formatQty` are the only places that know the written form, and
   `tests/core.test.mjs` proves the round trip and that sums are exact.
2. **Dates are stored ISO (`YYYY-MM-DD`) and shown `dd/mm/yyyy`.** Entry is a
   text field, not `<input type="date">`, because the native control follows the
   phone's locale and prints 12/23/2026 on an English device.
3. **The storage key stays `@hamoola/fleet-records:v1`-compatible in shape.**
   The new state lives under `hamoola:erp:v2`, but `legacy.js` still reads the
   old key, its array, and every wrapper the old app or a storage dump can put
   around it. Import only ever adds a plate that is not there yet.
4. **A corrupt store is never deleted.** The unreadable text is copied to
   `hamoola:erp:v2:unreadable` before the app starts empty, and the data screen
   says so.
5. **No network.** The manifest declares no INTERNET permission and no code
   calls fetch. Data leaves the phone only when the user exports a file.
6. **The Excel export reads its colours from `tokens.css`.** The workbook cannot
   drift from the UI because there is no second palette.
7. **«ملخص الأسطول» never appears** in the app or in an export. A test enforces it.

## 3. Data model

```
state = {
  version: 2,
  vehicles:    [{id, plate, capacity, trailerNo, trailerCapacity, status, supplyTypeIds[], notes, createdAt, updatedAt}],
  supplyTypes: [{id, name, createdAt}],
  loads:       [{id, date, vehicleId, supplyTypeId, qty, notes, createdAt, updatedAt}],
  meta:        {createdAt, updatedAt}
}
```

`capacity`, `trailerCapacity` and `qty` are thousandths. `status` is `active` or
`stopped`. Deleting a vehicle deletes its loads and reports how many. A supply
type in use cannot be deleted.

## 4. The build

`build.sh` compiles resources with `aapt2`, compiles the one Java class with
`javac`, dexes with `d8`, aligns with `zipalign` and signs with `apksigner`. It
finds build-tools and the platform under `$ANDROID_HOME` (or
`/workspace/toolchain`), and signs with `android/keystore/hamoola-release.jks`
(gitignored) or the keystore supplied through `HAMOOLA_KEYSTORE` and friends.
GitHub Actions runs the same script with the keystore stored in repository
secrets, so every CI build installs over the last one.

The signature is not Manus's, so installing 2.0.0 over 1.0.1 needs a backup,
uninstall, install, restore. The backup format is compatible both ways.

## 5. Deliberately out of scope

Money of any kind: no prices, invoices, payments, statements or vehicle
expenses. The user removed those modules from the plan, so no screen may show a
price or a total in money.

Period ranges are computed in `format.js` (`monthRange`, `prevMonthRange`,
`lastNDaysRange`) and are the only source of a report period; the reports screen
and the Excel export both take a `{from, to}` pair from there.
