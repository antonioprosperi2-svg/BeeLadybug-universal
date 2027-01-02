# Changelog 
[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-blue?logo=googlechrome)](https://chrome.google.com/webstore/detail/hoeblomajmbdbgkklcggiiolhigfkpak)
[![View sample report](https://img.shields.io/badge/View%20sample%20report-HTML-ff3b5c?style=flat)](https://beeenginejs.com/wp-content/uploads/2026/11/report-20261122-1736.html)
[![types](https://img.shields.io/npm/types/bee-ladybug)](https://www.npmjs.com/package/bee-ladybug)
[![npm](https://img.shields.io/npm/v/bee-ladybug)](https://www.npmjs.com/package/bee-ladybug)
[![download](https://img.shields.io/npm/dm/bee-ladybug)](https://www.npmjs.com/package/bee-ladybug)
[![](https://data.jsdelivr.com/v1/package/npm/bee-ladybug/badge)](https://www.jsdelivr.com/package/npm/bee-ladybug)
![licenza](https://img.shields.io/npm/l/bee-ladybug)
[![Socket Badge](https://badge.socket.dev/npm/package/bee-ladybug/0.6.23)](https://badge.socket.dev/npm/package/bee-ladybug/0.6.23)
[![size](https://img.shields.io/bundlephobia/minzip/bee-ladybug)](https://bundlephobia.com/package/bee-ladybug)
[![Snyk](https://snyk.io/test/npm/bee-ladybug/badge.svg)](https://security.snyk.io/package/npm/bee-ladybug)

<p align="center">
  <img src="https://beeenginejs.com/wp-content/uploads/2026/10/beeladybug-logo-animato-ezgif.com-effects.gif" alt="BeeEngine Logo" width="900" />
</p>

## Unreleased

### Fixed
- Group repeated ANT high-mutation-rate warnings in the HTML report, retaining raw log counts and JSON/CSV exports. (#12)
- Keep the newest paused log rows in order regardless of level, and report how many dropped rows were errors on resume. (#16)

## 0.6.23

### Fixed
- **PAUSE LOG** no longer discards rows that arrive while paused. It freezes the view only; the rows are recorded, exported and shown on resume. (#13)

## 0.6.22

### Added
- **PAUSE LOG** button in the panel, plus `pauseLog()`, `resumeLog()` and `toggleLogPause()`. While paused no new log rows are recorded; the rows already there stay visible and exportable (#8).

## 0.6.21

### Fixed
- CSS inspection no longer reports "invisible text" for links in closed dropdowns or for text hidden by a transparent parent (#7).

## 0.6.20

### Changed – Docs, comments and UI strings translated to English (Italian README kept as README.it.md). No logic changes.

## 0.6.19

- The sim clock runs in Node: without requestAnimationFrame the core ticks on an unref'd ~16 ms timer, and stop() cancels either.
- sendData('clear', 'logs') clears only that channel. The sys packet always keeps op 'clear'.
- Metrics, fps, coords and telemetry accept only finite numbers and non-empty numeric strings. null, booleans, arrays and empty strings no longer become 0 or 1.
- Undefined or invalid options (maxLogs, historySize, slowScale, keys) fall back to the defaults.
- destroy() disables every active adapter before dropping it.
- Plain-object payloads are copied, so reusing one object does not rewrite older log rows.
- formatSimTime rounds to tenths first: 59960 ms is "01:00.0", not "00:60.0".
- The overlay's own sim-time label uses the same rounding, so the panel no longer shows "00:60.0".
- registerAdapter(name, null) warns instead of throwing. A failing enable or disable also logs an error row. An overlay that throws in onPacket no longer breaks sendData. Hotkeys check the real target inside shadow DOM.

## 0.6.18

- README reorganized: 30-second quick try, screenshots, technical sections, browser extension, and project structure. No code changes.
- Release steps (npm login, npm publish, version rule) moved to CONTRIBUTING.md.

## 0.6.17

- The HUD no longer assigns HTML strings. Panel, issues, inspect rows, the event log, and adapter buttons are built with createElement, textContent, and replaceChildren, so page text is shown as text.

## 0.6.16

- The PYTHON button stops the socket and ingest. connect() with the button off remembers the url and does not open.
- An intentional close is not reported as a dropped socket and does not schedule a reconnect.
- An invalid reconnectMs falls back to 1500. snapshot() does not throw when a metric value is circular.

## 0.6.15

- The Spider attach log names only the observers that actually started. A missing PerformanceObserver logs once that long tasks and slow resources are not observed, without the two specific unavailable lines and without a Watching line.
- detach() clears the Spider history and the already-logged flags, so the next attach() starts empty and can log unavailability again. The SPIDER button only disconnects the observers and keeps the lists.
- A non-finite duration is ignored. The long-task telemetry duration is rounded, matching the snapshot value.

## 0.6.14

- The F8 HTML report filters every table from the severity counters and hides info rows until "mostra info (N)". Identical `!important` rules become one row with the element list in a details block. Skip-to-content controls that are invisible only until focus are left out of that file.
- Click blocked is a warning, "possible click blocked (verify)", and is skipped for SVG shapes and for a parent or child of the covered element. A cookie or consent banner does not raise click blocked; the report keeps one info row, "cookie banner open, covering page".

## 0.6.13

- `!important` longhands from one CSS rule are one row, with `×N` when the same rule or cause repeats. Stacking context is info unless `elementFromPoint` shows the element is really covered. Click blockers ignore ancestors and descendants. sr-only, `aria-hidden`, scroll containers and unloaded lazy images are not reported as visible bugs. `!important`, negative margins, stacking and overflow inside a scroller are info.

## 0.6.12

- Every HUD section keeps the opaque `#0d1117` background and the 6px blur in normal, WIDE, COMPACT and PILL. The header labels CORE, LIVE, WIDE, COMPACT and PILL use the same 6px corner radius as the footer buttons.

## 0.6.11

- The extension popup closes after it injects the HUD, so Space returns to the page instead of pressing the toolbar button again. A Space keydown in the content script still only blurs a focused HUD button and does not hide the panel.

## 0.6.10

- The HUD panel uses an opaque dark background (`#0d1117` at 96%) with a 6px backdrop blur, so the text stays readable on white pages. Footer buttons and the header bar are raised, with a 12px minimum and alternating rows in INSPECT and EVENTS.

## 0.6.9

- Chrome extension: a page with a canvas starts only CanvasAdapter (`autoPump`). DOM and CSS stay off until their HUD buttons. A page without a canvas starts DOM and CSS. Entities arrive from `window.__BEE_ENTITIES__` through a MAIN-world script that posts them every 100ms. Space and arrows no longer reactivate a focused HUD button.
- The HUD collapses repeated issues that share a selector and a message into one row with a count (`img.game-card__cover overflows viewport ×40`). `!important` physical longhands from the same rule and stylesheet render as one shorthand (`margin: 0px`); a missing side stays a longhand, and the F8 report keeps that shorthand plus any longhand from another sheet.

## 0.6.8

- Fixed: overlay canvas covered the game when the page styles all canvas elements. The same inline reset applies to the CanvasAdapter and WebDOMAdapter overlays. CSSAdapter draws with divs, so it has no canvas overlay to reset.

## 0.6.7

- The HUD panel can be dragged from its header and stays inside the screen. A header control collapses it to a pill with the ladybug mark and the FPS; clicking the pill opens the panel again. Position and that state are restored from localStorage with the other panel settings.

## 0.6.6

- The HUD panel resizes (360px default, up to 90vw and 90vh), the EVENTS log grows with it, and a WIDE/COMPACT control next to LIVE switches between 360px and 680px. Width, height and that choice are restored from localStorage, and the FPS graph redraws when the panel changes size.

## 0.6.5

- `AntAdapter` live warns skip the same noise as the report: `#wpadminbar` and its children, hidden nodes and 0×0 boxes no longer raise "High Mutation Rate".
- `characterData` records count on the parent element, so two text nodes in one element share one window and one warn.
- Hot rows expire with their window. Above 40 rows the one with the fewest mutations goes first, not the oldest.
- The selector escapes ids and class names, like `WebDOMAdapter`.
- Without a root or `MutationObserver`, or when `observe()` throws, `attach()` sends one clear `warn` and does not claim to be watching.
- New `setRoot(root)` restarts the counters on another root. `setRoot(null)` stops watching.

## 0.6.4

- CSS hunt: Ctrl, Cmd and Alt combinations (Ctrl+S, Cmd+S, Ctrl+P) reach the browser. While the overlay is hidden (F2) the hunt ignores keys and pointer, and its hover and pin boxes disappear with it.
- No inspection at (0,0) before the first mouse move.
- `scan()`, hover and pin skip hidden nodes, the WordPress admin bar, and blockers or stacking ancestors that belong to it, like the report does.
- Colors in modern syntax (`oklch()`, `lab()`, `color()`, `color-mix()`) are no longer reported as transparent text. Only a truly transparent color is.
- Disabled stylesheets and stylesheets whose `media` does not match are skipped when looking for `!important`.
- The report keeps every error: `MAX_SNAPSHOT` applies after the severity sort, so `will-change` hints cannot push a stacking error out.
- A stylesheet mutation is detected from the nodes added or removed, not from the whole subtree of the target.
- HUD states `css.target`, `css.hits` and `css.pin` reset when the hunt turns off, and `css.hits` resets when the pointer leaves every node.
- `cssPath` escapes ids and class names.
- `WebDOMAdapter`, `AntAdapter` and the report recognise the hunt boxes (`data-bee-ladybug-css`) as BeeLadybug chrome.

## 0.6.3

- `WebDOMAdapter.setRoot()` disconnects the old observer, creates one when the adapter started with `root: null`, and clears `hover` when it falls outside the new root. `setRoot(null)` stops observing.
- While the DOM button is off, mutations are not queued and no `mutate` warn or `mutations` metric is sent. Turning it off also cancels a pending flush.
- `detach()` resets hover, FPS and mutation counters, so a later `attach()` starts clean. The overlay of a re-attached adapter is visible again.
- The overlay resizes its bitmap and updates its style only when a value changes.
- The HUD `display` state returns to `—` when the hover leaves a node.
- `domNoiseQuiet` is exported from the package index and typed in `index.d.ts`.

## 0.6.2

- `CanvasAdapter`: "left collision" prints the entity name, also for entities with an `id` and names that contain `:`.
- The hitbox overlay mounts only when a host canvas exists. Without one, `attach()` emits a single `warn` and `pump()` draws nothing while telemetry keeps running. `setCanvas(null)` unmounts the overlay.
- The overlay resizes its bitmap and updates its style only when a value changes.
- `detach()` resets collision state, FPS samples and timing, so a later `attach()` starts clean.
- New `stopAutoPump()` stops the internal loop and makes a manual `pump()` valid again.

## 0.6.1

- Identical report rows (selector, rule and value) collapse to one line with a `×N` count. Repeated errors count once in the summary.
- The summary counts CORE · LOG as well as adapter rows. Severity `warm` is stored as `warn`.
- Every descendant of `#wpadminbar` stays out of the report, including `span.ab-icon`. Hitbox coordinates are rounded to one decimal.
- The downloaded file is already named `report-YYYYMMDD-HHMM.html`.

## 0.6.0

- F8 and the overlay button **F8 EXPORT** download an HTML telemetry report. `exportReport()` also returns JSON and CSV.
- Attached adapters add their own rows: canvas hitboxes and FPS, DOM layout, CSS hunt, hot mutation nodes, long tasks, slow resources, and the latest Python metrics.
- A headless core returns the report and does not download a file.

## 0.5.4

- CSS hunt walks ancestors and groups stacking contexts by cause, for example `div.hero creates stacking context (transform) - z-index of 3 children is trapped`. Idea from Rishabh Mishra.
- `will-change: transform` or `opacity` is a grey info hint with a z-index note on the same line, not a red bug.

## 0.5.3

- Issues group by cause: one red line such as `body::after blocks clicks on 10 elements`, expanded on click.
- An unreadable stylesheet is a single grey info line per sheet. It is not repeated on every element and it is not a bug.
- The overlay stays within 50vh and scrolls inside. Status, Issues, Inspect and Events collapse. Issues opens with a red/grey legend.

## 0.5.2

- Distorted images compare the file ratio with the rendered box from `getBoundingClientRect`, only when computed `object-fit` is `fill`.
- While CSS hunt is on, DOM hover and attribute-mutation lines stay out of the event list unless F3 SLOW is on. Each CSS issue is logged once per element every 5 seconds.
- `P` pins the inspector on the current element. Click-blocked and overflow causes stay in an Issues list (max 10, newest first) that does not scroll with the console.

## 0.5.1

- CSS scan keeps the element that causes a viewport overflow. Ancestors that only echo a descendant (±2px), or whose own width fits, are skipped.
- Duplicate scan rows collapse to one line with a count (`article overflows viewport ×4`) and sort by severity: overflow, click blocker, invisible text, distorted image, `!important`.
- A clean hover or a clean scan stays out of the event list unless F3 SLOW is on.

## 0.5.0

- CSS hunt (`F6`): `CSSAdapter` flags `!important` rules, viewport overflow, negative margins, invisible text, click blockers (including fixed `html`/`body` pseudos) and images distorted by `object-fit: fill`.
- `S` while hunt is on scans the page and lists the top offenders. Click a row in the overlay to draw a red outline.
- Stylesheet rules are cached and rebuilt only when a `<style>` or `<link>` changes.
- Demo: `examples/css-hunt.html`.
