# حمولة

سجل العربيات والتكعيبات. تطبيق أندرويد يعمل من غير إنترنت: تسجل العربية
(الرقم والسعة والمقطورة)، وتسجل كل تكعيبة (التاريخ والعربية ونوع التوريد
والكمية)، وتصدّر Excel أو نسخة احتياطية.

## Build

```sh
npm install          # dev dependencies only (exceljs, puppeteer-core)
./check.sh           # every gate: docs, secrets, design, imports, syntax, unit, layout, apk
./build.sh           # the signed APK lands in build/
```

`build.sh` needs an Android SDK (`ANDROID_HOME`) with build-tools and a platform,
and a JDK with `javac`. The first local run creates a signing key in
`android/keystore/` (gitignored). CI supplies the key through repository
secrets.

## Layout

- `src/` the app itself: one page, plain scripts, no bundler, no network.
- `android/` the WebView shell.
- `tests/` node:test unit, property and Excel round-trip tests.
- `tools/browser-check.mjs` runs the app in Chrome at 375 and 320, checks for
  sideways scroll, clipped text and small tap targets, and writes renders.

## Data

Everything stays on the phone. No INTERNET permission, no account, no sync.
Exports go to `Download/حمولة`. The old app's backup imports as is.
