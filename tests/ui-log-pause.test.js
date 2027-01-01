import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BeeLadybugCore } from '../src/index.js';

// Minimal DOM for mounting the overlay and inspecting its actual log rows.
class Element {
    constructor() {
        this.children = [];
        this.attributes = new Map();
        this.dataset = {};
        this.style = {};
        this.className = '';
    }

    setAttribute(name, value) { this.attributes.set(name, value); }
    append(...children) { children.forEach((child) => this.appendChild(child)); }
    appendChild(child) {
        if (typeof child === 'string') child = new Element();
        this.children.push(child);
        child.parentNode = this;
    }
    replaceChildren(...children) { this.children = []; this.append(...children); }
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); }
    get childElementCount() { return this.children.length; }
    get firstChild() { return this.children[0]; }
    addEventListener() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
    getContext() { return null; }
    attachShadow() { this.shadowRoot = new Element(); return this.shadowRoot; }

    querySelector(selector) {
        const match = selector.match(/^\[([^=]+)="([^"]+)"\]$/);
        for (const child of this.children) {
            if (match
                ? child.attributes.get(match[1]) === match[2]
                : selector.startsWith('.') && child.className.split(' ').includes(selector.slice(1))) {
                return child;
            }
            const nested = child.querySelector(selector);
            if (nested) return nested;
        }
        return null;
    }
}

test('pause freezes overlay rows while retained packets appear on resume', () => {
    const originalDocument = globalThis.document;
    const body = new Element();
    globalThis.document = { body, createElement: () => new Element() };
    let bee;
    try {
        bee = new BeeLadybugCore({ autoStart: false, autoAttach: false, maxLogs: 4 });
        const log = body.firstChild.shadowRoot.querySelector('[data-el="console"]');
        const messages = () => log.children.map((line) => line.children[2].textContent);
        bee.sendData('log', { message: 'before' });
        bee.pauseLog();
        const frozen = messages();
        bee.pauseLog();
        assert.deepEqual(messages(), frozen);
        for (let i = 0; i < 5; i++) bee.sendData('error', { message: `during ${i}` });
        assert.deepEqual(messages(), frozen);
        const retained = bee.getLogs().map((packet) => packet.payload.message);
        // Keep the frozen rows and up to maxLogs additional rows while paused.
        assert.deepEqual(retained, [...frozen, 'during 1', 'during 2', 'during 3', 'during 4']);

        bee.resumeLog();
        assert.equal(bee.getLogs().length, 4);
        assert.deepEqual(messages(), bee.getLogs().map((packet) => packet.payload.message));
        assert.ok(messages().includes('during 4'));
        const resumed = messages();
        bee.resumeLog();
        assert.deepEqual(messages(), resumed);
        bee.sendData('log', { message: 'after' });
        assert.deepEqual(messages(), bee.getLogs().map((packet) => packet.payload.message));
    } finally {
        bee?.destroy();
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }
});
