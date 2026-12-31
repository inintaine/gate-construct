# Gate Construct

**English** · [Русский](README.ru.md)

Gate Construct is a digital circuit game and simulator with browser, Windows desktop, and Android versions. Build circuits from NAND gates to custom chips, complete levels, and learn digital logic through interactive examples. The local simulation engine supports pausing, single-step simulation, and an uncapped tick rate.

## Android app (APK)

The repository includes the standalone Android app source in `android/`. The currently downloadable signed APK is version 1.3. The Android assets are regenerated from the current web app with `python prepare_assets.py`. Installing a newer APK over 1.3 without removing local data requires the same private signing key. See [Android build instructions](android/README.md).

## Windows desktop app

The desktop app opens in its own window, starts the simulation service inside the app, and saves custom chips in the Windows user data directory. It does not open a browser or require the `.bat` launcher.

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

You can also run `node server.mjs` and open [Gate Construct](http://127.0.0.1:4177/). The server binds to your own computer. Opening `index.html` directly uses the browser's built-in simulation. Keep `i18n.js` in the same folder as the HTML file.

The game opens in English on first use. Select **Русский** or **English** on the main menu to switch languages. Language, circuit boards, and level progress are saved in the browser. Custom chip definitions are stored by the local server in `data/custom-chips.json` and migrated from older browser saves on first launch. Use JSON export and import to move a circuit between browsers or computers.

## What you can build

- **Sandbox** gives you the full palette for wiring gates, clocks, buses, ROM, LEDs, and seven-segment displays.
- **Keyboard buttons** drive a one-bit signal while a chosen key is held. **Speakers** take a 4-bit volume and 8-bit note code. Volume 0–15 controls linear output level. Note frequency starts at 40 Hz and follows `40 + code × 19,960 / 255`, capped at 15,000 Hz: `10000000` is about 10,059 Hz, and codes `11000000` through `11111111` all output 15,000 Hz.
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
| Uncapped | Run ticks as fast as the machine allows |
| Debug | Inspect recent ticks and signal values |

Clock half-periods are measured in simulation ticks. Raising the tick rate can make clocks switch faster in real time.

## Files

- `index.html` contains the circuit editor, level checks, reference, and browser simulation.
- `i18n.js` contains the English UI and reference translations.
- `server.mjs` serves the game, stores custom chips in `data/custom-chips.json`, and exchanges circuit state with the simulation worker.
- `article-schemes.json` stores the larger circuit examples used by the logic reference.
- `simulation-worker.mjs` schedules ticks and publishes display snapshots.
- `simulation-core.mjs` evaluates circuits and preserves state for feedback loops and custom chips.

See the [Russian documentation](README.ru.md) for a detailed guide to the editor, circuit JSON, and simulation internals.

