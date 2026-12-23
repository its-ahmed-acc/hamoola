# CHANGELOG.md

## 2.0.3 - 2026-12-23

Fixed, from what he hit on the phone
- «أنواع التوريد» in البيانات went to الرئيسية instead of the types screen: the row
  called a tab route that does not exist, so the router fell back to home. It
  now opens the types screen, and the types screen carries a visible
  «إضافة نوع توريد» button under the list as well as the one in the app bar.
- The load form no longer focuses a field when it opens. On the phone that
  opened the keyboard as the sheet appeared, and the first back press then
  closed the sheet, which looks exactly like "the add button does nothing".
- The sheet overlay is sized with top/bottom/inset-inline instead of the `inset`
  shorthand, which older WebViews ignore, leaving the sheet off screen.
- A thrown error now shows a short toast instead of failing silently.

Added
- Search by plate on التكعيبات and on العربيات, matching Arabic letters and
  digits in any form and ignoring spaces, combined with the existing filters.
- A flow gate (`tools/flow-check.mjs`) that taps the real add buttons: both on
  الرئيسية, the one in the app bar, the types path from البيانات, a vehicle and a
  load, then reloads the page and proves each record persisted. It runs in
  check.sh and in CI.

## 2.0.1 - 2026-12-23

Added
- التقارير tab: period (this month, last month, last 7 days, all, custom from/to),
  a per-vehicle table and a per-supply-type table, each with a total row.
- The Excel export takes the chosen period, writes it into the subtitle row and
  into the file name, and exports only that period's loads.

Changed
- `build.sh` takes versionName and versionCode from package.json, so a local
  build and a CI build of the same commit carry the same version.

## 2.0.0 - 2026-12-23

First build of the rebuild. Replaces the Expo/React Native 1.0.1 app that Manus
generated, which had no source available.

Added
- Vehicle register: plate, capacity in m³, trailer number and capacity, status,
  allowed supply types, notes.
- Loads (تكعيبات): date, vehicle, supply type, quantity in m³, notes. Grouped by
  day, newest first, with a period filter and a vehicle / supply-type filter.
- Supply type master.
- Data screen: JSON backup, restore, Excel export, import of the old app's
  backup, clear all data.
- Excel export with a merged title, styled header, borders, column widths, a
  frozen header, RTL sheets, number formats and a totals row.
- Import of the old app's records from every shape its backup can take,
  including the raw `@hamoola/fleet-records:v1` storage value.
- Arabic RTL interface on the amber identity, dense lists, 44px targets,
  dd/mm/yyyy dates, exact quantities in thousandths.

Not in this build
- The reports screen (per vehicle, per period, per supply type). The
  aggregation behind it is written and tested; the screen is next.
- Money of any kind, by the user's instruction.

Known
- The APK is signed with a new key, so installing over 1.0.1 needs a backup,
  uninstall, install, restore.
