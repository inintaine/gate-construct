# Gate Construct: MonTar Edition

A separate Android-only joke edition of Gate Construct. It uses its own Android package ID (`com.inintaine.gateconstruct.montar`), visual theme, launcher icon, and MonTar artwork. It can be installed alongside the regular Android app. The Windows application and the regular Android source are unchanged.

## Build

Run the same asset preparation and signing flow as the regular Android app, using this folder's scripts:

```powershell
python .\android-montar\prepare_assets.py .
powershell -ExecutionPolicy Bypass -File .\android-montar\build.ps1 -KeystorePath $keystore -PasswordFile $passwordFile -SdkRoot $sdkRoot
```

The signed APK is written to `android-montar/downloads/GateConstruct-MonTar-1.3.apk`. Keep the keystore and password file outside the repository.
