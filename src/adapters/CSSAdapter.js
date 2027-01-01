/**
 * CSSAdapter — CSS hunt.
 *
 * Hover an element to list !important hits, viewport overflow, negative
 * margins, invisible text, click blockers and stretched images. The core
 * only receives packets and detail rows; it does not parse CSS.
 * `snapshot()` repeats that scan for the report while the hunt is off.
 *
 * @example
 * const css = new CSSAdapter(core);
 * css.attach();
 * // F6 toggles hunt. S scans the page while hunt is on.
 */

import { isReportNoise } from '../core/ReportExporter.js';

const MAX_SNAPSHOT = 80;

export const CSS_ADAPTER_DEFAULTS = Object.freeze({
    source: 'css',
    hotkey: 'F6',
    scanKey: 'KeyS',
    pinKey: 'KeyP',
    label: 'F6 CSS',
    maxScan: 8,
    issueWindow: 5000,
    maxIssues: 10
});

export class CSSAdapter {
    /**
     * @param {import('../core/BeeLadybugCore.js').BeeLadybugCore} core
     * @param {Partial<typeof CSS_ADAPTER_DEFAULTS>} [options]
     */
    constructor(core, options = {}) {
        const cfg = { ...CSS_ADAPTER_DEFAULTS, ...options };
        this.core = core;
        this.source = cfg.source;
        this.hotkey = cfg.hotkey;
        this.scanKey = cfg.scanKey;
        this.pinKey = cfg.pinKey;
        this.label = cfg.label;
        this.maxScan = cfg.maxScan;
        this.issueWindow = cfg.issueWindow;
        this.maxIssues = cfg.maxIssues;

        this.#attached = false;
        this.#active = false;
        this.#rules = [];
        this.#sheetsDirty = true;
        this.#x = 0;
        this.#y = 0;
        this.#rafId = 0;
        this.#lastEl = null;
        this.#pinned = null;
        this.#panelLock = false;
        this.#issues = [];
        this.#notes = [];
        this.#seenSheets = new Set();
        this.#issueLog = new Map();
        this.#hoverBox = null;
        this.#pinBox = null;
        this.#observer = null;
        this.#unsubscribe = null;
        this.#hasPointer = false;
        this.#onMove = (event) => {
            if (this.core && this.core.visible === false) return;
            this.#x = event.clientX;
            this.#y = event.clientY;
            this.#hasPointer = true;
            this.#schedule();
        };
        this.#onKey = (event) => this.#handleKey(event);
        this.#onScroll = () => this.#placeBoxes();
        this.#onMutate = (records) => {
            if (!records.some(touchesSheet)) return;
            this.#sheetsDirty = true;
            if (this.#hasPointer) this.#schedule();
        };
    }

    #attached;
    #active;
    #rules;
    #sheetsDirty;
    #x;
    #y;
    #rafId;
    #lastEl;
    #pinned;
    #panelLock;
    #issues;
    #notes;
    #seenSheets;
    #issueLog;
    #hoverBox;
    #pinBox;
    #observer;
    #unsubscribe;
    /** True after the first mousemove: before that (x, y) is not a real pointer. */
    #hasPointer;
    #onMove;
    #onKey;
    #onScroll;
    #onMutate;

    get active() {
        return this.#active;
    }

    attach() {
        if (this.#attached) return this;
        this.#attached = true;
        if (this.core && typeof this.core.subscribe === 'function') {
            this.#unsubscribe = this.core.subscribe((packet) => this.#onCore(packet));
        }
        this.core?.registerAdapter('css', {
            label: this.label,
            hotkey: this.hotkey,
            enabled: false,
            enable: () => this.#enable(),
            disable: () => this.#disable(),
            snapshot: () => this.snapshot()
        });
        this.core?.sendData('log', {
            source: this.source,
            message: 'CSSAdapter attached. F6 CSS hunt. S scans. P pins the panel.'
        });
        this.core?.sendData('state', {
            source: this.source,
            key: 'css.hunt',
            value: 'off'
        });
        return this;
    }

    detach() {
        if (!this.#attached) return this;
        this.#disable();
        this.#attached = false;
        if (this.#unsubscribe) this.#unsubscribe();
        this.#unsubscribe = null;
        this.core?.unregisterAdapter('css');
        return this;
    }

    #onCore(packet) {
        if (packet.type !== 'sys' || packet.payload?.op !== 'visibility') return;
        this.#placeBoxes();
    }

    #boxesVisible() {
        return !(this.core && this.core.visible === false);
    }

    /** Page scan. Click a row to outline one element of that group. */
    scan() {
        if (!this.#active || typeof document === 'undefined') return this;
        if (this.#sheetsDirty) this.#rebuildSheets();
        const nodes = document.body ? document.body.querySelectorAll('*') : [];
        const controls = expandedControls();
        resetCookieCover();
        const overflow = [];
        const rows = [];
        for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            if (!el || isBeeChrome(el) || isSkippedTag(el) || isReportNoise(el)) continue;
            const measured = measureViewportOverflow(el);
            if (measured) overflow.push(measured);
            const findings = [];
            pushNegativeMargins(el, findings);
            pushInvisible(el, findings, controls);
            pushBlockers(el, findings, true);
            pushImage(el, findings);
            pushStacking(el, findings, true);
            pushImportant(el, this.#rules, findings);
            for (let j = 0; j < findings.length; j++) {
                rows.push({ el, selector: cssPath(el), ...findings[j] });
            }
        }
        const causes = keepOverflowCauses(overflow);
        for (let i = 0; i < causes.length; i++) {
            const cause = causes[i];
            rows.push({
                el: cause.el,
                selector: cssPath(cause.el),
                kind: 'overflows viewport',
                rank: 0,
                level: overflowLevel(cause.el),
                score: cause.score
            });
        }
        const banner = takeCookieCover();
        if (banner) rows.push(banner);
        const groups = groupIssues(rows);
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            this.#rememberCause(row.el, row.selector, row.kind, row.level);
        }
        this.#publishIssues();
        const shown = groups.slice(0, this.maxScan);
        const items = shown.map((group) => ({
            level: group.level,
            text: formatIssue(group),
            onSelect: () => this.#pin(group.el)
        }));
        this.#lastEl = null;
        this.core?.publishDetail(items);
        this.core?.sendData('state', {
            source: this.source,
            key: 'css.scan',
            value: String(shown.length)
        });
        if (shown.length || isVerbose(this.core)) {
            this.core?.sendData('warn', {
                source: this.source,
                message: shown.length
                    ? `scan ${shown.length} issue(s). Click a row to outline it.`
                    : 'scan clean: no causes found.'
            });
        }
        return this;
    }

    /**
     * Full hunt scan for the report. Hunt can stay off: nothing is logged,
     * pinned, or published. Hidden boxes, WordPress admin, and BeeLadybug
     * chrome are skipped.
     * @returns {{ name: string, items: Array<{ severity: string, selector: string, rule: string, value: string, source: string }> } | null}
     */
    snapshot() {
        if (!this.#attached) return null;
        if (typeof document === 'undefined' || !document.body) return { name: 'css', items: [] };

        const built = collectImportantRules();
        const nodes = document.body.querySelectorAll('*');
        const controls = expandedControls();
        resetCookieCover();
        const overflow = [];
        const rows = [];
        for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            if (!el || isBeeChrome(el) || isSkippedTag(el) || isReportNoise(el)) continue;
            const measured = measureViewportOverflow(el);
            if (measured) overflow.push(measured);
            const findings = [];
            pushNegativeMargins(el, findings);
            pushInvisible(el, findings, controls);
            pushBlockers(el, findings, true);
            pushImage(el, findings);
            pushStacking(el, findings, true);
            pushImportant(el, built.rules, findings);
            for (let j = 0; j < findings.length; j++) {
                rows.push({ el, selector: cssPath(el), ...findings[j] });
            }
        }
        const kept = keepOverflowCauses(overflow);
        for (let i = 0; i < kept.length; i++) {
            const cause = kept[i];
            rows.push({
                el: cause.el,
                selector: cssPath(cause.el),
                kind: 'overflows viewport',
                rank: 0,
                level: overflowLevel(cause.el),
                score: cause.score
            });
        }
        const banner = takeCookieCover();
        if (banner) rows.push(banner);

        let causes = [];
        const plain = [];
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            if (describeCause(row.kind, row.selector)) {
                // No cap here: MAX_SNAPSHOT applies after the severity sort, so an info row
                // can never push a real error out.
                causes = addCause(causes, { kind: row.kind, path: row.selector, el: row.el, level: row.level }, Infinity);
            } else {
                plain.push(row);
            }
        }

        const items = [];
        for (let i = 0; i < causes.length; i++) {
            const entry = causes[i];
            items.push({
                severity: reportSeverity(entry.level),
                selector: entry.cause,
                rule: causeRule(entry.type),
                value: formatCause(entry),
                source: this.source
            });
        }
        const groups = groupIssues(plain);
        for (let i = 0; i < groups.length; i++) {
            const group = groups[i];
            const count = group.count > 1 ? ` ×${group.count}` : '';
            items.push({
                severity: reportSeverity(group.level),
                selector: group.selector,
                rule: plainRule(group.kind),
                value: `${group.kind}${count}`,
                source: this.source
            });
        }
        for (let i = 0; i < built.unreadable.length; i++) {
            const label = built.unreadable[i];
            items.push({
                severity: 'ok',
                selector: label,
                rule: 'unreadable sheet',
                value: label,
                source: this.source
            });
        }
        items.sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
        if (items.length > MAX_SNAPSHOT) items.length = MAX_SNAPSHOT;
        return { name: 'css', items };
    }

    #enable() {
        if (this.#active || typeof document === 'undefined' || typeof window === 'undefined') return;
        this.#active = true;
        this.#sheetsDirty = true;
        this.#mountBoxes();
        window.addEventListener('mousemove', this.#onMove, true);
        window.addEventListener('keydown', this.#onKey);
        window.addEventListener('scroll', this.#onScroll, true);
        window.addEventListener('resize', this.#onScroll);
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
            this.#observer = new MutationObserver(this.#onMutate);
            this.#observer.observe(document.documentElement, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['href', 'rel', 'media', 'disabled', 'type'],
                characterData: true
            });
        }
        this.#rebuildSheets();
        this.core?.sendData('state', { source: this.source, key: 'css.hunt', value: 'on' });
        this.core?.sendData('log', {
            source: this.source,
            message: 'CSS hunt on. Hover an element, P pins the panel, S scans.'
        });
    }

    #disable() {
        if (!this.#active) return;
        this.#active = false;
        this.#hasPointer = false;
        if (typeof window !== 'undefined') {
            window.removeEventListener('mousemove', this.#onMove, true);
            window.removeEventListener('keydown', this.#onKey);
            window.removeEventListener('scroll', this.#onScroll, true);
            window.removeEventListener('resize', this.#onScroll);
        }
        if (this.#rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.#rafId);
        this.#rafId = 0;
        if (this.#observer) this.#observer.disconnect();
        this.#observer = null;
        this.#lastEl = null;
        this.#pinned = null;
        this.#panelLock = false;
        this.#issues = [];
        this.#notes = [];
        this.#seenSheets.clear();
        this.#issueLog.clear();
        this.#unmountBoxes();
        this.core?.publishDetail([]);
        this.core?.publishIssues([]);
        this.core?.sendData('state', { source: this.source, key: 'css.hunt', value: 'off' });
        this.core?.sendData('state', { source: this.source, key: 'css.target', value: '—' });
        this.core?.sendData('state', { source: this.source, key: 'css.hits', value: '0' });
        this.core?.sendData('state', { source: this.source, key: 'css.pin', value: 'off' });
        this.core?.sendData('log', { source: this.source, message: 'CSS hunt off.' });
    }

    #handleKey(event) {
        if (!this.#active || event.repeat) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (this.core && this.core.visible === false) return;
        if (isTypingTarget(event.target)) return;
        if (event.code === this.pinKey) {
            event.preventDefault();
            this.#togglePanelPin();
            return;
        }
        if (event.code !== this.scanKey) return;
        event.preventDefault();
        this.#panelLock = false;
        this.scan();
    }

    #schedule() {
        if (!this.#active || this.#rafId || typeof requestAnimationFrame !== 'function') return;
        this.#rafId = requestAnimationFrame(() => {
            this.#rafId = 0;
            if (!this.#active) return;
            if (this.#sheetsDirty) this.#rebuildSheets();
            this.#inspect(this.#x, this.#y);
        });
    }

    #rebuildSheets() {
        this.#sheetsDirty = false;
        const built = collectImportantRules();
        this.#rules = built.rules;
        for (let i = 0; i < built.unreadable.length; i++) this.#rememberSheet(built.unreadable[i]);
        this.#publishIssues();
    }

    #inspect(x, y) {
        const el = pickElement(x, y);
        placeBox(this.#hoverBox, el, this.#boxesVisible());
        if (this.#panelLock) return;
        if (el === this.#lastEl) return;
        this.#lastEl = el;
        if (!el) {
            this.core?.publishDetail([]);
            this.core?.sendData('state', { source: this.source, key: 'css.target', value: '—' });
            this.core?.sendData('state', { source: this.source, key: 'css.hits', value: '0' });
            return;
        }
        const findings = [];
        resetCookieCover();
        pushImportant(el, this.#rules, findings);
        pushOverflow(el, findings);
        pushInvisible(el, findings);
        pushBlockers(el, findings, true);
        const banner = takeCookieCover();
        if (banner) findings.push(banner);
        pushImage(el, findings);
        pushStacking(el, findings, true);
        const path = cssPath(el);
        this.core?.sendData('state', { source: this.source, key: 'css.target', value: path });
        this.core?.sendData('state', {
            source: this.source,
            key: 'css.hits',
            value: String(findings.length)
        });
        this.core?.publishDetail(findings.map((hit) => ({
            level: hit.level,
            text: `${path}  ${hit.text}`,
            onSelect: () => this.#pin(el)
        })));
        this.#stickFindings(el, path, findings);
        if (!findings.length) {
            if (isVerbose(this.core)) {
                this.core?.sendData('log', { source: this.source, message: `${path}  clean` });
            }
            return;
        }
        this.#logFindings(path, findings);
    }

    #togglePanelPin() {
        if (this.#panelLock) {
            this.#panelLock = false;
            this.#pinned = null;
            placeBox(this.#pinBox, null, this.#boxesVisible());
            this.core?.sendData('state', { source: this.source, key: 'css.pin', value: 'off' });
            this.core?.sendData('log', { source: this.source, message: 'CSS pin off.' });
            this.#lastEl = null;
            this.#schedule();
            return;
        }
        const el = this.#lastEl;
        if (!el) return;
        this.#panelLock = true;
        this.#pin(el);
        const path = cssPath(el);
        this.core?.sendData('state', { source: this.source, key: 'css.pin', value: path });
        this.core?.sendData('log', { source: this.source, message: `CSS pin ${path}` });
    }

    #logFindings(path, findings) {
        const now = nowMs();
        for (let i = 0; i < findings.length; i++) {
            const hit = findings[i];
            const text = hit.text || hit.kind || '';
            if (!text || text.startsWith('unreadable sheet:') || hit.level === 'info') continue;
            if (!rememberIssue(this.#issueLog, `${path}\0${text}`, now, this.issueWindow)) continue;
            const level = hit.level === 'error' ? 'error' : 'warn';
            this.core?.sendData(level, {
                source: this.source,
                message: `${path}  ${text}`
            });
        }
    }

    #stickFindings(el, path, findings) {
        let changed = false;
        for (let i = 0; i < findings.length; i++) {
            const hit = findings[i];
            if (hit.kind === 'overflows viewport' && !elementCausesOverflow(el)) continue;
            if (this.#rememberCause(el, path, hit.kind, hit.level)) changed = true;
        }
        if (changed) this.#publishIssues();
    }

    #rememberCause(el, path, kind, level) {
        const next = addCause(this.#issues, { kind, path, el, level }, this.maxIssues);
        if (next === this.#issues) return false;
        this.#issues = next;
        return true;
    }

    #rememberSheet(href) {
        const label = String(href || '');
        if (!label || this.#seenSheets.has(label)) return;
        this.#seenSheets.add(label);
        this.#notes.push({ text: `unreadable sheet: ${label}` });
        this.core?.sendData('log', {
            source: this.source,
            level: 'info',
            message: `unreadable sheet: ${label}`
        });
    }

    #publishIssues() {
        const bugs = [];
        const notes = this.#notes.map((note) => ({
            level: 'info',
            key: note.text,
            text: note.text
        }));
        for (let i = 0; i < this.#issues.length; i++) {
            const entry = this.#issues[i];
            const shown = uniqueTargetTexts(entry.targets);
            const item = {
                key: entry.key,
                text: formatCause(entry),
                targets: shown.map((target) => ({
                    text: target.text,
                    onSelect: () => this.#pin(target.el)
                }))
            };
            const level = entry.level === 'info' || entry.level === 'warn' ? entry.level : 'error';
            if (level === 'info') notes.push({ ...item, level });
            else bugs.push({ ...item, level });
        }
        this.core?.publishIssues(bugs.concat(notes));
    }

    #pin(el) {
        this.#pinned = el;
        placeBox(this.#pinBox, el, this.#boxesVisible());
        if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        }
    }

    #placeBoxes() {
        const visible = this.#boxesVisible();
        placeBox(this.#hoverBox, this.#lastEl, visible);
        placeBox(this.#pinBox, this.#pinned, visible);
    }

    #mountBoxes() {
        if (typeof document === 'undefined' || this.#hoverBox) return;
        this.#hoverBox = makeBox('hover', '1px solid #ffd36a', 'transparent');
        this.#pinBox = makeBox('pin', '2px solid #ff3b4e', 'rgba(255, 59, 78, 0.12)');
        document.body.appendChild(this.#hoverBox);
        document.body.appendChild(this.#pinBox);
    }

    #unmountBoxes() {
        this.#hoverBox?.remove();
        this.#pinBox?.remove();
        this.#hoverBox = null;
        this.#pinBox = null;
    }
}

function collectImportantRules() {
    const rules = [];
    const unreadable = [];
    if (typeof document === 'undefined') return { rules, unreadable };
    const sheets = document.styleSheets;
    for (let i = 0; i < sheets.length; i++) {
        const sheet = sheets[i];
        if (sheet.disabled === true) continue;
        if (sheet.media && sheet.media.mediaText && !mediaMatches(sheet.media.mediaText)) continue;
        let list = null;
        try {
            list = sheet.cssRules;
        } catch {
            unreadable.push(sheet.href || '<style> inline');
            continue;
        }
        walkRules(list, sheetLabel(sheet), rules);
    }
    return { rules, unreadable };
}

function mediaMatches(mediaText) {
    try {
        return typeof matchMedia === 'function' ? matchMedia(mediaText).matches : true;
    } catch {
        return true;
    }
}

function walkRules(list, source, into) {
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
        const rule = list[i];
        if (!rule) continue;
        if (rule.type === 4 && rule.media) {
            if (mediaMatches(rule.media.mediaText)) walkRules(rule.cssRules, source, into);
            continue;
        }
        if (rule.type === 1 && rule.selectorText && rule.style) {
            const props = collapseImportantProps(importantProps(rule.style));
            if (props.length) into.push({ selector: rule.selectorText, source, props });
        } else if (rule.cssRules) {
            walkRules(rule.cssRules, source, into);
        }
    }
}

function importantProps(style) {
    const props = [];
    for (let i = 0; i < style.length; i++) {
        const property = style.item(i);
        if (style.getPropertyPriority(property) !== 'important') continue;
        props.push({ property, value: style.getPropertyValue(property).trim() });
    }
    return props;
}

const LONGHAND_FAMILIES = Object.freeze([
    { shorthand: 'margin', sides: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'] },
    { shorthand: 'padding', sides: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'] },
    { shorthand: 'border', sides: ['border-top', 'border-right', 'border-bottom', 'border-left'], equalOnly: true },
    { shorthand: 'inset', sides: ['top', 'right', 'bottom', 'left'] }
]);

/**
 * Four physical longhands from one declaration become one shorthand.
 * A missing side stays a longhand, so the shorthand never invents a value.
 * `border` collapses only when the four sides are equal: different sides have no single shorthand.
 * @param {Array<{ property: string, value: string }>} props
 */
export function collapseImportantProps(props) {
    const list = Array.isArray(props) ? props : [];
    const byName = new Map();
    for (let i = 0; i < list.length; i++) byName.set(list[i].property, list[i].value);
    const used = new Set();
    const collapsed = [];
    for (let i = 0; i < LONGHAND_FAMILIES.length; i++) {
        const family = LONGHAND_FAMILIES[i];
        if (!family.sides.every((side) => byName.has(side))) continue;
        const values = family.sides.map((side) => byName.get(side));
        if (family.equalOnly && values.some((value) => value !== values[0])) continue;
        for (let s = 0; s < family.sides.length; s++) used.add(family.sides[s]);
        collapsed.push({ property: family.shorthand, value: boxShorthand(values) });
    }
    collapseBorderLonghands(byName, used, collapsed);
    const out = collapsed.slice();
    for (let i = 0; i < list.length; i++) {
        if (used.has(list[i].property)) continue;
        out.push(list[i]);
    }
    return out;
}

const BORDER_EDGES = Object.freeze(['top', 'right', 'bottom', 'left']);
const BORDER_PARTS = Object.freeze(['width', 'style', 'color']);

/**
 * `border-top-width` … `border-left-color` from one rule are one border,
 * not a row per longhand. A part collapses only when its four sides match.
 */
function collapseBorderLonghands(byName, used, collapsed) {
    const got = {};
    for (let i = 0; i < BORDER_PARTS.length; i++) {
        const part = BORDER_PARTS[i];
        const values = [];
        for (let e = 0; e < BORDER_EDGES.length; e++) {
            const name = `border-${BORDER_EDGES[e]}-${part}`;
            if (!byName.has(name)) {
                values.length = 0;
                break;
            }
            values.push(byName.get(name));
        }
        if (values.length === 4 && values.every((value) => value === values[0])) got[part] = values[0];
    }
    const parts = Object.keys(got);
    if (!parts.length) return;
    if (got.width && got.style && got.color) {
        markBorderParts(used, BORDER_PARTS);
        collapsed.push({ property: 'border', value: `${got.width} ${got.style} ${got.color}` });
        return;
    }
    markBorderParts(used, parts);
    for (let i = 0; i < parts.length; i++) {
        collapsed.push({ property: `border-${parts[i]}`, value: got[parts[i]] });
    }
}

function markBorderParts(used, parts) {
    for (let i = 0; i < parts.length; i++) {
        for (let e = 0; e < BORDER_EDGES.length; e++) {
            used.add(`border-${BORDER_EDGES[e]}-${parts[i]}`);
        }
    }
}

function boxShorthand(values) {
    const top = values[0];
    const right = values[1];
    const bottom = values[2];
    const left = values[3];
    if (top === right && right === bottom && bottom === left) return top;
    if (top === bottom && right === left) return `${top} ${right}`;
    if (right === left) return `${top} ${right} ${bottom}`;
    return `${top} ${right} ${bottom} ${left}`;
}

function sheetLabel(sheet) {
    if (sheet.href) return sheet.href;
    return '<style> inline';
}

function pushImportant(el, rules, findings) {
    for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        let matched = false;
        try {
            matched = el.matches(rule.selector);
        } catch {
            continue;
        }
        if (!matched || !rule.props.length) continue;
        const body = rule.props.map((prop) => `${prop.property}: ${prop.value}`).join('; ');
        const decl = `!important ${rule.selector} { ${body} }`;
        findings.push({
            level: 'info',
            rank: 4,
            score: rule.props.length,
            kind: decl,
            text: `${decl} @ ${rule.source}`
        });
    }
}

function pushOverflow(el, findings) {
    if (isQuietHide(el)) return;
    const measured = measureViewportOverflow(el);
    if (measured) {
        const past = measured.left > 1
            ? `left ${Math.round(-measured.left)}px`
            : `right +${Math.round(measured.right)}px`;
        findings.push({
            level: overflowLevel(el),
            rank: 0,
            score: measured.score,
            kind: 'overflows viewport',
            text: `overflows viewport (${past})`
        });
    }
    pushNegativeMargins(el, findings);
}

function measureViewportOverflow(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    if (typeof document === 'undefined') return null;
    if (el === document.documentElement || el === document.body) return null;
    if (isQuietHide(el)) return null;
    const rect = el.getBoundingClientRect();
    const view = document.documentElement.clientWidth;
    const left = rect.left < -1 ? -rect.left : 0;
    const right = rect.right > view + 1 ? rect.right - view : 0;
    if (left <= 1 && right <= 1) return null;
    return { el, left, right, width: rect.width, view, score: Math.max(left, right) };
}

/**
 * Keep the node that actually sticks out.
 * Drop a parent when a descendant overflows by the same amount (±2px),
 * and drop a box whose own width fits the viewport when a child is the one overflowing.
 * @param {Array<{ el: Element, left: number, right: number, width: number, view: number, score: number }>} items
 */
export function keepOverflowCauses(items) {
    return items.filter((item) => !echoedByDescendant(item, items) && !fitsOnlyBecauseOfChild(item, items));
}

function echoedByDescendant(item, items) {
    for (let i = 0; i < items.length; i++) {
        const other = items[i];
        if (other.el === item.el || typeof item.el.contains !== 'function' || !item.el.contains(other.el)) continue;
        const leftEcho = item.left <= 1 || Math.abs(item.left - other.left) <= 2;
        const rightEcho = item.right <= 1 || Math.abs(item.right - other.right) <= 2;
        const matched = (item.left > 1 && Math.abs(item.left - other.left) <= 2)
            || (item.right > 1 && Math.abs(item.right - other.right) <= 2);
        if (matched && leftEcho && rightEcho) return true;
    }
    return false;
}

function fitsOnlyBecauseOfChild(item, items) {
    if (item.width > item.view + 2) return false;
    if (item.left <= 1 && item.right <= 1) return false;
    let leftOk = item.left <= 1;
    let rightOk = item.right <= 1;
    let childOverflows = false;
    for (let i = 0; i < items.length; i++) {
        const other = items[i];
        if (other.el === item.el || typeof item.el.contains !== 'function' || !item.el.contains(other.el)) continue;
        if (other.left > 1 || other.right > 1) childOverflows = true;
        if (item.left > 1 && other.left + 2 >= item.left) leftOk = true;
        if (item.right > 1 && other.right + 2 >= item.right) rightOk = true;
    }
    return childOverflows && leftOk && rightOk;
}

function pushNegativeMargins(el, findings) {
    if (typeof getComputedStyle !== 'function' || isQuietHide(el) || insideClippingContainer(el)) return;
    const style = getComputedStyle(el);
    const sides = ['top', 'right', 'bottom', 'left'];
    for (let i = 0; i < sides.length; i++) {
        const raw = style.getPropertyValue(`margin-${sides[i]}`);
        const value = parseFloat(raw);
        if (!Number.isFinite(value) || value >= 0) continue;
        findings.push({
            level: 'info',
            rank: 5,
            score: Math.abs(value),
            kind: `negative margin margin-${sides[i]}: ${raw.trim()}`,
            text: `negative margin margin-${sides[i]}: ${raw.trim()}`
        });
    }
}

const ISSUE_RANK = Object.freeze({
    overflow: 0,
    blocker: 1,
    stack: 1,
    invisible: 2,
    image: 3,
    important: 4,
    hint: 6
});

/**
 * @param {Array<{ selector: string, kind: string, rank: number, level: string, score: number, el?: Element }>} rows
 */
export function groupIssues(rows) {
    const map = new Map();
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const kind = row.kind || row.text;
        const key = `${row.selector}\0${kind}`;
        const prev = map.get(key);
        if (!prev) {
            map.set(key, { ...row, kind, count: 1 });
            continue;
        }
        prev.count += 1;
        if (row.score > prev.score) {
            prev.score = row.score;
            prev.el = row.el;
        }
    }
    return [...map.values()].sort((a, b) => a.rank - b.rank || b.score - a.score || b.count - a.count);
}

export function formatIssue(group) {
    const count = group.count > 1 ? ` ×${group.count}` : '';
    if (typeof group.kind === 'string' && group.kind.startsWith('click blocked by ')) {
        return `${group.selector} possible click blocked (verify)${count}`;
    }
    return `${group.selector} ${group.kind}${count}`;
}

function pushInvisible(el, findings, controls) {
    if (!hasOwnText(el) || isQuietHide(el) || insideClippingContainer(el)) return;
    // A transparent panel hides the whole subtree. Its children do not each have a text defect.
    if (opacityZero(el.parentElement)) return;
    const style = getComputedStyle(el);
    if (parseFloat(style.opacity) === 0 && !insideClosedPopup(el, controls)) {
        findings.push(issue('invisible text (opacity 0)', ISSUE_RANK.invisible, 30));
    }
    const color = parseColor(style.color);
    // Unknown syntax (oklch, lab, color(), color-mix): nothing to compare, nothing to report.
    if (!color) return;
    if (color.a === 0) {
        findings.push(issue('invisible text (transparent color)', ISSUE_RANK.invisible, 30));
        return;
    }
    const behind = paintBehind(el);
    if (behind && nearlySame(color, behind)) {
        findings.push(issue('invisible text (color matches background)', ISSUE_RANK.invisible, 30));
    }
}

const SVG_HIT_TAGS = new Set(['svg', 'path', 'circle', 'ellipse', 'rect', 'polygon']);
const COOKIE_MARK = /cookie|consent|onetrust|ot-sdk|cookiebot/i;
let cookieCover = null;

function pushBlockers(el, findings, skipNoise = false) {
    if (!el.getBoundingClientRect || typeof document.elementFromPoint !== 'function') return;
    if (isCookieBanner(el)) return;
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return;
    const pseudo = coveringPseudo(x, y);
    if (pseudo) findings.push(blockerFinding(pseudo));
    const hit = document.elementFromPoint(x, y);
    if (!hit || isBeeChrome(hit) || hit === el) return;
    if (typeof el.contains === 'function' && el.contains(hit)) return;
    if (typeof hit.contains === 'function' && hit.contains(el)) return;
    if (isSvgHit(hit)) return;
    if (pseudo && (hit === document.documentElement || hit === document.body)) return;
    if (skipNoise && isReportNoise(hit)) return;
    if (isCookieBanner(hit)) {
        if (!cookieCover) cookieCover = hit;
        return;
    }
    findings.push(blockerFinding(cssPath(hit)));
}

function blockerFinding(by) {
    return {
        level: 'warn',
        rank: ISSUE_RANK.blocker,
        score: 40,
        kind: `click blocked by ${by}`,
        text: 'possible click blocked (verify)'
    };
}

function resetCookieCover() {
    cookieCover = null;
}

function takeCookieCover() {
    const hit = cookieCover;
    cookieCover = null;
    if (!hit) return null;
    return {
        el: hit,
        selector: cssPath(hit),
        kind: 'cookie banner open, covering page',
        text: 'cookie banner open, covering page',
        level: 'info',
        rank: ISSUE_RANK.hint,
        score: 1
    };
}

function isSvgHit(el) {
    return SVG_HIT_TAGS.has(String(el && el.tagName || '').toLowerCase());
}

function isCookieBanner(el) {
    let node = el;
    while (node && node.nodeType === 1) {
        const id = node.id || '';
        let cls = '';
        if (typeof node.className === 'string') cls = node.className;
        else if (node.className && typeof node.className.baseVal === 'string') cls = node.className.baseVal;
        if (COOKIE_MARK.test(`${id} ${cls}`)) return true;
        node = node.parentElement;
    }
    return false;
}

function pushImage(el, findings) {
    if (!el || el.tagName !== 'IMG') return;
    const naturalW = el.naturalWidth;
    const naturalH = el.naturalHeight;
    if (!naturalW || !naturalH || typeof el.getBoundingClientRect !== 'function') return;
    const rect = el.getBoundingClientRect();
    const fit = (typeof getComputedStyle === 'function' ? getComputedStyle(el).objectFit : '') || 'fill';
    if (!isDistortedImage(naturalW, naturalH, rect.width, rect.height, fit)) return;
    const gap = renderedRatioGap(naturalW, naturalH, rect.width, rect.height);
    findings.push({
        level: 'error',
        rank: ISSUE_RANK.image,
        score: gap * 100,
        kind: 'distorted image',
        text: `distorted image ${Math.round(gap * 100)}% (object-fit: fill)`
    });
}

/**
 * Rendered box versus the file. Attributes and clientWidth are ignored.
 * `object-fit` defaults to fill. Flag when the ratios differ by more than 5%.
 */
export function isDistortedImage(naturalW, naturalH, renderedW, renderedH, objectFit) {
    const fit = objectFit || 'fill';
    if (fit !== 'fill') return false;
    return renderedRatioGap(naturalW, naturalH, renderedW, renderedH) > 0.05;
}

export function renderedRatioGap(naturalW, naturalH, renderedW, renderedH) {
    if (!naturalW || !naturalH || !renderedW || !renderedH) return 0;
    const natural = naturalW / naturalH;
    const rendered = renderedW / renderedH;
    return Math.abs(natural - rendered) / natural;
}

/** @returns {boolean} true when this issue should be written to the event list */
export function rememberIssue(seen, key, now, windowMs = 5000) {
    const prev = seen.get(key);
    if (typeof prev === 'number' && now - prev < windowMs) return false;
    seen.set(key, now);
    if (seen.size > 64) {
        for (const [name, at] of seen) {
            if (now - at >= windowMs) seen.delete(name);
        }
    }
    return true;
}

/**
 * Newest first, duplicates move to the top, capped at `max`.
 * @param {Array<{ text: string, el?: Element }>} list
 * @param {{ text: string, el?: Element }} entry
 */
export function pushStickyIssue(list, entry, max = 10) {
    const next = [entry];
    for (let i = 0; i < list.length; i++) {
        if (list[i].text === entry.text) continue;
        next.push(list[i]);
        if (next.length >= max) break;
    }
    return next.slice(0, max);
}

export function describeCause(kind, path) {
    if (kind === 'overflows viewport') {
        return { key: `overflow\0${path}`, type: 'overflow', cause: path, reason: '', level: 'error' };
    }
    const prefix = 'click blocked by ';
    if (typeof kind === 'string' && kind.startsWith(prefix)) {
        const cause = kind.slice(prefix.length);
        return { key: `block\0${cause}`, type: 'block', cause, reason: '', level: 'warn' };
    }
    const stack = typeof kind === 'string' ? kind.match(/^stacking context \(([^)]+)\) by (.+)$/) : null;
    if (stack) {
        return {
            key: `stack\0${stack[2]}\0${stack[1]}`,
            type: 'stack',
            cause: stack[2],
            reason: stack[1],
            level: 'info'
        };
    }
    const hint = typeof kind === 'string' ? kind.match(/^will-change (.+?) by (.+)$/) : null;
    if (hint) {
        return {
            key: `will\0${hint[2]}\0${hint[1]}`,
            type: 'stack-hint',
            cause: hint[2],
            reason: hint[1],
            level: 'info'
        };
    }
    return null;
}

/**
 * One row per cause. A blocker that covers many nodes stays a single row.
 * @param {Array<{ key: string, type: string, cause: string, targets: Array<{ text: string, el?: Element }> }>} list
 * @param {{ kind?: string, path: string, el?: Element }} entry
 */
export function addCause(list, entry, max = 10) {
    const described = describeCause(entry.kind, entry.path);
    if (!described) return list;
    const target = { text: entry.path, el: entry.el };
    const rest = [];
    let prev = null;
    for (let i = 0; i < list.length; i++) {
        if (list[i].key === described.key) prev = list[i];
        else rest.push(list[i]);
    }
    const targets = prev ? prev.targets.filter((item) => !sameTarget(item, target)) : [];
    targets.unshift(target);
    rest.unshift({
        key: described.key,
        type: described.type,
        cause: described.cause,
        reason: described.reason || '',
        level: causeLevel(entry, prev, described),
        targets
    });
    return rest.slice(0, max);
}

export function formatCause(entry) {
    const count = entry.targets.length;
    if (entry.type === 'block') return 'possible click blocked (verify)';
    if (entry.type === 'stack') {
        const noun = count === 1 ? 'child' : 'children';
        return `${entry.cause} creates stacking context (${entry.reason}) - z-index of ${count} ${noun} is trapped`;
    }
    if (entry.type === 'stack-hint') {
        const noun = count === 1 ? 'child' : 'children';
        return `${entry.cause} will-change: ${entry.reason} — z-index of ${count} ${noun} stays in this layer`;
    }
    if (count <= 1) return `${entry.cause} overflows viewport`;
    return `${entry.cause} overflows viewport ×${count}`;
}

/**
 * Properties that create a stacking context. `will-change` for transform or
 * opacity is only a hint: it may promote a layer, it is not reported as a bug.
 * @param {{ transform?: string, opacity?: string, filter?: string, position?: string, zIndex?: string, willChange?: string, getPropertyValue?: (name: string) => string }} style
 */
export function stackingReasons(style) {
    const read = (prop, camel) => {
        if (style && typeof style.getPropertyValue === 'function') {
            const raw = style.getPropertyValue(prop);
            if (raw) return String(raw).trim();
        }
        if (style && style[camel] != null && style[camel] !== '') return String(style[camel]).trim();
        return '';
    };
    const bugs = [];
    const transform = read('transform', 'transform');
    if (transform && transform !== 'none') bugs.push('transform');
    const opacity = parseFloat(read('opacity', 'opacity'));
    if (Number.isFinite(opacity) && opacity < 1) bugs.push('opacity');
    const filter = read('filter', 'filter');
    if (filter && filter !== 'none') bugs.push('filter');
    const position = read('position', 'position') || 'static';
    const zIndex = read('z-index', 'zIndex') || 'auto';
    if (position !== 'static' && zIndex !== 'auto') bugs.push('z-index');
    const hint = willChangeHint(read('will-change', 'willChange'));
    return { bugs, hint };
}

function willChangeHint(value) {
    if (!value || value === 'auto') return '';
    const parts = value.split(',').map((part) => part.trim().toLowerCase());
    const hit = [];
    for (let i = 0; i < parts.length; i++) {
        if ((parts[i] === 'transform' || parts[i] === 'opacity') && !hit.includes(parts[i])) hit.push(parts[i]);
    }
    return hit.join(', ');
}

function pushStacking(el, findings, skipNoise = false) {
    if (!el || typeof getComputedStyle !== 'function' || !el.parentElement) return;
    const own = getComputedStyle(el);
    const ownZ = own.zIndex || own.getPropertyValue?.('z-index') || 'auto';
    if (!ownZ || ownZ === 'auto') return;
    let node = el.parentElement;
    while (node && node.nodeType === 1) {
        if (isBeeChrome(node)) return;
        if (skipNoise && isReportNoise(node)) return;
        const found = stackingReasons(getComputedStyle(node));
        const ancestor = cssPath(node);
        if (found.bugs.length) {
            const reason = found.bugs[0];
            findings.push({
                level: stackingIsCovered(el) ? 'error' : 'info',
                rank: ISSUE_RANK.stack,
                score: 35,
                kind: `stacking context (${reason}) by ${ancestor}`,
                text: `z-index trapped by ${ancestor} (${reason})`
            });
            if (found.hint) findings.push(stackHint(ancestor, found.hint));
            return;
        }
        if (found.hint) {
            findings.push(stackHint(ancestor, found.hint));
            return;
        }
        node = node.parentElement;
    }
}

function stackHint(ancestor, hint) {
    return {
        level: 'info',
        rank: ISSUE_RANK.hint,
        score: 1,
        kind: `will-change ${hint} by ${ancestor}`,
        text: `will-change: ${hint} on ${ancestor}`
    };
}

function sameTarget(a, b) {
    if (a.el && b.el) return a.el === b.el;
    return a.text === b.text;
}

function uniqueTargetTexts(targets) {
    const list = Array.isArray(targets) ? targets : [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
        const text = list[i].text;
        if (seen.has(text)) continue;
        seen.add(text);
        out.push(list[i]);
    }
    return out;
}

function elementCausesOverflow(el) {
    const self = measureViewportOverflow(el);
    if (!self) return false;
    const items = [self];
    if (typeof el.querySelectorAll === 'function') {
        const nodes = el.querySelectorAll('*');
        for (let i = 0; i < nodes.length; i++) {
            const measured = measureViewportOverflow(nodes[i]);
            if (measured) items.push(measured);
        }
    }
    const causes = keepOverflowCauses(items);
    for (let i = 0; i < causes.length; i++) {
        if (causes[i].el === el) return true;
    }
    return false;
}

function nowMs() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function causeLevel(entry, prev, described) {
    if (entry.level === 'error' || (prev && prev.level === 'error')) return 'error';
    return entry.level || described.level || 'info';
}

function isQuietHide(el) {
    if (!el || el.nodeType !== 1 || typeof document === 'undefined') return false;
    return hasAriaHidden(el) || isSrOnly(el);
}

function overflowLevel(el) {
    return insideClippingContainer(el) ? 'info' : 'error';
}

function hasAriaHidden(el) {
    let node = el;
    while (node && node.nodeType === 1) {
        if (readAttr(node, 'aria-hidden') === 'true') return true;
        node = node.parentElement;
    }
    return false;
}

function readAttr(el, name) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    const value = el.getAttribute(name);
    return value == null ? '' : String(value);
}

function readStyle(style, prop, camel) {
    if (style && typeof style.getPropertyValue === 'function') {
        const raw = style.getPropertyValue(prop);
        if (raw) return String(raw).trim();
    }
    if (style && style[camel] != null && style[camel] !== '') return String(style[camel]).trim();
    return '';
}

function isSrOnly(el) {
    if (typeof getComputedStyle !== 'function') return false;
    let style = null;
    try {
        style = getComputedStyle(el);
    } catch {
        return false;
    }
    if (!style) return false;
    const width = parseFloat(readStyle(style, 'width', 'width'));
    const height = parseFloat(readStyle(style, 'height', 'height'));
    const tiny = (Number.isFinite(width) && width <= 1) || (Number.isFinite(height) && height <= 1);
    if (!tiny) return false;
    const clip = readStyle(style, 'clip', 'clip');
    const clipPath = readStyle(style, 'clip-path', 'clipPath');
    return (clip && clip !== 'auto' && clip !== 'none') || (clipPath && clipPath !== 'none');
}

function insideClippingContainer(el) {
    let node = el.parentElement;
    while (node && node.nodeType === 1) {
        if (node === document.body || node === document.documentElement) break;
        if (elementClips(node)) return true;
        node = node.parentElement;
    }
    return false;
}

function elementClips(el) {
    if (typeof getComputedStyle !== 'function') return false;
    let style = null;
    try {
        style = getComputedStyle(el);
    } catch {
        return false;
    }
    const ox = readStyle(style, 'overflow-x', 'overflowX') || readStyle(style, 'overflow', 'overflow');
    const oy = readStyle(style, 'overflow-y', 'overflowY') || readStyle(style, 'overflow', 'overflow');
    return ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip'
        || oy === 'hidden' || oy === 'auto' || oy === 'scroll' || oy === 'clip';
}

function stackingIsCovered(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function' || typeof document === 'undefined') return false;
    if (typeof document.elementFromPoint !== 'function') return false;
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (typeof window !== 'undefined' && (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight)) return false;
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === el || isBeeChrome(hit)) return false;
    if (typeof el.contains === 'function' && el.contains(hit)) return false;
    if (typeof hit.contains === 'function' && hit.contains(el)) return false;
    return true;
}

function reportSeverity(level) {
    if (level === 'error') return 'error';
    if (level === 'warn' || level === 'warning') return 'warn';
    if (level === 'info') return 'info';
    return 'ok';
}

function severityRank(level) {
    if (level === 'error') return 0;
    if (level === 'warn') return 1;
    if (level === 'info') return 2;
    return 3;
}

function causeRule(type) {
    if (type === 'block') return 'click blocked';
    if (type === 'stack') return 'stacking context';
    if (type === 'stack-hint') return 'will-change';
    return 'overflow';
}

function plainRule(kind) {
    const text = String(kind || '');
    if (text.startsWith('!important')) return '!important';
    if (text.startsWith('invisible text')) return 'invisible text';
    if (text.startsWith('negative margin')) return 'negative margin';
    if (text === 'distorted image') return 'distorted image';
    return text;
}

function issue(kind, rank, score) {
    return { level: 'error', rank, score, kind, text: kind };
}

function isVerbose(core) {
    return Boolean(core) && !core.frozen && core.timeScale !== 1;
}

function coveringPseudo(x, y) {
    const hosts = [document.documentElement, document.body];
    const names = ['::before', '::after'];
    for (let i = 0; i < hosts.length; i++) {
        const host = hosts[i];
        if (!host) continue;
        for (let j = 0; j < names.length; j++) {
            const box = pseudoBox(host, names[j]);
            if (!box || box.pointerEvents === 'none') continue;
            if (x < box.x || y < box.y || x > box.x + box.w || y > box.y + box.h) continue;
            return `${host.tagName.toLowerCase()}${names[j]}`;
        }
    }
    return '';
}

function pseudoBox(el, pseudo) {
    const style = getComputedStyle(el, pseudo);
    const content = style.content;
    if (!content || content === 'none' || content === 'normal') return null;
    if (style.position !== 'fixed' && style.position !== 'absolute') return null;
    const width = parseFloat(style.width);
    const height = parseFloat(style.height);
    if (!width || !height || width < 2 || height < 2) return null;
    let x = parseFloat(style.left);
    let y = parseFloat(style.top);
    if (!Number.isFinite(x)) x = 0;
    if (!Number.isFinite(y)) y = 0;
    if (style.position === 'absolute') {
        const host = el.getBoundingClientRect();
        x = host.left + x;
        y = host.top + y;
    }
    return { x, y, w: width, h: height, pointerEvents: style.pointerEvents };
}

function pickElement(x, y) {
    if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') return null;
    const stack = document.elementsFromPoint(x, y);
    for (let i = 0; i < stack.length; i++) {
        const el = stack[i];
        if (!el || isBeeChrome(el) || isReportNoise(el)) continue;
        if (el === document.documentElement || el === document.body) continue;
        return el;
    }
    return null;
}

function paintBehind(el) {
    const own = parseColor(getComputedStyle(el).backgroundColor);
    if (own && own.a > 0.04) return own;
    let node = el.parentElement;
    while (node) {
        const bg = parseColor(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0.04) return bg;
        node = node.parentElement;
    }
    return null;
}

// A toggle may be outside the popup. Resolve it once per scan and refresh when the menu changes.
function expandedControls() {
    const states = new Map();
    const toggles = document.querySelectorAll?.('[aria-controls][aria-expanded]') || [];
    for (const toggle of toggles) {
        const expanded = readAttr(toggle, 'aria-expanded');
        for (const id of readAttr(toggle, 'aria-controls').split(/\s+/)) {
            if (id) states.set(id, expanded);
        }
    }
    return states;
}

const POPUP_CLASS = /(?:^|\s)(?:dropdown|menu|language-list|switcher)(?:\s|$)/i;

function insideClosedPopup(el, controls = expandedControls()) {
    let popup = false;
    for (let node = el.parentElement; node && node.nodeType === 1; node = node.parentElement) {
        const expanded = readAttr(node, 'aria-expanded') || controls.get(node.id);
        if (expanded === 'true' || expanded === 'false') return expanded === 'false';
        const role = readAttr(node, 'role');
        if (role === 'menu' || role === 'listbox' || POPUP_CLASS.test(node.className)) popup = true;
    }
    return popup;
}

function opacityZero(el) {
    let node = el;
    while (node && node.nodeType === 1) {
        const value = parseFloat(getComputedStyle(node).opacity);
        if (value === 0) return true;
        node = node.parentElement;
    }
    return false;
}

function parseColor(value) {
    const text = String(value || '').trim();
    if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const match = text.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/);
    if (!match) return null;
    let alpha = 1;
    if (match[4] != null) {
        alpha = match[4].endsWith('%') ? parseFloat(match[4]) / 100 : parseFloat(match[4]);
    }
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alpha };
}

function nearlySame(a, b) {
    return Math.abs(a.r - b.r) < 2
        && Math.abs(a.g - b.g) < 2
        && Math.abs(a.b - b.b) < 2
        && Math.abs(a.a - b.a) < 0.05;
}

function hasOwnText(el) {
    const tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'A' || tag === 'LABEL' || tag === 'INPUT' || tag === 'TEXTAREA') return true;
    if (el.childElementCount > 0) return false;
    return Boolean((el.textContent || '').trim());
}

function cssPath(el) {
    if (!el || !el.tagName) return 'node';
    const tag = el.tagName.toLowerCase();
    if (el.id) return `${tag}#${cssEscape(el.id)}`;
    const classes = el.classList ? [...el.classList].slice(0, 2) : [];
    if (classes.length) return `${tag}.${classes.map(cssEscape).join('.')}`;
    return tag;
}

function cssEscape(value) {
    return String(value).replace(/[^\w-]/g, '\\$&');
}

function isSkippedTag(el) {
    const tag = el.tagName;
    return tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META';
}

function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return Boolean(target.isContentEditable);
}

function touchesSheet(record) {
    if (!record) return false;
    if (record.type === 'characterData') return record.target?.parentElement?.nodeName === 'STYLE';
    if (record.type === 'attributes') {
        const name = record.target?.nodeName;
        return name === 'STYLE' || name === 'LINK';
    }
    // Only what was added or removed: the target's whole subtree always holds some <style> or <link>.
    // A <style> that receives new text is the one target worth checking, and that check is O(1).
    if (record.target?.nodeName === 'STYLE') return true;
    const nodes = [];
    if (record.addedNodes) {
        for (let i = 0; i < record.addedNodes.length; i++) nodes.push(record.addedNodes[i]);
    }
    if (record.removedNodes) {
        for (let i = 0; i < record.removedNodes.length; i++) nodes.push(record.removedNodes[i]);
    }
    for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (!node || node.nodeType !== 1) continue;
        if (node.nodeName === 'STYLE' || node.nodeName === 'LINK') return true;
        if (typeof node.querySelector === 'function' && node.querySelector('style, link')) return true;
    }
    return false;
}

function isBeeChrome(node) {
    let el = node && node.nodeType === 1 ? node : node?.parentElement;
    while (el) {
        if (el.tagName === 'BEE-LADYBUG-OVERLAY') return true;
        if (el.hasAttribute?.('data-bee-ladybug-dom')) return true;
        if (el.hasAttribute?.('data-bee-ladybug-canvas')) return true;
        if (el.hasAttribute?.('data-bee-ladybug-css')) return true;
        el = el.parentElement;
    }
    return false;
}

function makeBox(kind, border, fill) {
    const node = document.createElement('div');
    node.setAttribute('data-bee-ladybug-css', kind);
    node.style.position = 'fixed';
    node.style.pointerEvents = 'none';
    node.style.zIndex = '2147483644';
    node.style.display = 'none';
    node.style.boxSizing = 'border-box';
    node.style.border = border;
    node.style.background = fill;
    return node;
}

function placeBox(node, el, visible = true) {
    if (!node) return;
    if (visible === false || !el || typeof el.getBoundingClientRect !== 'function' || isBeeChrome(el)) {
        node.style.display = 'none';
        return;
    }
    const rect = el.getBoundingClientRect();
    node.style.display = 'block';
    node.style.left = `${rect.left}px`;
    node.style.top = `${rect.top}px`;
    node.style.width = `${rect.width}px`;
    node.style.height = `${rect.height}px`;
}
