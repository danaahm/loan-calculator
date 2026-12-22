# Google Play Deployment Guide (Expo)

This project is now prepared for Android release builds with EAS.

## 1) Finalize app identity

Check `app.json`:

- `expo.android.package` is set to `com.danaa.loancalculator`
- `expo.android.versionCode` is managed remotely by EAS and auto-incremented on production builds
- `expo.version` is your public app version; keep `version` in `package.json` matching it

If you want a different package id, change it before first production release.

## 2) Create privacy policy URL

Google Play requires a publicly accessible privacy policy URL.

This repo publishes one automatically. `docs/index.html` is generated from
`PRIVACY_POLICY.md` and Cloudflare Pages serves the `docs/` folder, redeploying
on every push to `main`. Use that Pages URL (or the custom domain mapped to it)
in the Play Console listing.

Edit the Markdown only, bump its `Effective date:`, run `npm run build:privacy`,
and merge to `main` to publish. CI fails the PR if the generated page is stale.

## 3) Install EAS CLI and login

```bash
npm install -g eas-cli
eas login
```

## 4) Configure build credentials

From project root:

```bash
eas build:configure
```

When asked:

- Platform: `Android`
- Let EAS manage the keystore (recommended)

## 5) Build Android App Bundle (.aab)

```bash
eas build -p android --profile production
```

After build completes, download the generated `.aab`.

## 6) Create Google Play app

In Google Play Console:

1. Create app
2. Complete store listing (title, short/full description, screenshots, icon, feature graphic).
   `node scripts/screenshots/frame.mjs play-phone <screenshots> <output>` puts
   plain screenshots, named as in `scripts/screenshots/tour.yaml`, in a device
   frame under a headline. `play-tablet` and `feature-graphic` work the same way.
3. App content forms (privacy policy URL, ads declaration, content rating, target audience, etc.)
4. Data safety form:
   - If app only stores data locally and does not collect/transmit user data, mark accordingly

## 7) Upload release

1. Go to `Testing` (Internal test recommended first)
2. Create release
3. Upload `.aab`
4. Add release notes
5. Save and roll out to testers

When testing is approved, promote to Production.

## 8) Future updates

For each new release:

- Increase `expo.version` (for users)
- `expo.android.versionCode` is auto-incremented by EAS (`appVersionSource: remote` + `autoIncrement: true`), so you do not need to bump it manually
- Build again:

```bash
eas build -p android --profile production
```

## 9) Automated releases (GitHub Actions)

The workflow `.github/workflows/android-release.yml` automates the build → upload →
release flow so you no longer have to build locally, download the artifact, and
upload it to Play Console by hand.

What it does:

1. Installs JDK 17, Android SDK 37, NDK 27.1, and CMake (required for Expo SDK 58
   native modules including Skia charts and notifications).
2. Builds the production `.aab` on the GitHub runner with `eas build --local`
   (free public-repo Actions minutes; does not use EAS cloud build credits).
3. Uploads it to Google Play with
   [`r0adkll/upload-google-play`](https://github.com/r0adkll/upload-google-play),
   releasing to the chosen track with this version's release notes. `eas submit`
   is not used because it cannot send release notes.

### Triggering it

- Push a version tag: `git tag -a v1.6.0 -m "1.6.0" origin/main && git push origin v1.6.0`
  (submits to the `internal` track). The tag must match `expo.version` in
  `app.json`, or the workflow stops before building. Or:
- Run it manually: GitHub → Actions → "Android Release" → "Run workflow", and pick
  the track (`internal`, `alpha`, `beta`, or `production`).

The workflow intentionally does not run on pull requests, so the secrets below are
never exposed to outside contributors on this public repo.

### Release notes ("What's new")

Each version's notes live in `release-notes/<version>/whatsnew-<locale>`, for
example `release-notes/1.6.0/whatsnew-en-US`. The locale must match a language on
the Play listing; the listing's default is `en-US`. Add the file in the same PR
that bumps the version: CI fails a PR whose version has no notes, or whose notes
are over Google Play's 500-character limit. Run the same check locally with
`node scripts/release-notes.mjs check`.

Promoting a release to another track in Play Console carries its notes with it.

The iOS release sends the same files to App Store Connect; see step 8 of
`IOS_APP_STORE_DEPLOYMENT.md`. Only locales the App Store listing already has
are sent there.

### Required GitHub secrets

Create these under GitHub → repo → Settings → Secrets and variables → Actions →
"New repository secret" (only a repo admin can add/edit/delete them, and their
values can never be read back once saved):

| Secret name | What it is | How to create it |
| --- | --- | --- |
| `EXPO_TOKEN` | Expo access token used by EAS to build with your managed keystore | expo.dev → Account settings → Access tokens → Create token |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Full JSON contents of a Google Play service account key with release permission | Play Console → Users and permissions (or Google Cloud) → create a service account, grant it release access, create a JSON key, and paste the whole file contents as the secret value |

The workflow passes `GOOGLE_SERVICE_ACCOUNT_KEY` straight to the upload step and
never writes it to disk. The `submit` profiles in `eas.json` still point at a
gitignored `service-account.json`, for submitting by hand with `eas submit`.

### One-time Google Play prerequisites

- The app must already exist in Play Console with at least one release uploaded
  manually; the Play Developer API rejects automated uploads until then. While the
  app is still in testing, leave the default track as `internal` (or `alpha`/`beta`).
- Enable the Google Play Android Developer API and grant the service account the
  "Release to production, exclude devices, and use Play App Signing" permission.

