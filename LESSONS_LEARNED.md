# LESSONS_LEARNED.md

Newest first. Every entry states the mistake, the general rule, and the gate or
test that now catches it.

## 1. A `vm` context breaks libraries that use `instanceof`

**What happened.** The Excel test failed with every cell empty. ExcelJS writes
`row.values` only when the argument is `instanceof Array`, and an array created
inside a `node:vm` context has a different `Array.prototype` than the one the
library captured. The setter silently treated the array as an object of keys and
wrote nothing.

**Rule.** Test the same code in the same realm it ships in. Load browser modules
with `new Function(...)` in the host realm, not with `vm.runInContext`.

**Caught by.** `tests/helpers.mjs` and the round-trip assertions in
`tests/xlsx.test.mjs`, which read the produced file back.

## 2. `[hidden]` loses to a component's own `display`

**What happened.** The back button stayed visible on the home screen because
`.iconbtn { display: inline-flex }` outranks the user agent's `[hidden]` rule.

**Rule.** A design system that sets `display` on a component must also ship
`[hidden] { display: none !important; }` in its tokens.

**Caught by.** The render review at 375, and now `tools/browser-check.mjs`
asserts the appbar back button is absent on a tab screen.

## 3. A native date input does not honour the requested format

**What happened.** `<input type="date">` rendered `12/23/2026` because the device
locale decides the order, while the app's own lists print `dd/mm/yyyy`.

**Rule.** When the format is a requirement, own the field: a text input with
`inputmode="numeric"` and one parser that accepts `23/12/2026`, `23-12-2026`,
`23122026` and Arabic digits.

**Caught by.** `tests/core.test.mjs` ("dates are written dd/mm/yyyy and read
back") and the 375 render of the load form.

## 4. `set -euo pipefail` plus a glob that matches nothing kills the script

**What happened.** `build.sh` exited 1 with no output: `ls platforms/android-*`
printed an error for the unmatched glob, `pipefail` propagated it, and `set -e`
ended the script before its first log line.

**Rule.** In a build script, never let a discovery command fail the build:
search with `find`, or append `|| true`. And make the first line of a script a
log line so a silent exit is impossible.

**Caught by.** The script's first output line is now `build.sh: build-tools ...`,
which the `apk` gate prints.

## 5. ExcelJS reads `autoFilter` back as a range string

**What happened.** The test asserted `sheet.autoFilter.from.row`; the reader
returns `"A3:E6"`.

**Rule.** Assert on what the reader actually produces. A round-trip test is only
worth anything if its expectations come from the reader's real output, not from
the writer's input shape.
