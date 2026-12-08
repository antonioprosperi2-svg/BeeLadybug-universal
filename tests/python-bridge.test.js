import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BeeLadybugCore, PythonBridge, exportReport } from '../src/index.js';

function makeCore() {
    return new BeeLadybugCore({
        ui: false,
        mount: false,
        autoAttach: false,
        autoStart: false
    });
}

test('snapshot records the latest metrics without opening the socket', () => {
    const bee = makeCore();
    const bridge = new PythonBridge(bee);

    assert.equal(bee.getAdapters()[0].name, 'python');
    assert.equal(bee.getAdapters()[0].label, 'PYTHON');
    assert.equal(bee.getAdapters()[0].hotkey, '');
    assert.equal(bee.getAdapters()[0].enabled, true);
    assert.equal(bridge.status, 'idle');

    bridge.ingest({ type: 'log', message: 'epoch 1' });
    bridge.ingest({ type: 'metric', payload: { name: 'loss', value: 0.12 } });
    bridge.ingest({ type: 'metric', payload: { name: 'loss', value: 0.2, unit: 'avg' } });
    bridge.ingest({ type: 'metric', payload: { name: 'acc', value: 0.91 } });

    const shot = bridge.snapshot();
    assert.equal(shot.name, 'python');
    assert.deepEqual(shot.items, [
        { severity: 'ok', selector: 'loss', rule: 'metric', value: '0.2 avg', source: 'python' },
        { severity: 'ok', selector: 'acc', rule: 'metric', value: '0.91', source: 'python' }
    ]);

    const report = exportReport(bee, { format: 'json' });
    assert.equal(report.adapters.some((section) => section.name === 'python'), true);

    bee.setAdapterEnabled('python', false);
    assert.equal(bridge.status, 'idle');
    assert.equal(bridge.snapshot().items.length, 2);

    bridge.disconnect();
    assert.equal(bridge.snapshot().items[0].value, '0.2 avg');
    bee.destroy();
});

function installFakeSocket() {
    const created = [];
    const previous = globalThis.WebSocket;
    class FakeSocket {
        constructor(url) {
            this.url = url;
            this.listeners = {};
            created.push(this);
        }

        addEventListener(type, fn) {
            (this.listeners[type] ||= []).push(fn);
        }

        close() {
            const list = this.listeners.close || [];
            for (let i = 0; i < list.length; i++) list[i]();
        }
    }
    globalThis.WebSocket = FakeSocket;
    return {
        created,
        restore() {
            if (previous === undefined) delete globalThis.WebSocket;
            else globalThis.WebSocket = previous;
        }
    };
}

test('button off: connect does not open and, once back on, opens if it was requested', () => {
    const sockets = installFakeSocket();
    const bee = makeCore();
    const bridge = new PythonBridge(bee);
    try {
        bee.setAdapterEnabled('python', false);
        const before = bee.getLogs().length;
        bridge.connect('ws://example.test/py');
        assert.equal(sockets.created.length, 0);
        const logs = bee.getLogs().slice(before);
        assert.equal(logs.length, 1);
        assert.equal(logs[0].payload.message, 'PYTHON is off: not connecting. Turn the button on.');

        bee.setAdapterEnabled('python', true);
        assert.equal(sockets.created.length, 1);
        assert.equal(sockets.created[0].url, 'ws://example.test/py');
        bridge.disconnect();
    } finally {
        sockets.restore();
        bee.destroy();
    }
});

test('button off: ingest adds no metrics or logs', () => {
    const bee = makeCore();
    const bridge = new PythonBridge(bee);
    bridge.ingest({ type: 'metric', payload: { name: 'loss', value: 0.5 } });
    const packets = bee.getHud()['py.packets'].value;
    const logs = bee.getLogs().length;
    const samples = bee.getHistory('loss').values.length;

    bee.setAdapterEnabled('python', false);
    bridge.ingest({ type: 'metric', payload: { name: 'loss', value: 9 } });
    bridge.ingest({ type: 'log', message: 'hidden' });

    assert.equal(bee.getHud()['py.packets'].value, packets);
    assert.equal(bee.getLogs().length, logs);
    assert.equal(bee.getHistory('loss').values.length, samples);
    assert.equal(bridge.snapshot().items.length, 1);
    assert.equal(bridge.snapshot().items[0].value, '0.5');
    bee.destroy();
});

test('disconnect with a synchronous close does not send socket closed and does not reopen', () => {
    const sockets = installFakeSocket();
    const timeouts = [];
    const previousTimeout = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms, ...args) => {
        timeouts.push(ms);
        return previousTimeout(fn, ms, ...args);
    };
    const bee = makeCore();
    const bridge = new PythonBridge(bee);
    try {
        bridge.connect('ws://example.test/py');
        bridge.connect('ws://example.test/again');
        assert.equal(sockets.created.length, 2);
        assert.equal(timeouts.length, 0);
        assert.equal(bee.getLogs().some((packet) => String(packet.payload?.message).includes('socket closed')), false);

        timeouts.length = 0;
        bridge.disconnect();
        assert.equal(timeouts.length, 0);
        assert.equal(sockets.created.length, 2);
        assert.equal(bee.getLogs().some((packet) => String(packet.payload?.message).includes('socket closed')), false);

        bridge.ingest({ type: 'metric', payload: { name: 'loss', value: 0.3 } });
        assert.equal(bridge.snapshot().items[0].value, '0.3');
    } finally {
        globalThis.setTimeout = previousTimeout;
        sockets.restore();
        bee.destroy();
    }
});

test('reconnectMs 0 uses 1500 even if it is zeroed later', () => {
    const sockets = installFakeSocket();
    const timeouts = [];
    const previousTimeout = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms, ...args) => {
        timeouts.push(ms);
        return previousTimeout(fn, ms, ...args);
    };
    const bee = makeCore();
    const bridge = new PythonBridge(bee, { reconnectMs: 0 });
    try {
        assert.equal(bridge.reconnectMs, 1500);
        bridge.connect('ws://example.test/py');
        bridge.reconnectMs = 0;
        const closed = sockets.created[0];
        for (let i = 0; i < closed.listeners.close.length; i++) closed.listeners.close[i]();
        assert.deepEqual(timeouts, [1500]);
        bridge.disconnect();
    } finally {
        globalThis.setTimeout = previousTimeout;
        sockets.restore();
        bee.destroy();
    }
});

test('a circular metric does not make snapshot throw', () => {
    const bee = makeCore();
    const bridge = new PythonBridge(bee);
    const value = { name: 'loop' };
    value.self = value;
    bridge.ingest({ type: 'metric', payload: { name: 'loss', value } });
    assert.doesNotThrow(() => bridge.snapshot());
    assert.equal(bridge.snapshot().items[0].value, '');
    bee.destroy();
});
