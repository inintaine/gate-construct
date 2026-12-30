# Gate Construct

**English** · [Русский](README.ru.md)

Gate Construct is a digital circuit simulator and game available for **web/desktop and Android**. Build circuits from NAND gates to custom chips, complete levels, and learn digital logic through interactive examples. The local simulation engine supports pausing, single-step simulation, and an uncapped tick rate.

## Android app (APK)

**[Download Gate Construct 1.3 for Android](https://raw.githubusercontent.com/inintaine/gate-construct/main/android/downloads/GateConstruct-1.3.apk)** — Android 8.0 or newer, approximately 177 KiB. [APK file on GitHub](android/downloads/GateConstruct-1.3.apk) · [SHA-256 checksum](android/downloads/SHA256SUMS).

The standalone, signed APK includes the game's sandbox, all 17 levels, custom chips and editors, logic reference with interactive circuits, simulation controls and JSON import/export. It runs fully offline in Android System WebView, with no Node.js server or internet permission required. Circuits and level progress are stored on the device.

Mobile controls include compact responsive menus, panning with one finger, pinch-to-zoom, tap-to-connect wiring, rectangular group selection, moving/copying/deleting groups, and interactive panning and zooming in reference articles. The launcher icon is styled after the in-game NAND block.

Open the downloaded APK on your device to install it. Android may ask you to allow installation from the downloading app. Install updates over the existing version when the signing key matches. See [Android source, build and test instructions](android/README.md).

## Run locally (web/desktop)

1. Install Node.js.
2. On Windows, open **Gate Construct.bat** to start the server and launch the game.
3. Keep the server running while you play. Press **Ctrl+C** in its console to stop it.

You can also run `node server.mjs` and open [Gate Construct](http://127.0.0.1:4177/). The server binds to your own computer. Opening `index.html` directly uses the browser's built-in simulation. Keep `i18n.js` in the same folder as the HTML file.

The game opens in English on first use. Select **Русский** or **English** on the main menu to switch languages. Language, circuits, and level progress are saved in the browser. Use JSON export and import to move a circuit between browsers or computers.

## What you can build

- **Sandbox** gives you the full palette for wiring gates, clocks, buses, ROM, LEDs, and seven-segment displays.
- **Levels** take you from basic gates through adders, latches, multiplexers, and comparators. Check your circuit against the level's truth table or input sequence and open a hint when you need one.
- **Custom chips** turn a selection into a reusable component. Reorder its pins, mount displays on its face, and inspect live signals inside each instance.
- **Logic reference** includes explanations and interactive examples of gates, buses, arithmetic, and memory.

## Simulation controls

| Control | Action |
| --- | --- |
| Pause | Pause or resume automatic ticks |
| Tick | Advance one step while paused |
| Period | Set the interval between ticks, from 1 to 5,000 ms |
| Uncapped | Run ticks as fast as the machine allows |
| Debug | Inspect recent ticks and signal values |

Clock half-periods are measured in simulation ticks. Raising the tick rate can make clocks switch faster in real time.

## Files

- `index.html` contains the circuit editor, level checks, reference, and browser simulation.
- `i18n.js` contains the English UI and reference translations.
- `server.mjs` serves the game and exchanges circuit state with the simulation worker.
- `simulation-worker.mjs` schedules ticks and publishes display snapshots.
- `simulation-core.mjs` evaluates circuits and preserves state for feedback loops and custom chips.
- `android/` contains the Android source, bundled web assets, touch controls, build/test scripts and signed APK.

See the [Russian documentation](README.ru.md) for a detailed guide to the editor, circuit JSON, and simulation internals.
