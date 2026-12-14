# واصبر نفسك — Wasbir Nafsak

Online Quran halaqat with certified teachers (Android app + website).

## Files
- `www/index.html` — the whole app
- `package.json`, `capacitor.config.json` — Capacitor 7 (appId `com.wasbirnafsak.app`, never change it). Firebase: `google-services.json` (Android) is copied into the build automatically; security rules are in `firestore.rules`
- `assets/` — launcher icon and splash (generated into Android at build time)
- `scripts/android-setup.js` — versionCode = run number, signing key, microphone/camera permissions
- `keystore/debug.keystore` — the app's signing key. Never delete or replace it.
  SHA-256: 92:CB:9B:21:0F:A2:D1:C6:D3:0A:3D:86:1C:53:63:68:2D:13:DF:66:8B:A1:5C:58:6F:3B:99:4F:83:40:A9:6F
- `athar.json`, `athar-icon.png` — listing in the Athar store
- `.github/workflows/build.yml` — builds the APK and publishes a Release (v<run number>)
- `.github/workflows/website.yml` — publishes the website on GitHub Pages

## Updating the app
Replace `www/index.html`, raise `version` and replace `changes` in `athar.json`. Everything rebuilds automatically.

## Not connected yet
Data is saved on the phone (demo data included). Accounts shared between users, the real video room and notifications need Firebase and a video service (Daily) — next step.
