#!/usr/bin/env bash
# Builds the app for the iOS simulator, unsigned, from the generated ios/
# project, and prints the path of the .app. Nothing else goes to stdout.
#
# It is a Release build, so the JavaScript is inside the app and no Metro server
# or dev menu shows up in the screenshots.
set -euo pipefail
cd "$(dirname "$0")/../.."

workspace=$(ls -d ios/*.xcworkspace | head -1)
scheme=$(basename "$workspace" .xcworkspace)
log=build/ios-build.log
mkdir -p build

if ! xcodebuild \
  -workspace "$workspace" \
  -scheme "$scheme" \
  -configuration Release \
  -sdk iphonesimulator \
  -destination "generic/platform=iOS Simulator" \
  -derivedDataPath build/ios \
  ARCHS=arm64 \
  CODE_SIGNING_ALLOWED=NO > "$log" 2>&1; then
  # The log is thousands of lines of warnings, so only the errors are shown.
  { grep -nE "error:|BUILD FAILED" "$log" | head -40 || true; tail -20 "$log"; } >&2
  echo "The build failed. The whole log is in $PWD/$log" >&2
  exit 1
fi

app=$(ls -d build/ios/Build/Products/Release-iphonesimulator/*.app | head -1)
echo "$PWD/$app"
