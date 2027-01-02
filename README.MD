🇮🇹 [Leggi in italiano](README.it.md)

# BeeLadybug
[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-blue?logo=googlechrome)](https://chrome.google.com/webstore/detail/hoeblomajmbdbgkklcggiiolhigfkpak)
[![View sample report](https://img.shields.io/badge/View%20sample%20report-HTML-ff3b5c?style=flat)](https://beeenginejs.com/wp-content/uploads/2026/11/report-20261122-1736.html)
[![types](https://img.shields.io/npm/types/bee-ladybug)](https://www.npmjs.com/package/bee-ladybug)
[![npm](https://img.shields.io/npm/v/bee-ladybug)](https://www.npmjs.com/package/bee-ladybug)
[![download](https://img.shields.io/npm/dm/bee-ladybug)](https://www.npmjs.com/package/bee-ladybug)
[![](https://data.jsdelivr.com/v1/package/npm/bee-ladybug/badge)](https://www.jsdelivr.com/package/npm/bee-ladybug)
![license](https://img.shields.io/npm/l/bee-ladybug)
[![Socket Badge](https://badge.socket.dev/npm/package/bee-ladybug/0.6.23)](https://badge.socket.dev/npm/package/bee-ladybug/0.6.23)
[![size](https://img.shields.io/bundlephobia/minzip/bee-ladybug)](https://bundlephobia.com/package/bee-ladybug)
[![Snyk](https://snyk.io/test/npm/bee-ladybug/badge.svg)](https://security.snyk.io/package/npm/bee-ladybug)

🐝 Part of the [Bee Ecosystem](#-the-bee-ecosystem): BeeSchool · BeeEngine JS · BeeLadybug
<p align="center">
  <img src="https://beeenginejs.com/wp-content/uploads/2026/10/beeladybug-logo-animato-ezgif.com-effects.gif" alt="BeeLadybug logo" width="900" />
</p>

A universal telemetry and visual inspection overlay for any web app, game or Python process.

BeeLadybug is **not** a Canvas widget. It is a small open-source debugging core that accepts raw packets from any source (Canvas 2D games, DOM pages, headless bots, Python processes, AI pipelines) and shows them in a single dark console.

> The Core does not know what it is monitoring. It only receives raw data.

## Try it in 30 seconds

### In the browser, no code

Install the extension from the [Chrome Web Store](https://chrome.google.com/webstore/detail/hoeblomajmbdbgkklcggiiolhigfkpak), open a page and press **Toggle HUD**.

<!-- Firefox: add the addons.mozilla.org link here once the extension is published. -->
<!-- Edge: add the Microsoft Edge Add-ons link here. -->

### In your project

```bash
npm install bee-ladybug
```

```js
import { BeeLadybugCore } from 'bee-ladybug';

const bee = new BeeLadybugCore();
bee.sendData('fps', { value: 60 });
```

The overlay appears. `F2` shows or hides it, `F8` exports the report.

## What it looks like

![Core panel with HUD, FPS graph and CSS hunt.](screenshot1_1280x800.png)

Core panel with HUD, FPS graph and CSS hunt.

![WIDE](screenshot2_1280x800.png)

WIDE mode with the Issues section.

![pill](screenshot3_1280x800.png)

Pill with the FPS and a highlighted element.

![export](screenshot4_1280x800.png)

HTML report exported with F8.

## Local example

Serve the folder with a static server (ES modules do not load from `file://`):

```bash
python -m http.server 8080
```

Open `http://localhost:8080`. Press `F2` / `F3` / `F4`. In the console:

```js
bee.sendData('log', { source: 'human', message: 'hello core' })
bee.sendData('fps', { value: 61 })
bee.sendData('error', { source: 'ai', message: 'timeout' })
```

Minimal use in an app:

```js
import { BeeLadybugCore } from './src/index.js';

const bee = new BeeLadybugCore();
bee.sendData('log', { message: 'boot', source: 'app' });
```

Headless core (bots, tests, Node without a DOM):

```js
const bee = new BeeLadybugCore({ ui: false, mount: false, autoAttach: false });
bee.sendData('metric', { name: 'loss', value: 0.12 });
```

## The `sendData(type, payload)` contract

Adapters talk **only** this way. A scalar is wrapped in `{ value }`.

| `type` | `payload` | Effect |
| --- | --- | --- |
| `fps` | `{ value }` | HUD + history graph |
| `metric` | `{ name, value, unit? }` | HUD + history series |
| `coord` | `{ label?, x, y }` | HUD |
| `state` | `{ key, value }` | HUD |
| `log` | `{ message, level?, source? }` | console |
| `warn` | `{ message, source? }` | amber console line |
| `error` | `{ message, source? }` | red console line |
| `telemetry` | `{ kind?, duration?, source? }` | history + adapter button flash |
| `clear` | `{ channel?: 'logs'\|'history'\|'hud' }` | buffer reset |
| `sys` | emitted by the Core | freeze / visibility / scale |

Every packet is stamped with:

- `wallTime` — real clock
- `simTime` — the Core's simulated time
- `frame` — frame count independent of the host

Freeze does **not** stop the overlay. It only stops the simulated clock. Adapters
can listen for `type: 'sys'` and pause their own world.

```js
bee.subscribe((packet) => {
  if (packet.type === 'sys' && packet.payload.op === 'freeze') {
    host.paused = packet.payload.frozen;
  }
});
```

![Core overlay: the ⓘ next to LIVE explains that freeze only stops the simulated clock](https://raw.githubusercontent.com/antonioprosperi2-svg/BeeLadybug-universal/main/docs/overlay-core.jpg)

## Keys

| Key | Action |
| --- | --- |
| `F2` | Shows or hides the overlay. Canvas hitboxes and CSS hunt boxes follow its visibility. |
| `F3` | With the overlay visible, switches the simulated clock between `slowScale` (default `0.25`) and `1`. If the clock is stopped, it starts it again. The **1x LIVE** button forces `1`. |
| `F4` | With the overlay visible, stops or restarts the simulated clock. The overlay keeps drawing. |
| `F6` | With the overlay visible and `CSSAdapter` attached, turns the CSS hunt on or off. The hunt starts off. It does not fire while you type in a field. |
| `F8` | Calls `exportReport('html')` and downloads the report. Works with the overlay hidden too. |
| `P` | With the hunt on, pins the panel to the current element. Ctrl, Meta and Alt leave the key to the browser. |
| `S` | With the hunt on, scans the page. Same limits as `P`. |

The **PAUSE LOG** button (no key) freezes the log view until you press **RESUME LOG**. Rows that arrive meanwhile are still recorded and exported, and appear on resume. Up to `maxLogs` new rows are kept on top of the ones already there; if more arrive, the oldest new row is dropped regardless of its level. The resume message reports how many rows were dropped during the pause and how many of them were errors. It does not stop the simulated clock, and the CSS panels keep updating.

No `F12`, no tilde: on Italian keyboard layouts the tilde is not a single key.

## Panel

- The panel starts at 360×auto, with `top` and `left` at 12px.
- Drag the corner to resize it: minimum 340px, maximum 90vw and 90vh.
- The EVENTS list grows with the height (`flex: 1`, minimum 140px).
- Next to LIVE, **WIDE** sets the width to 680px (within 90vw). The button becomes **COMPACT**, which goes back to 360px.
- Width, height and that state are stored in `localStorage` (`bee-ladybug.panel`) and restored on startup.
- The FPS graph redraws when the size changes.

## Export

- `F8`, the **F8 EXPORT** button, or `exportReport()` produce the report.
- `html` and `csv` are strings, `json` is the object.
- With the overlay mounted, the browser downloads `report-YYYYMMDD-HHMM.html` (or `.json` / `.csv`).
- Without the overlay, or without `document`, the call returns the value and downloads nothing.

File contents:

- The Core logs, the series and one section for each adapter that exposes `snapshot()`.
- Rows with the same selector, rule and value become one row, with `×N` in the value.
- The `warm` severity is recorded as `warn`.
- The errors/warnings/ok summary counts the adapter rows and the Core logs.
- The CSV has the columns `adapter,severity,selector,rule,value,source`.
- Canvas hitbox coordinates are rounded to one decimal.
- `#wpadminbar` and its children, hidden nodes, 0×0 boxes and the BeeLadybug chrome are left out of the adapter rows.

```js
import { exportReport } from './src/index.js';

exportReport(bee, { format: 'html' });
bee.exportReport('json');
```

## CanvasAdapter

```js
import { BeeLadybugCore, CanvasAdapter } from './src/index.js';

const bee = new BeeLadybugCore();
const adapter = new CanvasAdapter(bee, {
  canvas,                 // the game's HTMLCanvasElement
  entities,               // array of AABBs, kept by reference
  overlay: true,          // hitboxes on a stacked canvas (default)
  computeCollisions: true
});
adapter.attach();

function loop() {
  if (!adapter.frozen) updateGame(adapter.timeScale);
  drawGame();
  adapter.pump();           // once per host frame
  requestAnimationFrame(loop);
}
```

The adapter accepts any object with `x/y/width/height` (or `worldX/worldY`).
It draws the hitboxes on a transparent canvas above the game: green = ok, red = colliding.
It exposes `frozen` and `timeScale` so the host can pause the simulation.
Packets: `fps`, `metric entities`, `metric hits`, the player's `coord`, a `warn` when a collision starts.

## WebDOMAdapter

```js
import { BeeLadybugCore, WebDOMAdapter } from './src/index.js';

const bee = new BeeLadybugCore();
const adapter = new WebDOMAdapter(bee, {
  root: document.body,     // subtree to inspect
  watch: ['.card', '#cta'],
  overlay: true,
  autoTick: true           // no game loop needed
});
adapter.attach();
```

It translates the DOM into packets: the node under the pointer, the box model (margin / padding / content), the node count, mutations (`+n -n attr`). `F4` freezes the hover. `F2` hides the overlay and the highlight. The Core does not know HTML exists.

## CSS hunt (F6)

```js
import { BeeLadybugCore, CSSAdapter } from './src/index.js';

const bee = new BeeLadybugCore();
const css = new CSSAdapter(bee);
css.attach();
```

`F6` (the **F6 CSS** button next to F3/F4) turns the hunt on. For the element under the pointer, the overlay lists:

- `!important` rules that match it. A cross-origin sheet is a gray note, shown once: `unreadable sheet: <href>`
- viewport overflow and negative margins
- transparent text, `opacity: 0` on the element itself (not inherited from a parent), or a color equal to the background
- what intercepts a click at the center, including fixed `::before` / `::after` on `html` / `body`
- an ancestor that creates a stacking context (`transform`, `opacity` below 1, `filter`, or a non-static `position` with `z-index`). Children are grouped under the cause: `div.hero creates stacking context (transform) - z-index of 3 children is trapped`. `will-change: transform` or `opacity` is a gray row, with the `z-index` note on the same row
- an `<img>` whose file ratio differs by more than 5% from the drawn box (`getBoundingClientRect`), only when the computed `object-fit` is `fill` (the default)

Scanning with `S`:

- `S` with the hunt on walks the page.
- An overflow stays only on the element that causes it. An ancestor is skipped if a descendant overflows by the same amount (±2px), or if the box width fits in the viewport and a child is what overflows.
- Identical rows (same selector and same issue) become one, with the count (`article overflows viewport ×4`).
- The order is: overflow cause, blocked click, invisible text, distorted image, `!important`.
- Clicking a row draws the red outline. `P` pins the panel to the current element.

Issues section and panel:

- **Issues** groups by cause: `body::after blocks clicks on 10 elements` is a red row, and clicking it opens the list of elements.
- At the top of the section, the legend says red = bug and gray = info.
- An unreadable sheet is a gray row, one per sheet, and is not counted as a bug.
- The Status, Issues, Inspect and Events sections can be collapsed.
- Size and the WIDE/COMPACT button are the ones described in the Panel section.

Console and performance:

- A clean element is not written to the console.
- With the hunt on, DOM `hover` and `mutate attr` lines are also left out, unless `F3` SLOW is on.
- Each CSS issue is written only once per element every 5 seconds.
- Stylesheets stay cached until a `MutationObserver` sees a change to `<style>` or `<link>`.
- Hover is throttled to one frame.

Limits and exclusions:

- Ctrl, Meta and Alt reach the browser, so Ctrl+S, Cmd+S and Ctrl+P do not start the scan or the pin.
- There is no inspection before the first mouse move.
- Scan, hover and pin skip hidden nodes, `#wpadminbar` and the BeeLadybug chrome (`data-bee-ladybug-css`).
- A color in `oklch()`, `lab()`, `color()` or `color-mix()` is not invisible text: only a truly transparent color is.
- Disabled sheets, or sheets whose `media` does not match, are not counted among the `!important` rules.
- The snapshot keeps up to 80 rows, and the cut happens after sorting by severity.
- `css.target`, `css.hits` and `css.pin` return to their idle values when the hunt turns off. `css.hits` returns to 0 when the pointer leaves every node.

Demo: `examples/css-hunt.html`.

## Adapter registry (overlay)

The Core does not know ANT/SPIDER. Adapters register with their own hooks; the overlay draws one toggle for each.

```js
bee.registerAdapter('probe', {
  label: 'PROBE',
  enable: () => observer.observe(root, opts),
  disable: () => observer.disconnect()
});
adapter.detach(); // calls bee.unregisterAdapter('probe')
```

Clicking the button → `enable()` / `disable()`. A `warn` or `telemetry` packet whose `source` equals the registered name makes that button flash, at most once every 1.5s.

## AntAdapter

```js
import { BeeLadybugCore, AntAdapter } from './src/index.js';

const bee = new BeeLadybugCore();
const ant = new AntAdapter(bee, {
  root: document.body,
  threshold: 30          // mutations / second per node
});
ant.attach();
```

A `MutationObserver` independent of `WebDOMAdapter`. The **ANT** button starts on. Default threshold: 30 mutations within `windowMs` 1000. One `warn` per window, `source: 'ant'`, message `High Mutation Rate on <selector>`, payload `{ message, node }`. `characterData` records count on the parent element. `#wpadminbar`, hidden nodes, 0×0 boxes and the BeeLadybug chrome do not count. The selector is `#id`, otherwise `.firstClass`, otherwise the tag, with ids and classes escaped. Hot rows expire with the window; above 40, the one with the fewest mutations is dropped. `snapshot()` lists the windows still open: rule `mutations`, value `N/1000ms`, severity `warn`.

`setRoot(root)` changes the root and resets the counters. `setRoot(null)` stops observing. Without a root, without `MutationObserver`, or if `observe()` throws, a single `warn` is sent and the log does not claim that observation is active.

## SpiderAdapter

```js
import { BeeLadybugCore, SpiderAdapter } from './src/index.js';

const bee = new BeeLadybugCore();
const spider = new SpiderAdapter(bee, {
  resourceThreshold: 500 // ms
});
spider.attach();
```

The **SPIDER** button starts on. A `longtask` above `longTaskThreshold` (default 50ms) becomes `telemetry` with `kind: 'longtask'`. A resource above `resourceThreshold` (default 500ms) becomes a `warn`: `Slow resource: <name> (<ms>ms)`. Each snapshot list keeps at most 40 entries already seen, with rules `longtask` and `resource`. If `PerformanceObserver` is missing, or the browser does not expose `longtask`, a single log line: `Long task detection not available in this browser`.

## PythonBridge

Python does not see the overlay. It sends JSON. The browser unpacks it into `sendData()`.

```js
import { BeeLadybugCore, PythonBridge } from './src/index.js';

const bee = new BeeLadybugCore();
const bridge = new PythonBridge(bee, { url: 'ws://127.0.0.1:8765' });
bridge.connect();

// same parser, no socket:
bridge.ingest({ type: 'metric', payload: { name: 'loss', value: 0.12 } });
```

Wire format:

```json
{ "type": "log", "payload": { "message": "epoch 3" } }
{ "type": "error", "message": "CUDA OOM" }
```

Example sender (stdlib only, no pip):

```bash
python examples/python/sender.py
```

Then open `http://localhost:8080/examples/python.html` and click Connect. The mock buttons work even with the process stopped.

![PythonBridge overlay: ASK AI and the mock/echo squares to choose the provider](https://raw.githubusercontent.com/antonioprosperi2-svg/BeeLadybug-universal/main/docs/overlay-python.jpg)

## npm / TypeScript

```bash
npm install
npm run typecheck
npm run lint
```

```js
import { BeeLadybugCore } from 'bee-ladybug';
```

The runtime stays JavaScript ESM. The types live in `src/index.d.ts` (`package.json` → `"types"`).

## AI assistant (hook, no vendor)

BeeLadybug does **not** call OpenAI, Claude or Ollama. Developers plug in their own models. `registerAssistant` **adds** a provider (it does not replace the others). `setActiveAssistant(name)` chooses who answers **ASK AI**.

```js
bee.registerAssistant({
  name: 'ollama',
  async complete({ question, snapshot }) {
    const res = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3',
        prompt: `${question}\n${JSON.stringify(snapshot)}`,
        stream: false
      })
    });
    const data = await res.json();
    return data.response;
  }
});

bee.registerAssistant({
  name: 'mock',
  complete({ snapshot }) {
    return `logs=${snapshot.logs.length}`;
  }
});

bee.setActiveAssistant('ollama');
await bee.ask('why is the loss going up?');
```

The Core sends a **snapshot** (recent logs, HUD, metrics) to `complete()`. Keys such as `token`/`password` are redacted. In the overlay: an **ASK AI** button and one small square per provider; the active one is highlighted. Without a provider, the button explains how to connect one. `setAssistant` remains as a shortcut: it registers and activates, without removing the others.

## Core API

```js
const bee = new BeeLadybugCore({
  toggleKey: 'F2',
  slowKey: 'F3',
  freezeKey: 'F4',
  exportKey: 'F8',
  slowScale: 0.25,
  maxLogs: 250,
  historySize: 120,
  mount: 'auto',   // document.body, an HTMLElement, or false
  ui: true,
  autoAttach: true,
  autoStart: true
});

bee.sendData(type, payload);
bee.subscribe(handler);          // returns unsubscribe
bee.getState();
bee.getLogs();
bee.getHistory('fps');
bee.getHud();
bee.show(); bee.hide(); bee.toggle();
bee.freeze(); bee.unfreeze(); bee.toggleFreeze();
bee.pauseLog(); bee.resumeLog(); bee.toggleLogPause();
bee.applySlowMo(); bee.restoreRealtime();
bee.exportReport('html');
bee.registerAssistant({ name: 'mock', complete: async ({ snapshot }) => 'ok' });
bee.setActiveAssistant('mock');
await bee.ask('why fps drop?');
bee.registerAdapter('probe', { label: 'PROBE', enable() {}, disable() {} });
bee.toggleAdapter('probe');
bee.destroy();
```

## Browser extension

### Chrome Web Store

Install BeeLadybug from the [Chrome Web Store](https://chrome.google.com/webstore/detail/hoeblomajmbdbgkklcggiiolhigfkpak).

<!-- Edge: add the Microsoft Edge Add-ons link here. -->
<!-- Firefox: add the addons.mozilla.org link here once the extension is published. -->

The extension lives in `extension/` and is not part of the npm package. It collects no data and makes no network requests. Its permission covers only the active tab, and only when you press the button.

### Install from source

```bash
npm install
npm run build:extension
```

Then in Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension/` folder.

The **Toggle HUD** button injects the HUD into the active tab. A second click turns it off without reloading the page, a third turns it back on. On `chrome://` pages and on the Chrome Web Store, the popup explains that the page cannot be inspected.

If the page has a `canvas`, only the Canvas adapter starts (`autoPump`). DOM and CSS stay off and can be turned on from the HUD buttons. Without a `canvas`, DOM and CSS start.

Entities are not the game's local variables: the game assigns them to `window.__BEE_ENTITIES__` (an array of `{ name, x, y, width, height }`). A script in the page sends them to the HUD every 100 ms. If the variable is missing, the HUD writes `no entities: the game must expose window.__BEE_ENTITIES__`.

The icons in `extension/icons/` are placeholders. Regenerate them with `node scripts/generate-extension-icons.js`, or replace `icon16.png`, `icon48.png` and `icon128.png`.

## What's new in 0.6.21

- CSS hunt no longer reports links in closed dropdowns, or text inside a transparent parent, as invisible text.

## What's new in 0.6.20

- Core, Canvas, DOM, CSS, Ant and Spider adapters, PythonBridge, toggle registry, multi-provider AI hook.
- HTML/JSON/CSV export and CSS hunt.
- Resizable panel with WIDE/COMPACT, draggable by the header and collapsible to a pill with the ladybug and the FPS.
- The canvas overlay stays transparent even if the page colors every `canvas`.
- The HUD has an opaque background on every section.
- Repeated CSS reports fit on one row, and `error` is kept only for what is visible.
- The F8 HTML file filters severities and groups `!important` rules.
- On a page with a canvas, the extension starts only CanvasAdapter and reads entities from `window.__BEE_ENTITIES__`.
- The extension popup closes after injecting.
- The PYTHON button stops the socket and ingest.
- `connect()` with the PYTHON button off does not open the socket.
- An intentional socket close does not look like a drop.
- An invalid `reconnectMs` falls back to 1500, and `snapshot()` does not throw on a circular value.
- The HUD is built with DOM nodes and `textContent`, without assigning HTML strings.
- The README is reorganized: quick try, screenshots, technical sections, extension and project structure.
- The simulated clock also runs in Node, without `requestAnimationFrame`.
- `sendData('clear', 'logs')` clears only that channel.
- Metrics, FPS and coordinates accept only finite numbers or numeric strings: `null`, booleans, arrays and empty strings do not become 0 or 1.
- `undefined` or invalid options fall back to the defaults.
- `destroy()` turns off active adapters.
- A reused payload does not rewrite rows already in the log.
- `formatSimTime(59960)` gives `01:00.0`.
- An adapter whose `enable()` or `disable()` fails leaves an error row, and a UI that throws does not break `sendData`.
- Docs, comments and UI strings are in English. The Italian README is kept as [README.it.md](README.it.md).

Full history, newest first: [CHANGELOG.md](https://github.com/antonioprosperi2-svg/BeeLadybug-universal/blob/main/CHANGELOG.md).

## Project structure

### Why this structure

The original `BeeLadybug` file was coupled to a game engine (entities,
hitboxes, `ctx.drawOverlay`). That does not scale to an HTML site or a Python
model. So the project starts over with two layers:

| Layer | Responsibility |
| --- | --- |
| `src/core/` | Simulated clock, buffers, graphs, cyberpunk overlay |
| `src/adapters/` | Translators. They turn a specific world into `sendData()` |

The overlay is **not** drawn on the Canvas. It is an HTML panel in Shadow DOM:
it works on top of a game, on top of a page, or on its own in a sandbox.

### Foldersù


```
bee-ladybug/
├── src/
│   ├── index.js
│   ├── index.d.ts
│   ├── core/
│   │   ├── AiAssistant.js
│   │   ├── BeeLadybugCore.js
│   │   ├── ReportExporter.js
│   │   └── UIOverlay.js
│   └── adapters/
│       ├── AntAdapter.js
│       ├── CanvasAdapter.js
│       ├── CSSAdapter.js
│       ├── SpiderAdapter.js
│       ├── WebDOMAdapter.js
│       └── python/
│           └── PythonBridge.js
├── extension/
│   ├── manifest.json
│   ├── popup.html
│   ├── popup.js
│   ├── content.src.js
│   ├── content.js          (generated by npm run build:extension)
│   ├── entity-bridge.js
│   └── icons/
│       ├── icon16.png
│       ├── icon48.png
│       └── icon128.png
├── scripts/
│   └── generate-extension-icons.js
├── examples/
│   ├── core.html
│   ├── core-sandbox.js
│   ├── canvas-sandbox.js
│   ├── dom.html
│   ├── dom-sandbox.js
│   ├── css-hunt.html
│   ├── css-hunt.js
│   ├── python.html
│   ├── python-sandbox.js
│   └── python/
│       └── sender.py
├── tests/
│   ├── adapter-registry.test.js
│   ├── ant-adapter.test.js
│   ├── canvas-adapter.test.js
│   ├── core.test.js
│   ├── css-adapter.test.js
│   ├── extension-content.test.js
│   ├── python-bridge.test.js
│   ├── report-exporter.test.js
│   ├── spider-adapter.test.js
│   └── webdom-adapter.test.js
├── docs/
│   ├── logo.jpg
│   ├── overlay-core.jpg
│   └── overlay-python.jpg
├── .github/workflows/ci.yml
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── SECURITY.md
├── eslint.config.js
├── index.html
├── package.json
├── LICENSE
├── tsconfig.json
├── README.md
└── README.it.md
```
## 🐝 The Bee Ecosystem

A family of lightweight, open-source tools in pure JavaScript, to learn, build and debug on the web:

```mermaid
graph LR
    A[🎓 BeeSchool<br/>Learn by breaking & fixing] -->|Build your first 2D game| B[🐝 BeeEngine JS<br/>2D game engine]
    B -->|Inspect & debug| C[🐞 BeeLadybug<br/>DOM & CSS inspector]
```

| Project | What it does | Links |
| :--- | :--- | :--- |
| **🎓 BeeSchool** | Browser playground to learn HTML, CSS & JS by breaking and fixing code. | [Try it](https://antonioprosperi2-svg.github.io/BeeSchool/) · [Repo](https://github.com/antonioprosperi2-svg/BeeSchool) |
| **🐝 BeeEngine JS** | Modular 2D game engine for HTML5 Canvas. | [Website](https://beeenginejs.com) · [Repo](https://github.com/antonioprosperi2-svg/BeeEngine-V2.5.0) |
| **🐞 BeeLadybug** | DOM and CSS inspector, also as a WordPress plugin. | [WordPress.org](https://wordpress.org/plugins/beeladybug/) · [Docs](https://beeenginejs.com/ladybug/plugin/) · [Repo](https://github.com/antonioprosperi2-svg/beeladybug-wordpress) |

> 💡 **Want to contribute?** Open an issue or pick a `good first issue` in any of the repos above. Ideas and PRs are welcome!

## How to contribute

The Core stays blind. If a feature needs to know about Canvas, DOM or
Python, it lives in an adapter. Core patches only for the clock, buffers,
protocol or shared UI.

Issues, forks and pull requests: [CONTRIBUTING.md](CONTRIBUTING.md). Community behavior: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report a vulnerability privately, as described in [SECURITY.md](SECURITY.md).
