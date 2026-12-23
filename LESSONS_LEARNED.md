# LESSONS_LEARNED.md

Newest first. Every entry states the mistake, the general rule, and the gate or
test that now catches it.

## 1. A router that falls back to home hides a dead link

**What happened.** The «أنواع التوريد» row called `go('types')`, but `types` is a
stacked screen, not a tab. `tabById` fell back to the first tab, so the row
silently navigated to الرئيسية. He reported it as "adding does not work".

**Rule.** A router must never resolve an unknown route to a default screen: an
unknown route is a bug, and falling back hides it. Stacked screens are opened
through a stack push, never through the tab route. A link is proven by a test
that taps it and asserts the destination screen, not by reading the handler.

**Caught by.** `tools/flow-check.mjs`, which is part of `check.sh`: it clicks the
row and asserts the types screen and its app bar title.

## 2. Auto-focusing a field in a sheet costs the user a back press

**What happened.** Opening a form sheet focused its first field, the soft
keyboard covered the sheet, and the next back press closed the sheet. On the
phone that reads as "the button does nothing".

**Rule.** Never focus a field on open. The user taps the field he wants.

**Caught by.** The flow gate asserts the form is on screen after the tap.

## 3. `min-height: 100vh` on the app shell lets content push the tab bar off screen

**What happened.** The reports screen was taller than the viewport, so the shell
grew with it, the document scrolled instead of the content area, and the fixed
tab bar and the export button sat below the fold.

**Rule.** A mobile shell is exactly one viewport tall (`height: 100dvh;
overflow: hidden`) and its single content area scrolls. `min-height` on the
shell is a bug that only shows on a long screen.

**Caught by.** The layout gate now asserts that a below-the-fold control is
reachable because the content area scrolls, and it renders the reports screen
scrolled to its end.

## 4. A horizontally scrolling chip row cuts labels

**What happened.** The period chips scrolled sideways and cut «مخصص» in half at
375 and worse at 320, which reads as a broken screen.

**Rule.** Filter chips wrap onto a second row instead of scrolling. Never put a
label in a container that can clip it.

**Caught by.** The layout gate fails on any chip whose box leaves its row, and
the reports chips were shortened and tightened until all five fit at 320.

## 5. A `vm` context breaks libraries that use `instanceof`

**What happened.** The Excel test failed with every cell empty. ExcelJS writes
`row.values` only when the argument is `instanceof Array`, and an array created
inside a `node:vm` context has a different `Array.prototype` than the one the
library captured. The setter silently treated the array as an object of keys and
wrote nothing.

**Rule.** Test the same code in the same realm it ships in. Load browser modules
with `new Function(...)` in the host realm, not with `vm.runInContext`.

**Caught by.** `tests/helpers.mjs` and the round-trip assertions in
`tests/xlsx.test.mjs`, which read the produced file back.

## 6. `[hidden]` loses to a component's own `display`

**What happened.** The back button stayed visible on the home screen because
`.iconbtn { display: inline-flex }` outranks the user agent's `[hidden]` rule.

**Rule.** A design system that sets `display` on a component must also ship
`[hidden] { display: none !important; }` in its tokens.

**Caught by.** The render review at 375, and now `tools/browser-check.mjs`
asserts the appbar back button is absent on a tab screen.

## 7. A native date input does not honour the requested format

**What happened.** `<input type="date">` rendered `12/23/2026` because the device
locale decides the order, while the app's own lists print `dd/mm/yyyy`.

**Rule.** When the format is a requirement, own the field: a text input with
`inputmode="numeric"` and one parser that accepts `23/12/2026`, `23-12-2026`,
`23122026` and Arabic digits.

**Caught by.** `tests/core.test.mjs` ("dates are written dd/mm/yyyy and read
back") and the 375 render of the load form.

## 8. `set -euo pipefail` plus a glob that matches nothing kills the script

**What happened.** `build.sh` exited 1 with no output: `ls platforms/android-*`
printed an error for the unmatched glob, `pipefail` propagated it, and `set -e`
ended the script before its first log line.

**Rule.** In a build script, never let a discovery command fail the build:
search with `find`, or append `|| true`. And make the first line of a script a
log line so a silent exit is impossible.

**Caught by.** The script's first output line is now `build.sh: build-tools ...`,
which the `apk` gate prints.

## 9. ExcelJS reads `autoFilter` back as a range string

**What happened.** The test asserted `sheet.autoFilter.from.row`; the reader
returns `"A3:E6"`.

**Rule.** Assert on what the reader actually produces. A round-trip test is only
worth anything if its expectations come from the reader's real output, not from
the writer's input shape.
