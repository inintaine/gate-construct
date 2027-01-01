# Gate Construct for Android

**English** · [Русский](README.ru.md) · [Main project](../README.md)

**[Download the signed APK — 1.5](https://raw.githubusercontent.com/inintaine/gate-construct/main/android/downloads/GateConstruct-1.5.apk)** · [SHA-256](downloads/SHA256SUMS)

Android 8.0+ (API 26), version code 6, target API 35. The app runs offline in Android System WebView. No Node.js server or internet permission is required. It includes the sandbox, 17 levels, custom chips and editors, the logic reference, simulation controls, keyboard buttons, speakers, and circuit JSON import/export. Circuit boards, level progress, and interface preferences are saved in the app's local storage.

Each speaker has a 4-bit volume input and an 8-bit unsigned note-code input. The code maps linearly to a sine-wave frequency: `40 + code × (15,000 − 40) / 255` Hz. One code step is about 58.67 Hz; code `0` is 40 Hz and code `255` (`11111111`) is 15,000 Hz. The conversion uses the numeric code, not the number of set bits.

## Touch controls

- Tap a palette item to add it. Drag a component to move it; tap an input cell to toggle its bit.
- Tap pins or drag from one pin to another to connect them. Enable Corners for wire waypoints.
- Drag empty space to pan and pinch to zoom.
- Enable **Select** to drag a rectangular selection anywhere on the board, including across components and wires. Turn Select off to move the selected group. Copy, paste or delete through More; create reusable chips from a selection.
- In the interactive reference, drag with one finger, pinch with two, tap the inputs to toggle values, and tap the zoom percentage to reset the view.
- The compact toolbar groups additional actions under Tick settings, File and More. Import/export JSON uses Android's document picker.
- The launcher icon matches the in-game NAND block.

## Install

Download the APK, open it on Android, and allow installation from the downloading app if Android requests permission. For updates to an existing installation, use an APK signed by the same key. Export important circuits before uninstalling or switching to a locally signed build.

## Build from source

The generated assets in `app/src/main/assets/` are included, so the app can be built directly. To regenerate them from the web game's HTML and translations, run `python3 prepare_assets.py` in this directory.

On Windows, run `powershell -ExecutionPolicy Bypass -File .\build.ps1 -KeystorePath C:\path\to\keystore.p12 -PasswordFile C:\path\to\password.txt`. On macOS or Linux, use the Bash build below. Both build methods need JDK 17 or 21, Android SDK Platform 35, and Android SDK Build Tools 35.0.0; the scripts do not use Gradle.

For macOS or Linux, set absolute paths for the SDK and your local signing key and password file:

```bash
export ANDROID_PLATFORM_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export ANDROID_BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
export GATE_KEYSTORE="/absolute/path/to/keystore.p12"
export GATE_KEY_PASSWORD_FILE="/absolute/path/to/private-password-file"
export GATE_KEY_ALIAS="gateconstruct"
bash build.sh
```

Output: `output/GateConstruct.apk`. The script compiles sources, packages resources, converts to DEX, aligns and signs the APK, and verifies its signature. Private signing keys and passwords are not published. The supplied vector launcher resources are ready to build; optionally regenerate them using `create_launcher_icon.py` with Python, fontTools and Nimbus Mono PS Bold (set `GATE_ICON_FONT` to override the font path).

## Testing

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
python3 test_mobile.py
```

Set `GATE_CHROMIUM_EXECUTABLE` to use a specific installed Chromium. The mobile browser tests cover responsive menus, offline simulation, wire routing, the first level, persistence, language switching, touch gestures in guide circuits, rectangular group selection, copying, moving, undo and cancellation. The signed APK has also been checked using SDK tools. Native dialogs and installation were not independently tested on a physical Android device.

