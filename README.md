# Gate Construct

**English** · [Русский](README.ru.md)

Gate Construct is a digital logic game and circuit simulator for the browser, Windows desktop, and Android. Build circuits from NAND gates, buses, ROM, and custom chips; work through 17 levels; and explore interactive reference circuits. The editor supports nested chips, displays on chip faces, keyboard-controlled inputs, and audio output.

## Android app (APK)

The repository includes the standalone Android app source in `android/`. The signed APK (version 1.5) runs offline in Android System WebView. See [Android build instructions](android/README.md). A separate MonTar-themed Android edition is in `android-montar/`.

## Windows desktop app

The Windows app opens in its own window and starts its local simulation service automatically. It does not open a browser or require the `.bat` launcher. The main circuit and level progress use the app's persistent Chromium profile; the custom-chip library is stored separately in the Windows user data folder.

To run it from source, install Node.js and run:

```bash
npm install
npm run desktop
```

Build a Windows installer (`.exe`) with `npm run dist:win`. Build a portable executable with `npm run dist:portable`.

## Run locally in a browser

1. Install Node.js.
2. On Windows, open **Gate Construct.bat** to start the server and launch the game.
3. Keep the server running while you play. Press **Ctrl+C** in its console to stop it.

You can also run `node server.mjs` and open [Gate Construct](http://127.0.0.1:4177/). The server binds to `127.0.0.1`. Opening `index.html` directly uses the browser's built-in simulation. Keep `i18n.js` in the same folder as the HTML file.

The game opens in English on first use. Select **Русский** or **English** on the main menu to switch languages. Circuit boards, level progress, and interface preferences are saved locally. When the local server is running, custom-chip definitions are stored separately in `data/custom-chips.json`; the desktop app places that file in its Windows user data folder. Use JSON export and import to move a circuit between browsers or computers.

## What you can build

- **Sandbox** gives you the full palette for wiring gates, clocks, buses, ROM, LEDs, and seven-segment displays.
- **Keyboard buttons** output 1 while the assigned key is held. **Speakers** take a 4-bit volume and an 8-bit numeric note code. Frequency is `40 + code × 14,960 / 255` Hz: code 0 is 40 Hz, each code step adds about 58.67 Hz, and code 255 (`11111111`) is 15,000 Hz. This maps the numeric value of all eight bits, not the count of bits set to 1. Volume 0 is silent; 1–15 scale the sine-wave output level linearly.
- **Levels** take you from basic gates through adders, latches, multiplexers, and comparators. Check your circuit against the level's truth table or input sequence and open a hint when you need one.
- **Custom chips** turn a selection into a reusable component. Reorder its pins, mount displays on its face, and inspect live signals inside each instance.
- Open a chip's internal schematic on the full editor canvas, edit it with the regular tools, and save it back with the regular **Save** button.
- **Logic reference** includes explanations and interactive examples of gates, buses, arithmetic, and memory.

## Simulation controls

| Control | Action |
| --- | --- |
| Pause | Pause or resume automatic ticks |
| Tick | Advance one step while paused |
| Period | Set the interval between ticks, from 1 to 5,000 ms |
| No limit | Run ticks as fast as the simulation engine can process them |
| Debug | Inspect recent ticks and signal values |

Clock half-periods are measured in simulation ticks. Raising the tick rate can make clocks switch faster in real time.

## Files

- `index.html` contains the circuit editor, level checks, reference, and browser simulation.
- `i18n.js` contains the English UI and reference translations.
- `server.mjs` serves the game, stores custom chips in `data/custom-chips.json`, and exchanges circuit state with the simulation worker.
- `article-schemes.json` stores the larger circuit examples used by the logic reference.
- `simulation-worker.mjs` schedules ticks and publishes display snapshots.
- `simulation-core.mjs` evaluates circuits and preserves state for feedback loops and custom chips.

## Modes and saved data

The mode label in the editor is an indicator, not a switch. Use the main menu to enter Sandbox or Levels. Sandbox, each level board, completed-level progress, and interface preferences are stored separately. In a browser they are kept in that browser profile; the desktop app keeps them in its persistent app profile. The custom-chip library is a separate JSON file when the local server is used.

## Audio note input

The speaker's 8-bit input is interpreted as an unsigned number from 0 to 255. Its frequency is linear across the full range:

```text
frequency = 40 + code × (15,000 − 40) / 255
```

Examples: `00000000` → 40 Hz; `00000001` → about 98.67 Hz; `01111111` → about 7,490.67 Hz; `10000000` → about 7,549.33 Hz; `11111110` → about 14,941.33 Hz; `11111111` → 15,000 Hz. There is no early 15 kHz clamp or plateau. The speaker synthesizes a sine wave through the platform's audio API; the device's speakers and audio processing affect what you hear.

See the [Russian documentation](README.ru.md) for a detailed guide to the editor, circuit JSON, and simulation internals.

