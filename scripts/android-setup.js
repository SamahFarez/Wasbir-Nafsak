// Runs after "npx cap sync android": version, signing key, permissions, Firebase.
const fs = require('fs');
const run = process.env.GITHUB_RUN_NUMBER || '1';
const athar = JSON.parse(fs.readFileSync('athar.json', 'utf8'));

// 1) versionCode = run number, versionName = athar.json version
const gradlePath = 'android/app/build.gradle';
let g = fs.readFileSync(gradlePath, 'utf8');
g = g.replace(/versionCode\s+\d+/, 'versionCode Integer.parseInt(System.getenv("GITHUB_RUN_NUMBER") ?: "1")');
g = g.replace(/versionName\s+"[^"]*"/, `versionName "${athar.version}.${run}"`);
if (!g.includes('GITHUB_RUN_NUMBER')) { console.error('versionCode not set'); process.exit(1); }

// 2) same signing key for every build (keystore/debug.keystore at the repo root)
if (!g.includes('fixedKey')) {
  g += `
android {
    signingConfigs {
        fixedKey {
            storeFile rootProject.file('../keystore/debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug { signingConfig signingConfigs.fixedKey }
        release { signingConfig signingConfigs.fixedKey }
    }
}
`;
}
fs.writeFileSync(gradlePath, g);

// 3) microphone + camera for the live room
const mPath = 'android/app/src/main/AndroidManifest.xml';
let m = fs.readFileSync(mPath, 'utf8');
const perms = ['android.permission.INTERNET', 'android.permission.CAMERA', 'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS'];
let add = '';
for (const p of perms) if (!m.includes(`"${p}"`)) add += `    <uses-permission android:name="${p}" />\n`;
if (!m.includes('android.hardware.camera')) add += '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n';
if (add) m = m.replace('<application', add + '\n    <application');
fs.writeFileSync(mPath, m);
// 4) Firebase: google-services.json + native Google sign-in
const appId = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).appId;
if (fs.existsSync('google-services.json')) {
  const gs = JSON.parse(fs.readFileSync('google-services.json', 'utf8'));
  if (!gs.client.some(c => c.client_info.android_client_info.package_name === appId)) { console.error('google-services.json is not for ' + appId); process.exit(1); }
  fs.copyFileSync('google-services.json', 'android/app/google-services.json');
}
const vPath = 'android/variables.gradle';
let v = fs.readFileSync(vPath, 'utf8');
if (!v.includes('rgcfaIncludeGoogle')) v = v.replace(/ext\s*\{/, 'ext {\n    rgcfaIncludeGoogle = true');
fs.writeFileSync(vPath, v);
console.log('Android setup done: versionCode', run, '· versionName', athar.version + '.' + run);
