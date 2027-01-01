# Gate Construct: MonTar Edition

[English](README.md) · [Основной проект](../README.ru.md)

MonTar Edition — отдельная тематическая версия Gate Construct только для Android. У неё собственный идентификатор пакета (`com.inintaine.gateconstruct.montar`), фиолетовая тема, значок приложения и иллюстрации МонТар. Её можно установить рядом с обычным Android-приложением. В Windows-версии и обычном Android-приложении этой темы нет.

## Скачать

Подписанный APK: [`downloads/GateConstruct-MonTar-1.3.apk`](https://raw.githubusercontent.com/inintaine/gate-construct/main/android-montar/downloads/GateConstruct-MonTar-1.3.apk). Игра работает автономно внутри Android System WebView. Требуется Android 8.0 (API 26) или новее.

## Возможности

Редактор схем и симулятор те же, что в обычной Android-версии; отличаются интерфейс, иллюстрации, фон и значок приложения. Есть песочница, уровни, статьи справочника, клавиатурные кнопки, динамики, пользовательские чипы и локальные сохранения. В динамике восьмибитный код ноты линейно переводится в частоту синусоидального сигнала по формуле `40 + код × 14 960 / 255` Гц: код 0 — 40 Гц, шаг — около 58,67 Гц, код 255 (`11111111`) — 15 000 Гц. Используется числовое значение кода, а не количество единичных битов.

## Сборка

Тематические Android-ресурсы находятся в этой папке. Из корня репозитория подготовьте файлы и соберите подписанный APK:

```powershell
python .\android-montar\prepare_assets.py .
powershell -ExecutionPolicy Bypass -File .\android-montar\build.ps1 -KeystorePath C:\path\to\keystore.p12 -PasswordFile C:\path\to\password.txt -SdkRoot C:\path\to\Android\Sdk
```

Нужны Android SDK Platform 35, Build Tools 35.0.0 и ключ подписи. Храните закрытый ключ и файл с паролем вне репозитория. Скрипт сборки записывает подписанный APK в `android-montar/downloads/`.
