# Simple Loan Calculator (Expo React Native)

A cross-platform loan calculator built with Expo + React Native (TypeScript).

It runs on Android and iOS, works fully offline, and stores data on the device only (no backend, no authentication). Store listing name is **SLC**.

## Features

- Home dashboard with the next repayment, current loan snapshot, and shortcuts
- Loan calculator with repayment frequencies: yearly, quarterly, monthly, fortnightly, weekly
- Advanced repayment options:
  - rate changes: any number of new rates, each after a set number of months or years, with the repayment recalculated so the loan still ends on time
  - an interest-only period at the start of the loan, followed by principal and interest
  - extra repayments (amount, frequency, start after months or years)
  - optional lump sum
  - offset savings, including optional recurring offset deposits
- Currency selection with symbols
- Principal / interest / fees / extra pie chart
- Loan balance comparison chart (baseline vs extra-repayment scenario)
- Yearly amortization grid
- Save, load, rename, delete, and reorder loan profiles
- Side-by-side comparison of two saved loans
- Unsaved work kept per loan: a new loan and each saved loan hold their own draft, so switching never loses anything
- Tools: extra repayments (regular and one-off), borrowing power (from an income, by the lending rules of 35 countries, or from a repayment), refinance check (with break-even), payoff planner for several loans, savings goal, compare, and a basic calculator with local history
- Repayment reminders: schedule, extra payments, rate changes, an interest-only period that switches to principal and interest when it ends, balance corrections to match the lender's figure, archive, and local notifications
- Damaged storage protection: data the app cannot read is set aside rather than overwritten, and the user is told
- Settings: light / dark / system theme, language, and reminder notification preferences
- Languages: English, Spanish, French, Portuguese (Brazil) and German. The app follows the phone's language unless one is chosen in Settings; numbers follow the phone's region, and new loans start in the currency that goes with the language unless one is chosen
- Backup and restore: save every loan, reminder and setting to a JSON file, restore one on another phone, or delete everything stored on the device
- Update prompts on Android: Google Play offers new versions in the app, downloads them in the background, and installs when the user taps Restart

## Tech Stack

- Expo SDK 58
- React Native 0.88
- TypeScript
- AsyncStorage for local persistence
- `victory-native` + `@shopify/react-native-skia` for charts
- `react-native-reanimated` and `react-native-gesture-handler` for chart gestures
- `expo-notifications` for local repayment alerts (development and production builds)
- `@react-native-community/datetimepicker` for reminder dates
- `react-native-format-currency` for currency formatting
- `expo-file-system` + `expo-sharing` for backup files

## Project Structure

- `App.tsx` — app shell, tabs, and screen routing
- `index.ts` — Expo entry
- `src/screens/` — Home, tools (extra repayments, borrowing power, refinance, payoff planner, savings goal, basic calculator), compare, reminders, settings; the loan and saved tabs live in `App.tsx`
- `src/components/` — form, charts, amortization grid, reminder cards, date picker
- `src/notifications/reminderNotifications.ts` — local notification scheduling
- `src/utils/loanMath.ts` — loan amortization
- `src/utils/reminderMath.ts` — reminder balances, catch-up, and extra payments
- `src/utils/profileCompare.ts` — saved-loan comparison
- `src/utils/loanDrafts.ts` — unsaved work, one slot per loan
- `src/utils/loanTools.ts` — borrowing power, refinance and extra repayment maths
- `src/utils/incomeBorrowing.ts` — borrowing power from income, costs and debts
- `src/utils/lendingRules.ts` — each country's lending limits, with sources and the date they were checked; review these before a release, as some change every few months
- `src/utils/payoffPlan.ts`, `src/utils/savingsGoal.ts` — payoff order and savings goal maths
- `src/utils/__tests__/`, `src/storage/__tests__/` — unit tests
- `src/storage/localState.ts` — AsyncStorage helpers
- `modules/play-updates/` — local Expo module wrapping Google Play In-App Updates (Android only)
- `src/updates/useAppUpdate.ts` — when to offer an update and when to ask for a restart
- `src/storage/backup.ts` — backup file format, validation and restore
- `src/storage/backupFile.ts` — writing, sharing and picking the backup file
- `src/i18n/` — text in each language (`locales/`) and the language list; `en.json` is the original, and a test fails if another file is missing a text, a placeholder or a lending figure
- `src/theme/` — light/dark tokens and theme provider
- `src/types/` — shared TypeScript types
- `.github/workflows/` — CI and Android Play release
- `PRIVACY_POLICY.md` — privacy policy source (the only copy you edit)
- `docs/index.html` — generated policy page, served by Cloudflare Pages from `/docs`
- `scripts/build-privacy-policy.mjs` — generates that page from the Markdown
- `scripts/privacy-policy.template.html` — page shell and styling for the generator
- `GOOGLE_PLAY_DEPLOYMENT.md` — Play Store and automated release guide

## Getting Started

### Prerequisites

- Node.js 24 LTS, pinned in `.nvmrc` (run `nvm use`). CI reads the same file.
- npm
- For the full app (charts + reminders with phone alerts): a development build or Android emulator/device with a native binary
- Expo Go still runs the calculator UI, but **local notification banners are not available in Expo Go** from SDK 53 onward

### Install

```bash
npm install
```

### Run

```bash
npm run start
```

Then choose:

- `a` for Android
- `i` for iOS
- scan the QR code with Expo Go (calculator only; notifications stay in-app)

To use a development client (required for repayment notification banners):

```bash
npm run start:dev
```

Build a development client first if you do not already have one:

```bash
npx eas-cli build -p android --profile development
```

## Scripts

- `npm run start` — start Expo (Expo Go)
- `npm run start:dev` — start Expo against a development build
- `npm run android` — open the Android flow
- `npm run ios` — open the iOS flow
- `npm run web` — run the web target
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm test` — Jest unit tests
- `npm run test:watch` — Jest in watch mode
- `npm run test:coverage` — Jest with a coverage report for the maths and backup modules

## Testing

Unit tests live in `src/utils/__tests__/` and `src/storage/__tests__/`, and
cover the modules that produce the numbers users act on and the ones that can
lose their data:

- `loanMath.test.ts` — amortization against the standard annuity formula,
  account fees at every frequency, offset savings, extra repayments, the
  lump-sum residual, plan-versus-contracted savings, validation and the
  migration of older saved profiles
- `reminderMath.test.ts` — the fee carry, rate changes, catch-up across missed
  cycles, undo, extra payments, payoff projection and the saved-profile handoff
- `reminderSchedule.test.ts` — repayment date arithmetic, including month-end
  clamping, leap years, custom one-off dates and notification lead times
- `backup.test.ts` — backup file validation: damaged files, files from a newer
  app, individual rows that fail to parse, and migration of older saved loans
- `backupRoundTrip.test.ts` — save, export, wipe and restore against the
  AsyncStorage mock

Expected values are derived independently of the implementation, so a change
that alters a repayment figure fails the suite rather than quietly updating it.
Tests that read the clock freeze it, so the results never depend on the day
they run.

```bash
npm test
```

`jest.setup.js` swaps AsyncStorage for the in-memory mock the package ships, so
the storage tests exercise the real read and write paths.

## CI / CD

GitHub Actions workflows live in `.github/workflows/`.

**CI** (`.github/workflows/ci.yml`) runs on pull requests targeting `main`:

1. `npm ci`
2. `npx expo install --check` (SDK 58 package versions)
3. `node scripts/version.mjs check` (the version is raised above `main`'s)
4. `node scripts/release-notes.mjs check` (Google Play notes exist for this version and fit in 500 characters)
5. `npm run typecheck`
6. `npm run check:privacy` (hosted policy page matches `PRIVACY_POLICY.md`)
7. `npm test -- --ci` (loan and reminder maths, backup validation)
8. `npx expo-doctor` (advisory; does not fail the job)
9. `npx expo export --platform web` (JS bundle smoke test)

Keep `package-lock.json` in sync with `package.json`. CI uses `npm ci` and will fail if they drift.

Do not add an `index.html` at the project root. Expo treats that file as the web export template; the privacy page lives in `docs/` instead.

**Android release** (`.github/workflows/android-release.yml`) builds a production `.aab` with `eas build --local` and uploads it to Google Play with the "What's new" text from `release-notes/<version>/whatsnew-en-US`. It runs on `v*` tags (internal track) or from **Actions → Android Release** (choose a track). A tag must match the version in `app.json`.

To release: merge the PR that bumps the version and adds its notes, then tag `main` with that version, for example `git tag -a v1.6.0 -m "1.6.0" origin/main && git push origin v1.6.0`.

That workflow installs JDK 17 plus the Android SDK/NDK used by Expo SDK 58, because charts (Skia) and notifications are native modules. Required secrets and Play Console setup are in `GOOGLE_PLAY_DEPLOYMENT.md`.

**iOS release** (`.github/workflows/ios-release.yml`) runs on the same `v*` tags, or from **Actions → iOS Release**. It builds a production `.ipa` with `eas build --local` on a GitHub macOS runner and uploads it to TestFlight with `eas submit`, then sends the same `release-notes/<version>/` text to the TestFlight build ("What to Test") and the App Store version ("What's New") with `scripts/app-store-notes.mjs`. Submitting a TestFlight build to the App Store is done by hand in App Store Connect. The Apple setup it depends on is in `IOS_APP_STORE_DEPLOYMENT.md`.

## Build and Release (Android / Google Play)

See the full guide in `GOOGLE_PLAY_DEPLOYMENT.md`.

Quick commands:

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build -p android --profile production
```

## Privacy

`PRIVACY_POLICY.md` is the source of truth and the only copy to edit.
`docs/index.html` is generated from it and must never be hand-edited:

```bash
npm run build:privacy   # regenerate docs/index.html after editing the Markdown
npm run check:privacy   # fail if the page is out of date (also runs in CI)
```

Cloudflare Pages serves the `docs/` folder and redeploys on every push to
`main`, so merging a policy change publishes it. There is nothing to upload by
hand.

Bump the `Effective date:` line in the Markdown whenever the wording changes.
It is the date shown on the live page and the one Play Console reviewers look
at, and the generator refuses any value that is not `YYYY-MM-DD`.

## Disclaimer

This app is for informational and educational purposes only and does not provide financial advice.
All loan calculations are estimates and should not be considered professional financial guidance.

## Security Notes

- This app does not include backend APIs or server secrets.
- Loan profiles, reminders, calculator history, and settings stay on the device.
- Sensitive files and credentials are excluded via `.gitignore`.
