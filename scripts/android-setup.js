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

// 5) loudspeaker during live sessions (small native plugin "Speaker")
const pkg = appId;
const jDir = 'android/app/src/main/java/' + pkg.replace(/\./g, '/');
fs.mkdirSync(jDir, { recursive: true });
fs.writeFileSync(jDir + '/SpeakerPlugin.java', `package ${pkg};

import android.app.Activity;
import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

@CapacitorPlugin(name = "Speaker")
public class SpeakerPlugin extends Plugin {
    private AudioManager am() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private void keepAwake(final boolean on) {
        try {
            final Activity a = getActivity();
            if (a == null) return;
            a.runOnUiThread(() -> {
                if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        } catch (Exception e) { }
    }

    @PluginMethod
    public void on(PluginCall call) {
        keepAwake(true);
        try {
            AudioManager am = am();
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= 31) {
                List<AudioDeviceInfo> ds = am.getAvailableCommunicationDevices();
                AudioDeviceInfo pick = null;
                for (AudioDeviceInfo d : ds) {
                    int t = d.getType();
                    if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == AudioDeviceInfo.TYPE_BLE_HEADSET) { pick = d; break; }
                }
                if (pick == null) for (AudioDeviceInfo d : ds) if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) { pick = d; break; }
                if (pick != null) am.setCommunicationDevice(pick);
            } else if (!am.isWiredHeadsetOn() && !am.isBluetoothScoOn()) {
                am.setSpeakerphoneOn(true);
            }
        } catch (Exception e) { }
        call.resolve();
    }

    @PluginMethod
    public void off(PluginCall call) {
        keepAwake(false);
        try {
            AudioManager am = am();
            if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice(); else am.setSpeakerphoneOn(false);
            am.setMode(AudioManager.MODE_NORMAL);
        } catch (Exception e) { }
        call.resolve();
    }
}
`);
const maPath = jDir + '/MainActivity.java';
if (!fs.existsSync(maPath) || !fs.readFileSync(maPath, 'utf8').includes('SpeakerPlugin')) {
  fs.writeFileSync(maPath, `package ${pkg};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpeakerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`);
}
console.log('Android setup done: versionCode', run, '· versionName', athar.version + '.' + run);
