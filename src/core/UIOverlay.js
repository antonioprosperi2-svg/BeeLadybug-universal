/**
 * UIOverlay — isolated cyberpunk HUD.
 *
 * Lives in Shadow DOM so host pages cannot restyle it. The core pushes
 * packets; this class only renders. Safe to skip entirely (headless core).
 */

function formatSimTime(ms) {
    const tenths = Math.round(Math.max(0, ms) / 100);
    const m = Math.floor(tenths / 600);
    const s = (tenths % 600) / 10;
    return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

const HOST_TAG = 'bee-ladybug-overlay';
const PANEL_STORE_KEY = 'bee-ladybug.panel';
const PANEL_COMPACT = 360;
const PANEL_WIDE = 680;
const PANEL_MIN_W = 340;

const STYLES = `
:host {
  all: initial;
  pointer-events: none;
}
.bl-root {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  font-family: ui-monospace, "Cascadia Code", "Fira Code", Consolas, monospace;
  color: #e9edf5;
}
.bl-root[data-visible="false"] {
  display: none;
}
.bl-panel {
  pointer-events: auto;
  position: absolute;
  top: 12px;
  left: 12px;
  width: 360px;
  min-width: 340px;
  max-width: 90vw;
  max-height: 90vh;
  resize: both;
  display: flex;
  flex-direction: column;
  background: rgba(13, 17, 23, 0.96);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border: 1px solid rgba(255, 59, 78, 0.55);
  border-radius: 10px;
  box-sizing: border-box;
  overflow: hidden;
}
.bl-panel::before {
  content: "";
  position: absolute;
  inset: 4px;
  border: 1px solid rgba(255, 211, 106, 0.12);
  pointer-events: none;
}
.bl-scan {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(
    to bottom,
    transparent 0 2px,
    rgba(0, 0, 0, 0.16) 2px 3px
  );
  opacity: 0.35;
}
.bl-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  margin: 8px 8px 4px;
  padding: 8px 10px;
  min-height: 28px;
  border: 1px solid #07090d;
  border-top-color: #aeb6c6;
  border-radius: 6px;
  background: linear-gradient(to bottom, #323a4a, #1a1f2a);
  box-shadow: 0 2px 0 #07090d, 0 3px 5px rgba(0, 0, 0, 0.45);
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.bl-head button {
  cursor: pointer;
  touch-action: manipulation;
}
.bl-panel[data-dragging="true"] .bl-head {
  cursor: grabbing;
}
.bl-panel[data-collapsed="true"] {
  display: none;
}
.bl-pill {
  pointer-events: auto;
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  margin: 0;
  padding: 6px 12px 6px 8px;
  border: 1px solid #07090d;
  border-top-color: #aeb6c6;
  border-radius: 999px;
  background: rgba(13, 17, 23, 0.96);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  box-shadow: 0 2px 0 #07090d, 0 3px 5px rgba(0, 0, 0, 0.45);
  color: #e9edf5;
  font: 700 12px ui-monospace, Consolas, monospace;
  letter-spacing: 0.04em;
  cursor: pointer;
  touch-action: none;
  user-select: none;
}
.bl-pill[hidden] {
  display: none;
}
.bl-pill[data-dragging="true"] {
  cursor: grabbing;
}
.bl-mark {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ff3b4e;
  position: relative;
  flex: 0 0 auto;
  box-shadow: 0 0 0 1px rgba(255, 211, 106, 0.35);
}
.bl-mark::before,
.bl-mark::after {
  content: "";
  position: absolute;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #12080a;
  top: 4px;
}
.bl-mark::before { left: 3px; }
.bl-mark::after { right: 3px; }
.bl-title {
  color: #ffd36a;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  white-space: nowrap;
}
.bl-badge {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: #6ee7ff;
  border: 1px solid rgba(110, 231, 255, 0.35);
  border-radius: 6px;
  padding: 4px 6px;
}
.bl-paused {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
  color: #0d1117;
  background: #ffd36a;
  border-radius: 6px;
  padding: 4px 3px;
}
.bl-paused[hidden],
.bl-badge[hidden] { display: none; }
.bl-mode-wrap {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  position: relative;
}
.bl-mode {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #3eea7a;
  border: 1px solid rgba(62, 234, 122, 0.45);
  border-radius: 6px;
  padding: 4px 6px;
}
.bl-mode[data-mode="FREEZE"] { color: #ff3b4e; }
.bl-mode[data-mode^="SLOW"] { color: #ffd36a; }
.bl-size {
  appearance: none;
  flex: 0 0 auto;
  margin: 0;
  padding: 4px 6px;
  border: 1px solid #07090d;
  border-top-color: #8fdfff;
  border-radius: 6px;
  background: linear-gradient(to bottom, #243038, #12181c);
  box-shadow: 0 1px 0 #07090d;
  color: #6ee7ff;
  font: 700 12px ui-monospace, Consolas, monospace;
  letter-spacing: 0.08em;
  line-height: 1.2;
  cursor: pointer;
}
.bl-size:hover,
.bl-size:focus-visible {
  color: #05060a;
  background: #6ee7ff;
  border-color: #6ee7ff;
  outline: none;
}
.bl-size[aria-pressed="true"] {
  color: #ffd36a;
  border-color: rgba(255, 211, 106, 0.75);
}
.bl-info {
  appearance: none;
  position: relative;
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid #07090d;
  border-top-color: #aeb6c6;
  border-radius: 50%;
  background: linear-gradient(to bottom, #323a4a, #1a1f2a);
  box-shadow: 0 1px 0 #07090d;
  color: #d0d6e2;
  font: 700 12px ui-monospace, Consolas, monospace;
  line-height: 1;
  cursor: help;
}
.bl-info:hover,
.bl-info:focus-visible {
  color: #ffd36a;
  border-color: #ffd36a;
  outline: none;
}
.bl-info-tip {
  display: none;
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: 228px;
  padding: 8px 9px;
  background: #0c0e14;
  border: 1px solid rgba(255, 211, 106, 0.45);
  color: #e9edf5;
  font: 400 12px/1.45 ui-monospace, Consolas, monospace;
  letter-spacing: 0;
  text-transform: none;
  z-index: 3;
  pointer-events: none;
  white-space: normal;
  text-align: left;
}
.bl-info:hover .bl-info-tip,
.bl-info:focus .bl-info-tip,
.bl-info:focus-visible .bl-info-tip {
  display: block;
}
.bl-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px 12px;
  padding: 8px 12px 6px;
  font-size: 12px;
  color: #d0d6e2;
}
.bl-stats b {
  color: #fff;
  font-weight: 700;
}
.bl-graph-wrap {
  padding: 0 12px 6px;
}
.bl-graph {
  display: block;
  width: 100%;
  height: 52px;
  background: #05060a;
  border: 1px solid rgba(255, 211, 106, 0.16);
}
.bl-graph-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #d0d6e2;
  margin-top: 3px;
  letter-spacing: 0.06em;
}
.bl-hud {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 2px 8px;
  padding: 4px 12px 8px;
  font-size: 12px;
  max-height: 88px;
  overflow: auto;
  border-top: 1px solid rgba(255, 255, 255, 0.04);
}
.bl-k { color: #d0d6e2; }
.bl-v { color: #e9edf5; }
.bl-console {
  flex: 1;
  min-height: 140px;
  overflow: auto;
  padding: 0;
  border-top: 1px solid rgba(255, 59, 78, 0.22);
  font-size: 12px;
  line-height: 1.45;
}
.bl-line {
  white-space: normal;
  word-break: break-word;
  padding: 3px 10px;
}
.bl-line:nth-child(even) { background: rgba(255, 255, 255, 0.055); }
.bl-line .t { color: #d0d6e2; margin-right: 8px; }
.bl-line .s { color: #6ee7ff; margin-right: 8px; }
.bl-line.info .m { color: #d0d6e2; }
.bl-line.warn .m { color: #ffd36a; }
.bl-line.error .m { color: #ff6b7d; }
.bl-line.debug .m { color: #d0d6e2; }
.bl-foot {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 18px 8px 10px;
  border-top: 1px solid rgba(255, 59, 78, 0.22);
}
.bl-btn {
  appearance: none;
  min-height: 28px;
  padding: 6px 10px;
  border-radius: 6px;
  background: linear-gradient(to bottom, #323a4a, #1a1f2a);
  color: #fff6d8;
  border: 1px solid #07090d;
  border-top-color: #aeb6c6;
  box-shadow: 0 2px 0 #07090d, 0 3px 5px rgba(0, 0, 0, 0.45);
  font: 700 12px ui-monospace, Consolas, monospace;
  letter-spacing: 0.04em;
  cursor: pointer;
}
.bl-btn:hover {
  background: linear-gradient(to bottom, #455066, #242b38);
  color: #fff;
}
.bl-btn:active {
  background: linear-gradient(to bottom, #12161e, #242b38);
  border-top-color: #07090d;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.7);
}
.bl-btn[data-hot="true"] {
  background: #ff3b4e;
  border-color: #6e1020;
  border-top-color: #ffb3bc;
  color: #0d1117;
  box-shadow: 0 2px 0 #4a0c16, 0 3px 5px rgba(0, 0, 0, 0.4);
}
.bl-btn[data-hot="true"]:hover {
  background: #ff6272;
  color: #0d1117;
}
.bl-btn[data-hot="true"]:active {
  background: #ff3b4e;
  color: #0d1117;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.45);
}
.bl-providers {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.bl-providers:empty {
  display: none;
}
.bl-adapters {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.bl-adapters:empty {
  display: none;
}
.bl-hotkeys {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.bl-hotkeys:empty {
  display: none;
}
.bl-scroll,
.bl-section,
.bl-section-body,
.bl-stats,
.bl-graph-wrap,
.bl-hud,
.bl-foot,
.bl-issues,
.bl-legend,
.bl-detail,
.bl-console,
.bl-section-toggle {
  background: rgba(13, 17, 23, 0.96);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.bl-scroll {
  overflow: auto;
  min-height: 0;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
}
.bl-section[data-section="events"] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
.bl-section[data-section="events"][data-open="false"] {
  flex: 0 0 auto;
}
.bl-section[data-section="events"][data-open="true"] > .bl-section-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.bl-section[hidden] { display: none; }
.bl-section-toggle {
  display: block;
  width: 100%;
  margin: 0;
  padding: 6px 10px;
  border: 0;
  border-top: 1px solid rgba(255, 59, 78, 0.28);
  color: #ffd36a;
  font: 700 12px ui-monospace, Consolas, monospace;
  letter-spacing: 0.14em;
  text-align: left;
  cursor: pointer;
}
.bl-section-toggle::before { content: "▾  "; }
.bl-section[data-open="false"] > .bl-section-toggle::before { content: "▸  "; }
.bl-section[data-open="false"] > .bl-section-body { display: none; }
.bl-issues {
  background: rgba(13, 17, 23, 0.96);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.bl-legend {
  display: flex;
  gap: 14px;
  padding: 4px 10px 2px;
  color: #d0d6e2;
  font-size: 12px;
}
.bl-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 5px;
  border-radius: 50%;
  vertical-align: baseline;
}
.bl-dot.bug { background: #ff3b4e; }
.bl-dot.info { background: #d0d6e2; }
.bl-cause > button,
.bl-cause-kids button,
.bl-note {
  display: block;
  width: 100%;
  margin: 0;
  padding: 4px 10px;
  border: 0;
  background: transparent;
  font: 12px ui-monospace, Consolas, monospace;
  line-height: 1.4;
  text-align: left;
}
.bl-cause > button,
.bl-cause-kids button {
  color: #ff6b7d;
  cursor: pointer;
}
.bl-cause-kids[hidden] { display: none; }
.bl-cause-kids button { padding-left: 22px; }
.bl-cause > button:hover,
.bl-cause-kids button:hover { background: rgba(255, 59, 78, 0.08); }
.bl-note { color: #d0d6e2; }
.bl-detail {
  max-height: 132px;
  overflow: auto;
  border-top: 1px solid rgba(255, 59, 78, 0.22);
}
.bl-detail[hidden] {
  display: none;
}
.bl-detail button {
  display: block;
  width: 100%;
  margin: 0;
  padding: 4px 10px;
  border: 0;
  background: transparent;
  color: #e9edf5;
  font: 12px ui-monospace, Consolas, monospace;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
}
.bl-detail button:nth-child(even) { background: rgba(255, 255, 255, 0.055); }
.bl-detail button[data-level="warn"] { color: #ffd36a; }
.bl-detail button[data-level="error"] { color: #ff6b7d; }
.bl-detail button[data-level="info"] { color: #d0d6e2; }
.bl-detail button:hover { background: rgba(255, 255, 255, 0.1); }
.bl-adapter {
  appearance: none;
  min-height: 28px;
  padding: 6px 10px;
  border-radius: 6px;
  background: linear-gradient(to bottom, #323a4a, #1a1f2a);
  color: #d0d6e2;
  border: 1px solid #07090d;
  border-top-color: #aeb6c6;
  box-shadow: 0 2px 0 #07090d, 0 3px 5px rgba(0, 0, 0, 0.45);
  font: 700 12px ui-monospace, Consolas, monospace;
  letter-spacing: 0.04em;
  cursor: pointer;
}
.bl-adapter:hover {
  background: linear-gradient(to bottom, #455066, #242b38);
  color: #fff;
}
.bl-adapter:active {
  background: linear-gradient(to bottom, #12161e, #242b38);
  border-top-color: #07090d;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.7);
}
.bl-adapter[data-hot="true"] {
  background: #ffd36a;
  color: #0d1117;
  border-color: #8a6a1e;
  border-top-color: #ffe7a3;
  box-shadow: 0 2px 0 #5c4510, 0 3px 5px rgba(0, 0, 0, 0.35);
}
.bl-adapter[data-hot="true"]:hover {
  background: #ffe08a;
  color: #0d1117;
}
.bl-adapter[data-hot="true"]:active {
  background: #e6bc55;
  color: #0d1117;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.35);
}
.bl-adapter[data-flash="true"] {
  animation: bl-adapter-flash 0.55s ease;
}
@keyframes bl-adapter-flash {
  0% {
    background: #ffd36a;
    color: #05060a;
    border-color: #ffd36a;
  }
  100% {
    background: #16181f;
  }
}
.bl-provider {
  appearance: none;
  min-width: 28px;
  min-height: 28px;
  padding: 6px 10px;
  border-radius: 6px;
  background: linear-gradient(to bottom, #323a4a, #1a1f2a);
  color: #fff6d8;
  border: 1px solid #07090d;
  border-top-color: #aeb6c6;
  box-shadow: 0 2px 0 #07090d, 0 3px 5px rgba(0, 0, 0, 0.45);
  font: 700 12px ui-monospace, Consolas, monospace;
  letter-spacing: 0.04em;
  cursor: pointer;
}
.bl-provider[data-hot="true"] {
  background: #6ee7ff;
  border-color: #6ee7ff;
  color: #05060a;
}
.bl-hint {
  margin-left: auto;
  font-size: 12px;
  color: #d0d6e2;
}
@media (prefers-reduced-motion: reduce) {
  .bl-scan { display: none; }
  .bl-adapter[data-flash="true"] {
    animation: none;
    background: #ffd36a;
    color: #05060a;
    border-color: #ffd36a;
  }
}
`;

export class UIOverlay {
    /**
     * @param {import('./BeeLadybugCore.js').BeeLadybugCore} core
     * @param {object} [options]
     */
    constructor(core, options = {}) {
        this.core = core;
        void options;
        this.#host = null;
        this.#root = null;
        this.#els = null;
        this.#stickBottom = true;
        this.#lastLogId = 0;
        this.#mounted = false;
        this.#providerSig = '';
        this.#adapterSig = '';
        this.#hotkeySig = '';
        this.#detail = [];
        this.#issues = [];
        this.#issueNotes = [];
        this.#openCauses = new Set();
        this.#flashAt = new Map();
        this.#flashTimers = new Map();
        this.#wide = false;
        this.#pill = false;
        this.#layoutHeight = null;
        this.#layoutWidth = null;
        this.#layoutLeft = null;
        this.#layoutTop = null;
        this.#drag = null;
        this.#panelObserver = null;
        this.#saveTimer = 0;
        this.#onPointerMove = (event) => this.#pointerMove(event);
        this.#onPointerUp = (event) => this.#pointerUp(event);
        this.#onViewport = () => this.#clampVisible(true);
    }

    #host;
    #root;
    #els;
    #stickBottom;
    #lastLogId;
    #mounted;
    #providerSig;
    #adapterSig;
    #hotkeySig;
    #detail;
    #issues;
    #issueNotes;
    #openCauses;
    #flashAt;
    #flashTimers;
    #wide;
    #pill;
    #layoutHeight;
    #layoutWidth;
    #layoutLeft;
    #layoutTop;
    #drag;
    #panelObserver;
    #saveTimer;
    #onPointerMove;
    #onPointerUp;
    #onViewport;

    /** @param {'auto' | HTMLElement} [target] */
    mount(target = 'auto') {
        if (typeof document === 'undefined') return this;
        const node = target === 'auto' || !target ? document.body : target;
        if (!node) {
            document.addEventListener('DOMContentLoaded', () => this.mount(target), { once: true });
            return this;
        }
        if (this.#mounted) this.unmount();

        if (typeof customElements !== 'undefined' && !customElements.get(HOST_TAG)) {
            customElements.define(HOST_TAG, class extends HTMLElement {});
        }

        this.#host = document.createElement(HOST_TAG);
        this.#root = this.#host.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = STYLES;
        const overlay = document.createElement('div');
        overlay.className = 'bl-root';
        overlay.setAttribute('data-visible', 'true');
        const pill = document.createElement('button');
        pill.className = 'bl-pill';
        pill.setAttribute('data-el', 'pill');
        pill.type = 'button';
        pill.hidden = true;
        pill.setAttribute('aria-label', 'Open BeeLadybug panel');
        const pillMark = document.createElement('span');
        pillMark.className = 'bl-mark';
        pillMark.setAttribute('aria-hidden', 'true');
        const pillFps = document.createElement('span');
        pillFps.setAttribute('data-el', 'pillFps');
        pillFps.textContent = '—';
        pill.append(pillMark, pillFps);
        const panel = document.createElement('div');
        panel.className = 'bl-panel';
        const scan = document.createElement('div');
        scan.className = 'bl-scan';
        const head = document.createElement('div');
        head.className = 'bl-head';
        const headMark = document.createElement('span');
        headMark.className = 'bl-mark';
        headMark.setAttribute('aria-hidden', 'true');
        const title = document.createElement('span');
        title.className = 'bl-title';
        title.textContent = 'BEE LADYBUG';
        const badge = document.createElement('span');
        badge.className = 'bl-badge';
        badge.setAttribute('data-el', 'badge');
        badge.textContent = 'CORE';
        const modeWrap = document.createElement('span');
        modeWrap.className = 'bl-mode-wrap';
        const mode = document.createElement('span');
        mode.className = 'bl-mode';
        mode.setAttribute('data-el', 'mode');
        mode.textContent = 'LIVE';
        const wideBtn = document.createElement('button');
        wideBtn.className = 'bl-size';
        wideBtn.setAttribute('data-el', 'wide');
        wideBtn.type = 'button';
        wideBtn.setAttribute('aria-pressed', 'false');
        wideBtn.setAttribute('aria-label', 'Wide panel');
        wideBtn.textContent = 'WIDE';
        const pillToggle = document.createElement('button');
        pillToggle.className = 'bl-size';
        pillToggle.setAttribute('data-el', 'pillToggle');
        pillToggle.type = 'button';
        pillToggle.setAttribute('aria-pressed', 'false');
        pillToggle.setAttribute('aria-label', 'Reduce to a pill');
        pillToggle.textContent = 'PILL';
        const infoBtn = document.createElement('button');
        infoBtn.className = 'bl-info';
        infoBtn.type = 'button';
        infoBtn.setAttribute('aria-describedby', 'bl-freeze-tip');
        infoBtn.setAttribute('aria-label', 'Freeze stops the simulated clock, not this overlay');
        const infoIcon = document.createElement('span');
        infoIcon.setAttribute('aria-hidden', 'true');
        infoIcon.textContent = 'ⓘ';
        const infoTip = document.createElement('span');
        infoTip.className = 'bl-info-tip';
        infoTip.id = 'bl-freeze-tip';
        infoTip.textContent = 'Freeze does not stop this overlay. It only stops the simulated clock. Adapters must listen for the sys event (op: freeze).';
        infoBtn.append(infoIcon, infoTip);
        modeWrap.append(mode, wideBtn, pillToggle, infoBtn);
        const paused = document.createElement('span');
        paused.className = 'bl-paused';
        paused.setAttribute('data-el', 'paused');
        paused.textContent = 'PAUSED';
        paused.hidden = true;
        head.append(headMark, title, badge, paused, modeWrap);
        const scroll = document.createElement('div');
        scroll.className = 'bl-scroll';
        const status = document.createElement('section');
        status.className = 'bl-section';
        status.setAttribute('data-section', 'status');
        status.setAttribute('data-open', 'true');
        const statusToggle = document.createElement('button');
        statusToggle.className = 'bl-section-toggle';
        statusToggle.type = 'button';
        statusToggle.setAttribute('data-section-toggle', '');
        statusToggle.setAttribute('aria-expanded', 'true');
        statusToggle.textContent = 'STATUS';
        const statusBody = document.createElement('div');
        statusBody.className = 'bl-section-body';
        const stats = document.createElement('div');
        stats.className = 'bl-stats';
        const hostStat = document.createElement('div');
        const hostFps = document.createElement('b');
        hostFps.setAttribute('data-el', 'hostFps');
        hostFps.textContent = '—';
        hostStat.append('HOST ', hostFps);
        const coreStat = document.createElement('div');
        const coreFps = document.createElement('b');
        coreFps.setAttribute('data-el', 'coreFps');
        coreFps.textContent = '—';
        coreStat.append('CORE ', coreFps);
        const frameStat = document.createElement('div');
        const frameEl = document.createElement('b');
        frameEl.setAttribute('data-el', 'frame');
        frameEl.textContent = '0';
        frameStat.append('FRAME ', frameEl);
        const simStat = document.createElement('div');
        const simEl = document.createElement('b');
        simEl.setAttribute('data-el', 'sim');
        simEl.textContent = '00:00.0';
        simStat.append('SIM ', simEl);
        stats.append(hostStat, coreStat, frameStat, simStat);
        const graphWrap = document.createElement('div');
        graphWrap.className = 'bl-graph-wrap';
        const graph = document.createElement('canvas');
        graph.className = 'bl-graph';
        graph.setAttribute('data-el', 'graph');
        graph.width = 336;
        graph.height = 52;
        const graphLabel = document.createElement('div');
        graphLabel.className = 'bl-graph-label';
        const graphName = document.createElement('span');
        graphName.setAttribute('data-el', 'graphName');
        graphName.textContent = 'HISTORY';
        const graphStats = document.createElement('span');
        graphStats.setAttribute('data-el', 'graphStats');
        graphStats.textContent = 'min —  max —';
        graphLabel.append(graphName, graphStats);
        graphWrap.append(graph, graphLabel);
        const hud = document.createElement('div');
        hud.className = 'bl-hud';
        hud.setAttribute('data-el', 'hud');
        statusBody.append(stats, graphWrap, hud);
        status.append(statusToggle, statusBody);
        const issues = document.createElement('section');
        issues.className = 'bl-section';
        issues.setAttribute('data-el', 'issues');
        issues.setAttribute('data-section', 'issues');
        issues.setAttribute('data-open', 'true');
        issues.hidden = true;
        const issuesToggle = document.createElement('button');
        issuesToggle.className = 'bl-section-toggle';
        issuesToggle.type = 'button';
        issuesToggle.setAttribute('data-section-toggle', '');
        issuesToggle.setAttribute('aria-expanded', 'true');
        issuesToggle.textContent = 'ISSUES';
        const issuesBody = document.createElement('div');
        issuesBody.className = 'bl-section-body';
        const legend = document.createElement('div');
        legend.className = 'bl-legend';
        const bugSpan = document.createElement('span');
        const bugDot = document.createElement('i');
        bugDot.className = 'bl-dot bug';
        bugSpan.append(bugDot, 'bug');
        const infoSpan = document.createElement('span');
        const infoDot = document.createElement('i');
        infoDot.className = 'bl-dot info';
        infoSpan.append(infoDot, 'info');
        legend.append(bugSpan, infoSpan);
        const issuesList = document.createElement('div');
        issuesList.setAttribute('data-el', 'issues-list');
        const notesEl = document.createElement('div');
        notesEl.setAttribute('data-el', 'notes');
        issuesBody.append(legend, issuesList, notesEl);
        issues.append(issuesToggle, issuesBody);
        const inspect = document.createElement('section');
        inspect.className = 'bl-section';
        inspect.setAttribute('data-el', 'inspect');
        inspect.setAttribute('data-section', 'inspect');
        inspect.setAttribute('data-open', 'true');
        inspect.hidden = true;
        const inspectToggle = document.createElement('button');
        inspectToggle.className = 'bl-section-toggle';
        inspectToggle.type = 'button';
        inspectToggle.setAttribute('data-section-toggle', '');
        inspectToggle.setAttribute('aria-expanded', 'true');
        inspectToggle.textContent = 'INSPECT';
        const inspectBody = document.createElement('div');
        inspectBody.className = 'bl-section-body';
        const detail = document.createElement('div');
        detail.className = 'bl-detail';
        detail.setAttribute('data-el', 'detail');
        detail.hidden = true;
        inspectBody.append(detail);
        inspect.append(inspectToggle, inspectBody);
        const events = document.createElement('section');
        events.className = 'bl-section';
        events.setAttribute('data-section', 'events');
        events.setAttribute('data-open', 'true');
        const eventsToggle = document.createElement('button');
        eventsToggle.className = 'bl-section-toggle';
        eventsToggle.type = 'button';
        eventsToggle.setAttribute('data-section-toggle', '');
        eventsToggle.setAttribute('aria-expanded', 'true');
        eventsToggle.textContent = 'EVENTS';
        const eventsBody = document.createElement('div');
        eventsBody.className = 'bl-section-body';
        const consoleBox = document.createElement('div');
        consoleBox.className = 'bl-console';
        consoleBox.setAttribute('data-el', 'console');
        consoleBox.setAttribute('role', 'log');
        consoleBox.setAttribute('aria-live', 'polite');
        eventsBody.append(consoleBox);
        events.append(eventsToggle, eventsBody);
        scroll.append(status, issues, inspect, events);
        const foot = document.createElement('div');
        foot.className = 'bl-foot';
        const slowBtn = document.createElement('button');
        slowBtn.className = 'bl-btn';
        slowBtn.setAttribute('data-act', 'slow');
        slowBtn.type = 'button';
        slowBtn.textContent = 'F3 SLOW';
        const freezeBtn = document.createElement('button');
        freezeBtn.className = 'bl-btn';
        freezeBtn.setAttribute('data-act', 'freeze');
        freezeBtn.type = 'button';
        freezeBtn.textContent = 'F4 STOP';
        const liveBtn = document.createElement('button');
        liveBtn.className = 'bl-btn';
        liveBtn.setAttribute('data-act', 'live');
        liveBtn.type = 'button';
        liveBtn.textContent = '1x LIVE';
        const pauseBtn = document.createElement('button');
        pauseBtn.className = 'bl-btn';
        pauseBtn.setAttribute('data-act', 'pause-log');
        pauseBtn.type = 'button';
        pauseBtn.textContent = 'PAUSE LOG';
        const exportBtn = document.createElement('button');
        exportBtn.className = 'bl-btn';
        exportBtn.setAttribute('data-act', 'export');
        exportBtn.type = 'button';
        exportBtn.textContent = 'F8 EXPORT';
        const hotkeys = document.createElement('span');
        hotkeys.className = 'bl-hotkeys';
        hotkeys.setAttribute('data-el', 'hotkeys');
        const askBtn = document.createElement('button');
        askBtn.className = 'bl-btn';
        askBtn.setAttribute('data-act', 'ask');
        askBtn.type = 'button';
        askBtn.textContent = 'ASK AI';
        const providers = document.createElement('span');
        providers.className = 'bl-providers';
        providers.setAttribute('data-el', 'providers');
        const adapters = document.createElement('span');
        adapters.className = 'bl-adapters';
        adapters.setAttribute('data-el', 'adapters');
        const hint = document.createElement('span');
        hint.className = 'bl-hint';
        hint.textContent = 'F2 overlay · F8 export';
        foot.append(slowBtn, freezeBtn, liveBtn, pauseBtn, exportBtn, hotkeys, askBtn, providers, adapters, hint);
        panel.append(scan, head, scroll, foot);
        overlay.append(pill, panel);
        this.#root.replaceChildren(style, overlay);

        this.#els = {
            root: this.#root.querySelector('.bl-root'),
            mode: this.#root.querySelector('[data-el="mode"]'),
            paused: this.#root.querySelector('[data-el="paused"]'),
            badge: this.#root.querySelector('[data-el="badge"]'),
            hostFps: this.#root.querySelector('[data-el="hostFps"]'),
            coreFps: this.#root.querySelector('[data-el="coreFps"]'),
            frame: this.#root.querySelector('[data-el="frame"]'),
            sim: this.#root.querySelector('[data-el="sim"]'),
            graph: this.#root.querySelector('[data-el="graph"]'),
            graphName: this.#root.querySelector('[data-el="graphName"]'),
            graphStats: this.#root.querySelector('[data-el="graphStats"]'),
            hud: this.#root.querySelector('[data-el="hud"]'),
            console: this.#root.querySelector('[data-el="console"]'),
            detail: this.#root.querySelector('[data-el="detail"]'),
            inspect: this.#root.querySelector('[data-el="inspect"]'),
            issues: this.#root.querySelector('[data-el="issues"]'),
            issuesList: this.#root.querySelector('[data-el="issues-list"]'),
            notes: this.#root.querySelector('[data-el="notes"]'),
            providers: this.#root.querySelector('[data-el="providers"]'),
            adapters: this.#root.querySelector('[data-el="adapters"]'),
            hotkeys: this.#root.querySelector('[data-el="hotkeys"]'),
            panel: this.#root.querySelector('.bl-panel'),
            wide: this.#root.querySelector('[data-el="wide"]'),
            pill: this.#root.querySelector('[data-el="pill"]'),
            pillFps: this.#root.querySelector('[data-el="pillFps"]'),
            pillToggle: this.#root.querySelector('[data-el="pillToggle"]')
        };

        this.#els.wide?.addEventListener('click', () => this.#toggleWide());
        this.#els.pillToggle?.addEventListener('click', () => this.#setPill(true));

        this.#root.querySelector('.bl-foot').addEventListener('click', (event) => {
            const btn = event.target.closest('[data-act]');
            if (!btn) return;
            const act = btn.getAttribute('data-act');
            if (act === 'slow') this.core.applySlowMo();
            else if (act === 'freeze') this.core.toggleFreeze();
            else if (act === 'live') this.core.restoreRealtime();
            else if (act === 'pause-log') this.core.toggleLogPause();
            else if (act === 'export') this.core.exportReport('html');
            else if (act === 'ask') this.core.ask();
            else if (act === 'assist') this.core.setActiveAssistant(btn.getAttribute('data-name'));
            else if (act === 'adapter') this.core.toggleAdapter(btn.getAttribute('data-name'));
        });

        this.#root.querySelector('.bl-scroll')?.addEventListener('click', (event) => {
            const toggle = event.target.closest('[data-section-toggle]');
            if (!toggle) return;
            const section = toggle.closest('.bl-section');
            if (!section) return;
            const open = section.dataset.open === 'false';
            section.dataset.open = open ? 'true' : 'false';
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        });

        this.#els.issues?.addEventListener('click', (event) => {
            if (event.target.closest('[data-section-toggle]')) return;
            const childBtn = event.target.closest('[data-target]');
            if (childBtn) {
                const item = this.#issues[Number(childBtn.getAttribute('data-issue'))];
                const child = item?.targets?.[Number(childBtn.getAttribute('data-target'))];
                if (child && typeof child.onSelect === 'function') child.onSelect();
                return;
            }
            const row = event.target.closest('[data-issue]');
            if (!row) return;
            const item = this.#issues[Number(row.getAttribute('data-issue'))];
            if (!item) return;
            const many = Array.isArray(item.targets) && item.targets.length > 1;
            if (many) {
                const key = item.key || item.text;
                if (this.#openCauses.has(key)) this.#openCauses.delete(key);
                else this.#openCauses.add(key);
                this.setIssues(this.#issues.concat(this.#issueNotes));
                return;
            }
            const only = item.targets?.[0];
            if (only && typeof only.onSelect === 'function') only.onSelect();
            else if (typeof item.onSelect === 'function') item.onSelect();
        });

        this.#root.querySelector('.bl-detail')?.addEventListener('click', (event) => {
            const row = event.target.closest('[data-detail]');
            if (!row) return;
            const item = this.#detail[Number(row.getAttribute('data-detail'))];
            if (item && typeof item.onSelect === 'function') item.onSelect();
        });

        this.#els.console.addEventListener('scroll', () => {
            const el = this.#els.console;
            this.#stickBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        });

        this.#restoreLayout();
        node.appendChild(this.#host);
        this.#mounted = true;
        this.#applyChrome();
        this.#clampVisible(false);
        this.#bindDrag();
        this.#watchViewport();
        this.#watchPanel();
        this.setVisible(this.core.visible);
        this.#replayLogs();
        this.render();
        return this;
    }

    unmount() {
        this.#stopDrag();
        this.#watchViewport(false);
        this.#stopPanelWatch();
        if (this.#host?.parentNode) this.#host.parentNode.removeChild(this.#host);
        this.#host = null;
        this.#root = null;
        this.#els = null;
        this.#mounted = false;
        this.#providerSig = '';
        this.#adapterSig = '';
        this.#hotkeySig = '';
        this.#detail = [];
        this.#issues = [];
        this.#issueNotes = [];
        this.#openCauses.clear();
        this.#clearFlashTimers();
        this.#flashAt.clear();
        this.#wide = false;
        this.#pill = false;
        this.#layoutHeight = null;
        this.#layoutWidth = null;
        this.#layoutLeft = null;
        this.#layoutTop = null;
        return this;
    }

    destroy() {
        this.unmount();
        this.core = null;
        return this;
    }

    setVisible(visible) {
        if (!this.#els) return this;
        this.#els.root.dataset.visible = visible ? 'true' : 'false';
        return this;
    }

    /**
     * @param {Array<{ text: string, level?: string, onSelect?: () => void }>} items
     */
    setDetail(items) {
        if (!this.#els?.detail) return this;
        const list = Array.isArray(items) ? items : [];
        this.#detail = list;
        const box = this.#els.detail;
        const section = this.#els.inspect;
        if (!list.length) {
            box.replaceChildren();
            box.hidden = true;
            if (section) section.hidden = true;
            return this;
        }
        const detailNodes = [];
        for (let i = 0; i < list.length; i++) {
            const level = list[i].level === 'error' || list[i].level === 'warn' ? list[i].level : 'info';
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('data-detail', String(i));
            button.setAttribute('data-level', level);
            button.textContent = String(list[i].text);
            detailNodes.push(button);
        }
        box.hidden = false;
        if (section) section.hidden = false;
        box.replaceChildren(...detailNodes);
        return this;
    }

    /**
     * Cause rows plus grey info notes. Bugs are red and expand; info stays grey.
     * @param {Array<{ text: string, level?: string, key?: string, onSelect?: () => void, targets?: Array<{ text: string, onSelect?: () => void }> }>} items
     */
    setIssues(items) {
        if (!this.#els?.issues || !this.#els.issuesList || !this.#els.notes) return this;
        const list = Array.isArray(items) ? items : [];
        const bugs = [];
        const notes = [];
        for (let i = 0; i < list.length; i++) {
            if (list[i].level === 'info') notes.push(list[i]);
            else bugs.push(list[i]);
        }
        const capped = bugs.slice(0, 10);
        this.#issues = capped;
        this.#issueNotes = notes;
        const section = this.#els.issues;
        if (!capped.length && !notes.length) {
            this.#els.issuesList.replaceChildren();
            this.#els.notes.replaceChildren();
            section.hidden = true;
            return this;
        }
        const causeNodes = [];
        for (let i = 0; i < capped.length; i++) {
            const item = capped[i];
            const targets = Array.isArray(item.targets) ? item.targets : [];
            const many = targets.length > 1;
            const open = many && this.#openCauses.has(item.key || item.text);
            const cause = document.createElement('div');
            cause.className = 'bl-cause';
            cause.setAttribute('data-open', open ? 'true' : 'false');
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('data-issue', String(i));
            button.textContent = `${many ? (open ? '▾ ' : '▸ ') : ''}${item.text}`;
            cause.append(button);
            if (many) {
                const kids = document.createElement('div');
                kids.className = 'bl-cause-kids';
                if (!open) kids.hidden = true;
                for (let j = 0; j < targets.length; j++) {
                    const child = document.createElement('button');
                    child.type = 'button';
                    child.setAttribute('data-issue', String(i));
                    child.setAttribute('data-target', String(j));
                    child.textContent = String(targets[j].text);
                    kids.append(child);
                }
                cause.append(kids);
            }
            causeNodes.push(cause);
        }
        this.#els.issuesList.replaceChildren(...causeNodes);
        const noteNodes = [];
        for (let i = 0; i < notes.length; i++) {
            const note = document.createElement('div');
            note.className = 'bl-note';
            note.textContent = String(notes[i].text);
            noteNodes.push(note);
        }
        this.#els.notes.replaceChildren(...noteNodes);
        section.hidden = false;
        return this;
    }

    onPacket(packet) {
        if (!this.#els || !packet) return;
        if (packet.type === 'sys') {
            // Rows recorded while paused are added to the view on resume.
            if (packet.payload.op === 'log-pause' && !packet.payload.paused) this.#replayLogs();
            return;
        }
        this.#flashAdapterButton(packet);
        if (this.core.logPaused) return;
        if (packet.level || packet.type === 'log' || packet.type === 'warn' || packet.type === 'error') {
            this.#appendLine(packet);
        }
    }

    onClear(channel) {
        if (!this.#els) return;
        if (!channel || channel === 'logs') {
            this.#els.console.replaceChildren();
            this.#lastLogId = 0;
        }
        if (!channel || channel === 'hud') this.#els.hud.replaceChildren();
    }

    render() {
        if (!this.#els || !this.core) return;
        const state = this.core.getState();
        const host = this.core.getHistory('fps');
        const primary = this.core.getPrimaryHistory();

        this.#els.mode.textContent = state.mode;
        this.#els.mode.dataset.mode = state.mode;
        this.#els.hostFps.textContent = host.values.length ? host.last.toFixed(1) : '—';
        this.#els.coreFps.textContent = state.coreFps.toFixed(1);
        if (this.#els.pillFps) {
            const fps = host.values.length ? host.last : state.coreFps;
            this.#els.pillFps.textContent = Number.isFinite(fps) ? `${fps.toFixed(1)} fps` : '—';
        }
        this.#els.frame.textContent = String(state.frameCount);
        this.#els.sim.textContent = formatSimTime(state.simTime);

        this.#paintGraph(primary);
        this.#renderHud(state.hud);
        this.#syncButtons(state);
        this.#syncProviders(state);
        this.#syncHotkeys(state);
        this.#syncAdapters(state);

        if (this.#stickBottom) {
            this.#els.console.scrollTop = this.#els.console.scrollHeight;
        }
    }

    #replayLogs() {
        const logs = this.core.getLogs();
        for (let i = 0; i < logs.length; i++) this.#appendLine(logs[i]);
    }

    #appendLine(packet) {
        if (!this.#els || packet.id <= this.#lastLogId) return;
        this.#lastLogId = packet.id;
        const line = document.createElement('div');
        const level = packet.level || 'info';
        line.className = `bl-line ${level}`;
        const msg = packet.payload.message ?? packet.payload.value ?? packet.type;
        const time = document.createElement('span');
        time.className = 't';
        time.textContent = formatSimTime(packet.simTime);
        const source = document.createElement('span');
        source.className = 's';
        source.textContent = String(packet.source);
        const message = document.createElement('span');
        message.className = 'm';
        message.textContent = String(msg);
        line.append(time, source, message);
        this.#els.console.appendChild(line);

        const max = this.core.maxLogs;
        while (this.#els.console.childElementCount > max) {
            this.#els.console.removeChild(this.#els.console.firstChild);
        }
    }

    #renderHud(hud) {
        const skip = new Set(['frame', 'sim', 'scale', 'fps']);
        const keys = Object.keys(hud).filter((k) => !skip.has(k));
        if (!keys.length) {
            const idleKey = document.createElement('span');
            idleKey.className = 'bl-k';
            idleKey.textContent = 'idle';
            const idleValue = document.createElement('span');
            idleValue.className = 'bl-v';
            idleValue.textContent = 'no adapter data';
            this.#els.hud.replaceChildren(idleKey, idleValue);
            return;
        }
        const hudNodes = [];
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            const entry = hud[key];
            const unit = entry.unit ? ` ${entry.unit}` : '';
            const keyEl = document.createElement('span');
            keyEl.className = 'bl-k';
            keyEl.textContent = key;
            const valueEl = document.createElement('span');
            valueEl.className = 'bl-v';
            valueEl.textContent = `${fmtHud(entry.value)}${unit}`;
            hudNodes.push(keyEl, valueEl);
        }
        this.#els.hud.replaceChildren(...hudNodes);
    }

    #syncButtons(state) {
        const slow = this.#root.querySelector('[data-act="slow"]');
        const freeze = this.#root.querySelector('[data-act="freeze"]');
        const live = this.#root.querySelector('[data-act="live"]');
        freeze.dataset.hot = state.frozen ? 'true' : 'false';
        slow.dataset.hot = !state.frozen && state.timeScale !== 1 ? 'true' : 'false';
        live.dataset.hot = !state.frozen && state.timeScale === 1 ? 'true' : 'false';
        const pause = this.#root.querySelector('[data-act="pause-log"]');
        if (pause) {
            pause.textContent = state.logPaused ? 'RESUME LOG' : 'PAUSE LOG';
            pause.dataset.hot = state.logPaused ? 'true' : 'false';
        }
        // PAUSED takes the CORE badge's place: both do not fit in the narrow header.
        if (this.#els.paused) this.#els.paused.hidden = !state.logPaused;
        if (this.#els.badge) this.#els.badge.hidden = state.logPaused;
        const ask = this.#root.querySelector('[data-act="ask"]');
        if (ask) {
            ask.dataset.hot = this.core.hasAssistant ? 'true' : 'false';
            ask.disabled = Boolean(this.core.assistantBusy);
        }
    }

    #syncProviders(state) {
        const wrap = this.#els.providers;
        if (!wrap) return;
        const names = Array.isArray(state.assistants) ? state.assistants : [];
        const active = state.assistant ?? '';
        const sig = `${names.join('\0')}\0${active}`;
        if (sig === this.#providerSig) return;
        this.#providerSig = sig;
        const providerNodes = [];
        for (let i = 0; i < names.length; i++) {
            const name = names[i];
            const button = document.createElement('button');
            button.className = 'bl-provider';
            button.setAttribute('data-act', 'assist');
            button.setAttribute('data-name', name);
            button.setAttribute('data-hot', name === active ? 'true' : 'false');
            button.type = 'button';
            button.title = String(name);
            button.textContent = abbrevName(name);
            providerNodes.push(button);
        }
        wrap.replaceChildren(...providerNodes);
    }

    #syncHotkeys(state) {
        const wrap = this.#els.hotkeys;
        if (!wrap) return;
        const list = (Array.isArray(state.adapters) ? state.adapters : []).filter((entry) => entry.hotkey);
        const sig = list.map((entry) => `${entry.name}\0${entry.label}\0${entry.enabled ? 1 : 0}`).join('\n');
        if (sig === this.#hotkeySig) return;
        this.#hotkeySig = sig;
        const hotkeyNodes = [];
        for (let i = 0; i < list.length; i++) {
            const entry = list[i];
            const button = document.createElement('button');
            button.className = 'bl-btn';
            button.setAttribute('data-act', 'adapter');
            button.setAttribute('data-name', entry.name);
            button.setAttribute('data-hot', entry.enabled ? 'true' : 'false');
            button.type = 'button';
            button.textContent = String(entry.label);
            hotkeyNodes.push(button);
        }
        wrap.replaceChildren(...hotkeyNodes);
    }

    #syncAdapters(state) {
        const wrap = this.#els.adapters;
        if (!wrap) return;
        const list = (Array.isArray(state.adapters) ? state.adapters : []).filter((entry) => !entry.hotkey);
        const sig = list.map((entry) => `${entry.name}\0${entry.label}\0${entry.enabled ? 1 : 0}`).join('\n');
        if (sig === this.#adapterSig) return;
        this.#adapterSig = sig;
        const adapterNodes = [];
        for (let i = 0; i < list.length; i++) {
            const entry = list[i];
            const button = document.createElement('button');
            button.className = 'bl-adapter';
            button.setAttribute('data-act', 'adapter');
            button.setAttribute('data-name', entry.name);
            button.setAttribute('data-hot', entry.enabled ? 'true' : 'false');
            button.type = 'button';
            button.title = String(entry.label);
            button.textContent = String(entry.label);
            adapterNodes.push(button);
        }
        wrap.replaceChildren(...adapterNodes);
    }

    #flashAdapterButton(packet) {
        if (packet.type !== 'warn' && packet.type !== 'telemetry') return;
        const wrap = this.#els.adapters;
        if (!wrap || !this.core || typeof this.core.getAdapters !== 'function') return;
        const name = packet.source;
        if (!this.core.getAdapters().some((entry) => entry.name === name)) return;

        const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(name)
            : name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const btn = wrap.querySelector(`[data-name="${escaped}"]`);
        if (!btn) return;

        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const last = this.#flashAt.get(name) ?? 0;
        if (now - last < 1500) return;
        this.#flashAt.set(name, now);

        btn.dataset.flash = 'false';
        void btn.offsetWidth;
        btn.dataset.flash = 'true';

        const prev = this.#flashTimers.get(name);
        if (prev && typeof clearTimeout === 'function') clearTimeout(prev);
        if (typeof setTimeout !== 'function') return;
        const timer = setTimeout(() => {
            this.#flashTimers.delete(name);
            if (btn.dataset.flash === 'true') btn.dataset.flash = 'false';
        }, 560);
        this.#flashTimers.set(name, timer);
    }

    #clearFlashTimers() {
        if (typeof clearTimeout !== 'function') {
            this.#flashTimers.clear();
            return;
        }
        for (const timer of this.#flashTimers.values()) clearTimeout(timer);
        this.#flashTimers.clear();
    }

    #toggleWide() {
        const panel = this.#els?.panel;
        if (!panel) return;
        this.#wide = !this.#wide;
        const width = Math.min(this.#wide ? PANEL_WIDE : PANEL_COMPACT, this.#widthCap());
        panel.style.width = `${Math.round(width)}px`;
        this.#layoutWidth = Math.round(width);
        this.#syncWideButton();
        this.#rememberLayout();
        if (this.core) this.#paintGraph(this.core.getPrimaryHistory());
    }

    #syncWideButton() {
        const btn = this.#els?.wide;
        if (!btn) return;
        btn.textContent = this.#wide ? 'COMPACT' : 'WIDE';
        btn.setAttribute('aria-pressed', this.#wide ? 'true' : 'false');
        btn.setAttribute('aria-label', this.#wide ? 'Compact panel' : 'Wide panel');
    }

    #restoreLayout() {
        const panel = this.#els?.panel;
        if (!panel) return;
        const saved = readPanelStore();
        if (!saved) {
            this.#syncWideButton();
            return;
        }
        this.#wide = saved.wide === true;
        let width = Number(saved.width);
        if (!Number.isFinite(width)) width = this.#wide ? PANEL_WIDE : PANEL_COMPACT;
        width = Math.min(Math.max(width, PANEL_MIN_W), this.#widthCap());
        panel.style.width = `${Math.round(width)}px`;
        this.#layoutWidth = Math.round(width);
        const height = Number(saved.height);
        if (Number.isFinite(height) && height >= 120) {
            const next = Math.min(height, this.#heightCap());
            panel.style.height = `${Math.round(next)}px`;
            this.#layoutHeight = Math.round(next);
        }
        const left = Number(saved.left);
        const top = Number(saved.top);
        if (Number.isFinite(left)) {
            panel.style.left = `${Math.round(left)}px`;
            this.#layoutLeft = Math.round(left);
        }
        if (Number.isFinite(top)) {
            panel.style.top = `${Math.round(top)}px`;
            this.#layoutTop = Math.round(top);
        }
        this.#pill = saved.pill === true;
        this.#syncWideButton();
        this.#syncPillButton();
    }

    #watchPanel() {
        const panel = this.#els?.panel;
        if (!panel || typeof ResizeObserver !== 'function') return;
        this.#panelObserver = new ResizeObserver(() => this.#onPanelSize());
        this.#panelObserver.observe(panel);
    }

    #stopPanelWatch() {
        if (this.#panelObserver) {
            this.#panelObserver.disconnect();
            this.#panelObserver = null;
        }
        if (this.#saveTimer && typeof clearTimeout === 'function') clearTimeout(this.#saveTimer);
        this.#saveTimer = 0;
    }

    #onPanelSize() {
        const panel = this.#els?.panel;
        const canvas = this.#els?.graph;
        if (!panel || !canvas || !this.core) return;
        if (canvas.clientWidth < 2 || canvas.clientHeight < 2) return;
        if (panel.style.height) {
            const height = Math.round(panel.getBoundingClientRect().height);
            if (height >= 120) this.#layoutHeight = height;
        }
        this.#paintGraph(this.core.getPrimaryHistory());
        this.#queueLayoutSave();
    }

    #queueLayoutSave() {
        if (typeof setTimeout !== 'function') {
            this.#rememberLayout();
            return;
        }
        if (this.#saveTimer) clearTimeout(this.#saveTimer);
        this.#saveTimer = setTimeout(() => {
            this.#saveTimer = 0;
            this.#rememberLayout();
        }, 150);
    }

    #rememberLayout() {
        const panel = this.#els?.panel;
        if (!panel || !panel.isConnected) return;
        let width = this.#layoutWidth;
        if (!this.#pill) {
            const rect = panel.getBoundingClientRect();
            if (rect.width >= 80) {
                width = Math.round(rect.width);
                this.#layoutWidth = width;
            }
            const offset = this.#offsetOf(panel);
            this.#layoutLeft = Math.round(offset.left);
            this.#layoutTop = Math.round(offset.top);
        }
        if (!(width >= 80)) return;
        const data = {
            width: Math.round(width),
            height: this.#layoutHeight,
            wide: this.#wide === true,
            left: Number.isFinite(this.#layoutLeft) ? this.#layoutLeft : 12,
            top: Number.isFinite(this.#layoutTop) ? this.#layoutTop : 12,
            pill: this.#pill === true
        };
        try {
            if (typeof localStorage === 'undefined') return;
            localStorage.setItem(PANEL_STORE_KEY, JSON.stringify(data));
        } catch {
            /* private mode, sandboxed frame, or a full quota */
        }
    }

    #widthCap() {
        if (typeof window === 'undefined') return PANEL_WIDE;
        const view = Number(window.innerWidth) || PANEL_COMPACT;
        return Math.max(PANEL_MIN_W, Math.floor(view * 0.9));
    }

    #heightCap() {
        if (typeof window === 'undefined') return 900;
        const view = Number(window.innerHeight) || 400;
        return Math.max(160, Math.floor(view * 0.9));
    }

    #bindDrag() {
        const head = this.#root?.querySelector('.bl-head');
        head?.addEventListener('pointerdown', (event) => this.#pointerDown(event, head, false));
        this.#els?.pill?.addEventListener('pointerdown', (event) => this.#pointerDown(event, this.#els.pill, true));
    }

    #pointerDown(event, handle, fromPill) {
        if (!handle || (event.button != null && event.button !== 0)) return;
        if (!fromPill && event.target.closest('button')) return;
        const el = fromPill ? this.#els?.pill : this.#els?.panel;
        if (!el) return;
        event.preventDefault();
        const origin = this.#offsetOf(el);
        this.#drag = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            left: origin.left,
            top: origin.top,
            moved: false,
            fromPill,
            handle
        };
        el.dataset.dragging = 'true';
        try {
            handle.setPointerCapture(event.pointerId);
        } catch {
            /* capture is optional; move events still arrive while the pointer stays down */
        }
        handle.addEventListener('pointermove', this.#onPointerMove);
        handle.addEventListener('pointerup', this.#onPointerUp);
        handle.addEventListener('pointercancel', this.#onPointerUp);
    }

    #pointerMove(event) {
        const drag = this.#drag;
        if (!drag || event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (Math.hypot(dx, dy) <= 10) return;
        drag.moved = true;
        const el = drag.fromPill ? this.#els?.pill : this.#els?.panel;
        if (!el) return;
        this.#moveEl(el, drag.left + dx, drag.top + dy);
    }

    #pointerUp(event) {
        const drag = this.#drag;
        if (!drag || event.pointerId !== drag.id) return;
        const reopen = event.type === 'pointerup' && drag.fromPill && !drag.moved;
        this.#stopDrag();
        this.#rememberLayout();
        if (reopen) this.#setPill(false);
    }

    #stopDrag() {
        const drag = this.#drag;
        if (drag?.handle) {
            drag.handle.removeEventListener('pointermove', this.#onPointerMove);
            drag.handle.removeEventListener('pointerup', this.#onPointerUp);
            drag.handle.removeEventListener('pointercancel', this.#onPointerUp);
        }
        this.#drag = null;
        if (this.#els?.panel) delete this.#els.panel.dataset.dragging;
        if (this.#els?.pill) delete this.#els.pill.dataset.dragging;
    }

    #watchViewport(on = true) {
        if (typeof window === 'undefined') return;
        window.removeEventListener('resize', this.#onViewport);
        if (on) window.addEventListener('resize', this.#onViewport);
    }

    #setPill(on) {
        const panel = this.#els?.panel;
        if (!panel) return;
        if (on && !this.#pill) {
            const rect = panel.getBoundingClientRect();
            if (rect.width >= 80) this.#layoutWidth = Math.round(rect.width);
            const offset = this.#offsetOf(panel);
            this.#layoutLeft = Math.round(offset.left);
            this.#layoutTop = Math.round(offset.top);
        }
        this.#pill = on === true;
        this.#applyChrome();
        const el = this.#pill ? this.#els.pill : panel;
        const left = Number.isFinite(this.#layoutLeft) ? this.#layoutLeft : 12;
        const top = Number.isFinite(this.#layoutTop) ? this.#layoutTop : 12;
        this.#moveEl(el, left, top);
        this.#syncPillButton();
        this.#rememberLayout();
        if (!this.#pill && this.core) this.#paintGraph(this.core.getPrimaryHistory());
    }

    #applyChrome() {
        const panel = this.#els?.panel;
        const pill = this.#els?.pill;
        if (panel) panel.dataset.collapsed = this.#pill ? 'true' : 'false';
        if (pill) pill.hidden = !this.#pill;
        this.#syncPillButton();
    }

    #syncPillButton() {
        const btn = this.#els?.pillToggle;
        if (!btn) return;
        btn.setAttribute('aria-pressed', this.#pill ? 'true' : 'false');
    }

    #clampVisible(save) {
        const el = this.#pill ? this.#els?.pill : this.#els?.panel;
        if (!el || el.hidden) return;
        const offset = this.#offsetOf(el);
        const left = Number.isFinite(this.#layoutLeft) ? this.#layoutLeft : offset.left;
        const top = Number.isFinite(this.#layoutTop) ? this.#layoutTop : offset.top;
        this.#moveEl(el, left, top);
        if (save) this.#queueLayoutSave();
    }

    #offsetOf(el) {
        const left = parseFloat(el.style.left);
        const top = parseFloat(el.style.top);
        if (Number.isFinite(left) && Number.isFinite(top)) return { left, top };
        const rect = el.getBoundingClientRect();
        return { left: rect.left, top: rect.top };
    }

    #moveEl(el, left, top) {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const width = rect.width || el.offsetWidth;
        const height = rect.height || el.offsetHeight;
        let x = left;
        let y = top;
        if (width >= 2 && height >= 2 && typeof window !== 'undefined') {
            const maxL = Math.max(0, window.innerWidth - width);
            const maxT = Math.max(0, window.innerHeight - height);
            x = Math.min(maxL, Math.max(0, left));
            y = Math.min(maxT, Math.max(0, top));
        }
        x = Math.round(x);
        y = Math.round(y);
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        this.#layoutLeft = x;
        this.#layoutTop = y;
        const other = el === this.#els?.panel ? this.#els?.pill : this.#els?.panel;
        if (other) {
            other.style.left = `${x}px`;
            other.style.top = `${y}px`;
        }
    }

    #paintGraph(series) {
        const canvas = this.#els?.graph;
        if (!canvas || !series || this.#pill) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = canvas.clientWidth;
        const cssH = canvas.clientHeight;
        if (cssW < 2 || cssH < 2) return;
        const pixelW = Math.round(cssW * dpr);
        const pixelH = Math.round(cssH * dpr);
        if (canvas.width !== pixelW || canvas.height !== pixelH) {
            canvas.width = pixelW;
            canvas.height = pixelH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = cssW;
        const h = cssH;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#05060a';
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(255, 211, 106, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.floor(h / 2) + 0.5);
        ctx.lineTo(w, Math.floor(h / 2) + 0.5);
        ctx.stroke();

        const values = series.values;
        this.#els.graphName.textContent = (series.name || 'HISTORY').toUpperCase();
        if (!values.length) {
            this.#els.graphStats.textContent = 'min —  max —';
            return;
        }

        const min = series.min;
        const max = series.max;
        const span = max - min || 1;
        ctx.beginPath();
        for (let i = 0; i < values.length; i++) {
            const x = (i / Math.max(values.length - 1, 1)) * (w - 2) + 1;
            const y = h - 3 - ((values[i] - min) / span) * (h - 6);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#ff3b4e';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        this.#els.graphStats.textContent = `min ${min.toFixed(1)}  max ${max.toFixed(1)}  avg ${series.avg.toFixed(1)}`;
    }
}

function readPanelStore() {
    try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(PANEL_STORE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object') return null;
        return data;
    } catch {
        return null;
    }
}

function abbrevName(name) {
    const s = String(name || '?');
    return s.slice(0, 2).toUpperCase();
}

function fmtHud(value) {
    if (value == null) return '—';
    if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value);
        } catch {
            return String(value);
        }
    }
    return String(value);
}
