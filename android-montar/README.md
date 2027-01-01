# Gate Construct: MonTar Edition

[Русский](README.ru.md) · [Main project](../README.md)

MonTar Edition is a separate, Android-only themed edition of Gate Construct. It has its own package ID (`com.inintaine.gateconstruct.montar`), purple visual theme, launcher icon, and MonTar artwork. It can be installed next to the regular Android app. The Windows app and regular Android edition do not include this theme.

## Download

The signed APK is available at [`downloads/GateConstruct-MonTar-1.3.apk`](https://raw.githubusercontent.com/inintaine/gate-construct/main/android-montar/downloads/GateConstruct-MonTar-1.3.apk). The app runs offline in Android System WebView; Android 8.0 (API 26) or newer is required.

## Features

MonTar Edition uses the same circuit editor and simulator as the regular Android version, with the themed interface, artwork, backgrounds, and launcher icon. It includes the sandbox, levels, reference articles, keyboard-controlled inputs, speakers, custom chips, and local circuit saves. The speaker maps an 8-bit numeric code linearly from 40 Hz to 15,000 Hz using `40 + code × 14,960 / 255`; only code 255 (`11111111`) reaches 15,000 Hz.

## Build from source

The themed Android assets are in this directory. From the repository root, prepare the assets and build a signed APK:

```powershell
python .\android-montar\prepare_assets.py .
powershell -ExecutionPolicy Bypass -File .\android-montar\build.ps1 -KeystorePath C:\path\to\keystore.p12 -PasswordFile C:\path\to\password.txt -SdkRoot C:\path\to\Android\Sdk
```

The build requires Android SDK Platform 35, Build Tools 35.0.0, and a signing key. Keep the keystore and password file outside the repository. The build script writes the signed package under `android-montar/downloads/`.
