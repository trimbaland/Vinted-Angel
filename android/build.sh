#!/bin/sh
# Builds the app without Gradle. Usage: ANDROID_HOME=... KEYSTORE=... KEYPASS=... android/build.sh out.apk
# The signing key is not in this repository. Updates only install over the old app if signed with the same key.
set -eu
cd "$(dirname "$0")"
BT=$ANDROID_HOME/build-tools/35.0.0 JAR=$ANDROID_HOME/platforms/android-35/android.jar W=$(mktemp -d)
mkdir "$W/assets" "$W/classes"
cp assets/* ../extension/engine.js ../extension/parse.js ../extension/searches.js "$W/assets"
"$BT/aapt2" compile --dir res -o "$W/res.zip"
"$BT/aapt2" link -o "$W/a.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$W/assets" --java "$W" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "${VERSION:-1}" --version-name "1.${VERSION:-1}" "$W/res.zip"
javac -nowarn -source 17 -target 17 -classpath "$JAR" -d "$W/classes" "$W"/app/vintedangel/R.java src/app/vintedangel/*.java
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$W" $(find "$W/classes" -name '*.class')
(cd "$W" && zip -q a.apk classes.dex)
"$BT/zipalign" -f 4 "$W/a.apk" "$W/b.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out "$1" "$W/b.apk"
rm -r "$W"
