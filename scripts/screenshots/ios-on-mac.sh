#!/usr/bin/env bash
# Makes every App Store screenshot on a Mac, the same way the iOS Screenshots
# workflow does:
#
#   bash scripts/screenshots/ios-on-mac.sh
#
# The finished images land in screenshots/, one folder a device. It checks what
# the Mac has first, and lists anything missing without installing it.
set -euo pipefail
cd "$(dirname "$0")/../.."

if [ "$(uname)" != Darwin ]; then
  echo "This needs a Mac: the iPhone and iPad simulators only run there." >&2
  exit 1
fi

export PATH="$HOME/.maestro/bin:$PATH"
missing=()
need() { missing+=("$1"); }

if ! version=$(xcodebuild -version 2>/dev/null | awk 'NR == 1 { print $2 }') || [ -z "$version" ]; then
  need "Xcode: install it from the App Store, open it once, then run
     sudo xcode-select -s /Applications/Xcode.app
     sudo xcodebuild -license accept"
else
  major=${version%%.*}
  minor=$(echo "$version.0" | cut -d. -f2)
  if [ "$major" -lt 26 ] || { [ "$major" -eq 26 ] && [ "$minor" -lt 4 ]; }; then
    need "Xcode 26.4 or later (this is $version)"
  elif ! xcrun simctl list devices available | grep "iPhone" > /dev/null; then
    need "The iOS simulator: xcodebuild -downloadPlatform iOS"
  fi
fi
wanted=$(tr -d 'v \r\n' < .nvmrc)
wanted=${wanted%%.*}
node_major=$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)
[ "$node_major" -ge "$wanted" ] || need "Node.js $wanted or later: brew install node"
command -v pod > /dev/null || need "CocoaPods: brew install cocoapods"
# macOS has a java command that only says Java isn't installed, so run it.
java -version > /dev/null 2>&1 || need "Java: brew install --cask temurin@17"
command -v maestro > /dev/null || need "Maestro: curl -fsSL https://get.maestro.mobile.dev | bash"
[ -n "${CHROME_PATH:-}" ] || [ -d "/Applications/Google Chrome.app" ] ||
  need "Google Chrome: brew install --cask google-chrome"

if [ ${#missing[@]} -gt 0 ]; then
  echo "Install these first, then run this again (brew is from https://brew.sh):" >&2
  printf ' - %s\n' "${missing[@]}" >&2
  exit 1
fi

echo "== Installing packages"
npm ci
echo "== Generating the iOS project"
npx expo prebuild --platform ios --no-install
(cd ios && pod install)
echo "== Building the app"
APP_PATH=$(bash scripts/screenshots/build-ios.sh)
export APP_PATH
export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_DRIVER_STARTUP_TIMEOUT=${MAESTRO_DRIVER_STARTUP_TIMEOUT:-180000}

rm -rf screenshots/plain
failed=()
make_set() {
  echo "== $2"
  if bash scripts/screenshots/capture-ios.sh "$1" "screenshots/plain/$2"; then
    node scripts/screenshots/frame.mjs "$2" "screenshots/plain/$2" "screenshots/$2"
  else
    failed+=("$2")
  fi
}
make_set 'iPhone [0-9]+ Pro Max' iphone-6.9
make_set 'iPhone [0-9]+ Pro$' iphone-6.3
make_set 'iPad Pro 13-inch' ipad-13

if [ ${#failed[@]} -gt 0 ]; then
  echo "These didn't finish: ${failed[*]}. See failure.png in screenshots/plain." >&2
  exit 1
fi
echo "Done. The images are in $PWD/screenshots"
open screenshots
