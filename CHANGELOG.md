# CHANGELOG.md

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
