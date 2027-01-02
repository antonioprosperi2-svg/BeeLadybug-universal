const POPUP_NAMES = new Set(['dropdown', 'menu', 'language-list', 'language_list', 'switcher']);
const WEGLOT_SWITCHER = /(?:^|[-_])weglot[-_]?switcher(?:$|[-_])/i;

function readAttr(el, name) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    const value = el.getAttribute(name);
    return value == null ? '' : String(value);
}

// A toggle may be outside the popup. Resolve it once per scan and refresh when the menu changes.
export function expandedControls() {
    const states = new Map();
    const toggles = typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'
        ? document.querySelectorAll('[aria-controls][aria-expanded]')
        : [];
    for (const toggle of toggles) {
        const expanded = readAttr(toggle, 'aria-expanded');
        for (const id of readAttr(toggle, 'aria-controls').split(/\s+/)) {
            if (id) states.set(id, expanded);
        }
    }
    return states;
}

function matchesPopupName(value) {
    const text = String(value || '').trim();
    if (!text) return false;
    return POPUP_NAMES.has(text.toLowerCase()) || WEGLOT_SWITCHER.test(text);
}

function isPopupNode(node) {
    const role = readAttr(node, 'role');
    if (role === 'menu' || role === 'listbox') return true;
    if (matchesPopupName(node.id)) return true;
    const className = typeof node.className === 'string' ? node.className : '';
    const tokens = className.split(/\s+/);
    if (Array.isArray(node.classList)) tokens.push(...node.classList);
    for (let i = 0; i < tokens.length; i++) {
        if (matchesPopupName(tokens[i])) return true;
    }
    return false;
}

export function insideClosedPopup(el, controls = expandedControls()) {
    let popup = false;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
        const id = node.id ? String(node.id) : '';
        const controlled = id ? controls.get(id) : '';
        const popupNode = isPopupNode(node) || Boolean(id && controls.has(id));
        const isToggle = readAttr(node, 'aria-controls') !== '';
        const own = !isToggle && (popupNode || node !== el) ? readAttr(node, 'aria-expanded') : '';
        const expanded = own || controlled;
        if (expanded === 'true' || expanded === 'false') return expanded === 'false';
        if (popupNode) popup = true;
    }
    return popup;
}
