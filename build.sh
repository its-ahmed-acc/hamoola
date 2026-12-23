#!/usr/bin/env bash
# build.sh - builds the signed release APK with the Android build tools directly.
# No Gradle, no plugin resolution: aapt2 -> javac -> d8 -> zipalign -> apksigner.
# The same script runs locally and on the GitHub runner.
#
#   ./build.sh                 build and sign
#   VERSION_NAME=2.0.1 VERSION_CODE=20001 ./build.sh
#
# Signing: HAMOOLA_KEYSTORE, HAMOOLA_STORE_PASSWORD, HAMOOLA_KEY_ALIAS,
# HAMOOLA_KEY_PASSWORD from the environment win; otherwise android/keystore/
# is used (gitignored) and created on first run.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

# The version comes from package.json so a local build and a CI build of the
# same commit carry the same versionName and versionCode.
PKG_VERSION="$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' package.json | head -1)"
PKG_VERSION="${PKG_VERSION:-2.0.1}"
VERSION_NAME="${VERSION_NAME:-$PKG_VERSION}"
IFS=. read -r V_MAJOR V_MINOR V_PATCH <<< "$PKG_VERSION"
VERSION_CODE="${VERSION_CODE:-$(( V_MAJOR * 10000 + V_MINOR * 100 + V_PATCH ))}"
OUT="$ROOT/build"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK" ] && [ -d /workspace/toolchain ]; then SDK=/workspace/toolchain; fi
if [ -z "$SDK" ]; then
  echo "build.sh: set ANDROID_HOME to an Android SDK" >&2
  exit 1
fi

BT="$(find "$SDK" -maxdepth 4 -type f -name aapt2 2>/dev/null | while read -r f; do dirname "$f"; done | sort -V | tail -1)"
PLATFORM="$(find "$SDK" -maxdepth 4 -type f -name android.jar 2>/dev/null | while read -r f; do dirname "$f"; done | sort -V | tail -1)"
if [ -z "$BT" ] || [ -z "$PLATFORM" ]; then
  echo "build.sh: build-tools or platform not found under $SDK" >&2
  exit 1
fi

JAVAC="${JAVAC:-}"
if [ -z "$JAVAC" ]; then
  if command -v javac >/dev/null 2>&1; then
    JAVAC="javac"
  else
    for candidate in "$SDK"/jdk-*/bin/javac /workspace/toolchain/jdk-*/bin/javac; do
      if [ -x "$candidate" ]; then JAVAC="$candidate"; break; fi
    done
  fi
fi
if [ -z "$JAVAC" ]; then
  echo "build.sh: no javac found (set JAVAC)" >&2
  exit 1
fi
KEYTOOL="${KEYTOOL:-}"
if [ -z "$KEYTOOL" ]; then
  if command -v keytool >/dev/null 2>&1; then
    KEYTOOL="keytool"
  elif [ -x "$(dirname "$JAVAC")/keytool" ]; then
    KEYTOOL="$(dirname "$JAVAC")/keytool"
  else
    for candidate in "$SDK"/jdk-*/bin/keytool /workspace/toolchain/jdk-*/bin/keytool; do
      if [ -x "$candidate" ]; then KEYTOOL="$candidate"; break; fi
    done
  fi
fi

echo "build.sh: build-tools $(basename "$BT"), platform $(basename "$PLATFORM")"

rm -rf "$OUT"
mkdir -p "$OUT/assets/www" "$OUT/gen" "$OUT/classes" "$OUT/dex"

# ---------------------------------------------------------------- assets
cp src/index.html "$OUT/assets/www/"
cp -r src/styles src/js src/vendor "$OUT/assets/www/"
if [ ! -f "$OUT/assets/www/vendor/exceljs.min.js" ]; then
  echo "build.sh: src/vendor/exceljs.min.js is missing" >&2
  exit 1
fi

# ---------------------------------------------------------------- resources
"$BT/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/app-unsigned.apk" \
  -I "$PLATFORM/android.jar" \
  --manifest android/AndroidManifest.xml \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  "$OUT/res.zip"

# ---------------------------------------------------------------- java
find android/java "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
"$JAVAC" -encoding UTF-8 -nowarn -d "$OUT/classes" -classpath "$PLATFORM/android.jar" @"$OUT/sources.txt"
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
"$BT/d8" --release --min-api 24 --lib "$PLATFORM/android.jar" --output "$OUT/dex" @"$OUT/classes.txt"

(cd "$OUT" && zip -q -j app-unsigned.apk dex/classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"

# ---------------------------------------------------------------- signing
KEYSTORE="${HAMOOLA_KEYSTORE:-$ROOT/android/keystore/hamoola-release.jks}"
PROPS="$ROOT/android/keystore/keystore.properties"
ALIAS="${HAMOOLA_KEY_ALIAS:-hamoola}"
STORE_PASS="${HAMOOLA_STORE_PASSWORD:-}"
KEY_PASS="${HAMOOLA_KEY_PASSWORD:-}"

mkdir -p "$ROOT/android/keystore"
if [ -z "$STORE_PASS" ] && [ -f "$PROPS" ]; then
  # shellcheck disable=SC1090
  . "$PROPS"
  STORE_PASS="${storePassword:-}"
  KEY_PASS="${keyPassword:-$STORE_PASS}"
  ALIAS="${alias:-$ALIAS}"
fi
if [ -z "$STORE_PASS" ]; then
  STORE_PASS="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
  KEY_PASS="$STORE_PASS"
  umask 077
  printf 'storePassword=%s\nkeyPassword=%s\nalias=%s\n' "$STORE_PASS" "$KEY_PASS" "$ALIAS" > "$PROPS"
  umask 022
fi
if [ ! -f "$KEYSTORE" ]; then
  "$KEYTOOL" -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias "$ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass "$STORE_PASS" -keypass "$KEY_PASS" \
    -dname "CN=Hamoola, O=Hamoola, L=Alexandria, C=EG" >/dev/null 2>&1
  echo "build.sh: created signing key at $KEYSTORE (gitignored)"
fi

APK="$OUT/hamoola-$VERSION_NAME.apk"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$ALIAS" \
  --ks-pass "pass:$STORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --min-sdk-version 24 \
  --out "$APK" \
  "$OUT/app-aligned.apk"
"$BT/apksigner" verify --min-sdk-version 24 "$APK"

rm -f "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk" "$OUT/res.zip"
echo "build.sh: $APK"
echo "build.sh: $(du -h "$APK" | cut -f1) sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
