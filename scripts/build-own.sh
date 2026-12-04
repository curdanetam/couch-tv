#!/bin/sh
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@21}
export ANDROID_HOME=${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}
export COUCHTV_KEYSTORE="$HOME/Library/Application Support/couch-tv/release.keystore"
export COUCHTV_KEY_ALIAS=couchtv
COUCHTV_KEYSTORE_PASSWORD=$(security find-generic-password -s couch-tv-signing-password -w)
export COUCHTV_KEYSTORE_PASSWORD
if [ ! -f "$ROOT/remote/dist/index.html" ]; then
  (cd "$ROOT/remote" && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent)
fi
mkdir -p "$ROOT/dist"
"$ROOT/tv-home/android/gradlew" -p "$ROOT/on-tv/android" --no-daemon -q assembleGithubWatch -PupdateRepo=curdanetam/couch-tv -PownBuild=${OWN_BUILD:-1}
cp "$ROOT/on-tv/android/app/build/outputs/apk/github/watch/app-github-watch.apk" "$ROOT/dist/couch-tv-ontv-watch.apk"
"$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --print-certs "$ROOT/dist/couch-tv-ontv-watch.apk" | grep -i "SHA-256"
echo "$ROOT/dist/couch-tv-ontv-watch.apk"
