import assert from 'node:assert/strict';
import { afterEach, before, test } from 'node:test';
import { BeeLadybugCore, BEE_LADYBUG_VERSION, CORE_DEFAULTS, formatSimTime } from '../src/index.js';

function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function installFakeRaf() {
    let now = 0;
    globalThis.requestAnimationFrame = (cb) => {
        return setTimeout(() => {
            now += 16.67;
            cb(now);
        }, 16);
    };
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
}

function makeCore() {
    return new BeeLadybugCore({
        ui: false,
        mount: false,
        autoAttach: false,
        autoStart: false
    });
}

before(() => {
    installFakeRaf();
});

afterEach(() => {
    // each test destroys its own instance
});

test('F8 export from the core returns JSON when headless', () => {
    assert.equal(CORE_DEFAULTS.exportKey, 'F8');
    const bee = makeCore();
    assert.equal(bee.exportKey, 'F8');
    assert.equal(bee.version, '0.6.23');
    const report = bee.exportReport('json');
    assert.equal(report.version, '0.6.23');
    assert.equal(typeof bee.exportReport('html'), 'string');
    bee.destroy();
});

test('headless boot: version, visibility, startup log', () => {
    const bee = makeCore();
    const state = bee.getState();
    const logs = bee.getLogs();

    assert.equal(bee.version, BEE_LADYBUG_VERSION);
    assert.equal(state.visible, true);
    assert.equal(state.frozen, false);
    assert.equal(state.timeScale, 1);
    assert.equal(state.frameCount, 0);
    assert.ok(logs.some((p) => p.source === 'core' && String(p.payload.message).includes('online')));

    bee.destroy();
});

test('sendData stamps wallTime, simTime and frame', () => {
    const bee = makeCore();
    const before = Date.now();
    const packet = bee.sendData('log', { message: 'probe', source: 'test' });
    const after = Date.now();

    assert.ok(packet);
    assert.equal(packet.type, 'log');
    assert.equal(packet.source, 'test');
    assert.equal(typeof packet.wallTime, 'number');
    assert.equal(typeof packet.simTime, 'number');
    assert.equal(typeof packet.frame, 'number');
    assert.ok(packet.wallTime >= before && packet.wallTime <= after);
    assert.equal(packet.simTime, bee.simTime);
    assert.equal(packet.frame, bee.frameCount);
    assert.equal(bee.getLatest('log'), packet);

    bee.destroy();
});

test('subscribe receives packets and unsubscribe stops them', () => {
    const bee = makeCore();
    const seen = [];
    const off = bee.subscribe((packet) => seen.push(packet));

    bee.sendData('warn', { message: 'once', source: 'test' });
    off();
    bee.sendData('warn', { message: 'twice', source: 'test' });

    const warns = seen.filter((p) => p.type === 'warn');
    assert.equal(warns.length, 1);
    assert.equal(warns[0].payload.message, 'once');

    bee.destroy();
});

test('freeze stops the sim clock; sendData stays alive', async () => {
    const bee = makeCore();
    bee.start();
    await delay(80);

    assert.ok(bee.frameCount > 0);
    assert.ok(bee.simTime > 0);

    bee.freeze();
    const frozenFrame = bee.frameCount;
    const frozenSim = bee.simTime;
    await delay(80);

    assert.equal(bee.frozen, true);
    assert.equal(bee.frameCount, frozenFrame);
    assert.equal(bee.simTime, frozenSim);

    const packet = bee.sendData('metric', { name: 'probe', value: 1, source: 'test' });
    assert.equal(packet.frame, frozenFrame);
    assert.equal(packet.simTime, frozenSim);

    bee.unfreeze();
    await delay(80);
    assert.equal(bee.frozen, false);
    assert.ok(bee.frameCount > frozenFrame);

    bee.destroy();
});

test('registerAssistant adds without stealing focus; setActiveAssistant changes ask', async () => {
    const bee = makeCore();
    const called = [];

    bee.registerAssistant({
        name: 'alpha',
        complete() {
            called.push('alpha');
            return 'from-alpha';
        }
    });
    bee.registerAssistant({
        name: 'beta',
        complete() {
            called.push('beta');
            return 'from-beta';
        }
    });

    const state = bee.getState();
    assert.equal(state.assistant, 'alpha');
    assert.deepEqual(state.assistants, ['alpha', 'beta']);
    assert.equal(bee.hasAssistant, true);
    assert.deepEqual(bee.getAssistants(), ['alpha', 'beta']);

    const first = await bee.ask('one');
    assert.equal(first, 'from-alpha');

    bee.setActiveAssistant('beta');
    assert.equal(bee.getState().assistant, 'beta');
    const second = await bee.ask('two');
    assert.equal(second, 'from-beta');
    assert.deepEqual(called, ['alpha', 'beta']);

    bee.setActiveAssistant('missing');
    assert.equal(bee.getState().assistant, 'beta');

    bee.destroy();
});

test('setAssistant activates without removing the other providers', async () => {
    const bee = makeCore();
    bee.registerAssistant({ name: 'keep', complete: () => 'keep' });
    bee.setAssistant({ name: 'now', complete: () => 'now' });

    assert.deepEqual(bee.getAssistants(), ['keep', 'now']);
    assert.equal(bee.getState().assistant, 'now');
    const text = await bee.ask('?');
    assert.equal(text, 'now');

    bee.clearAssistant('now');
    assert.deepEqual(bee.getAssistants(), ['keep']);
    assert.equal(bee.getState().assistant, 'keep');

    bee.clearAssistant();
    assert.equal(bee.hasAssistant, false);
    assert.deepEqual(bee.getAssistants(), []);

    bee.destroy();
});

test('headless clock without requestAnimationFrame: advances, freeze holds it, destroy stops it', async () => {
    const savedRaf = globalThis.requestAnimationFrame;
    const savedCancel = globalThis.cancelAnimationFrame;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
    let bee;
    try {
        bee = new BeeLadybugCore({ ui: false, mount: false, autoAttach: false, autoStart: true });
        await delay(80);
        assert.ok(bee.simTime > 0);
        assert.ok(bee.frameCount > 0);

        bee.freeze();
        const frame = bee.frameCount;
        const sim = bee.simTime;
        await delay(60);
        assert.equal(bee.frameCount, frame);
        assert.equal(bee.simTime, sim);

        bee.unfreeze();
        bee.destroy();
        const stopped = bee.frameCount;
        await delay(60);
        assert.equal(bee.frameCount, stopped);
    } finally {
        bee?.destroy();
        globalThis.requestAnimationFrame = savedRaf;
        globalThis.cancelAnimationFrame = savedCancel;
    }
});

function seedChannels(bee) {
    bee.sendData('log', { message: 'keep?', source: 'test' });
    bee.sendData('metric', { name: 'probe', value: 3, source: 'test' });
    bee.sendData('state', { key: 'mode', value: 'x', source: 'test' });
}

test('clear with a string or channel clears only that channel', () => {
    const bee = makeCore();

    seedChannels(bee);
    const packet = bee.sendData('clear', 'logs');
    assert.equal(packet.type, 'sys');
    assert.equal(packet.payload.op, 'clear');
    assert.equal(packet.payload.channel, 'logs');
    assert.equal(bee.getLogs().length, 0);
    assert.equal(bee.getHistory('probe').values.length, 1);
    assert.ok(bee.getHud().mode);

    seedChannels(bee);
    bee.sendData('clear', 'history');
    assert.equal(bee.getHistory('probe').values.length, 0);
    assert.ok(bee.getLogs().length > 0);
    assert.ok(bee.getHud().mode);

    seedChannels(bee);
    bee.sendData('clear', { channel: 'hud' });
    assert.deepEqual(bee.getHud(), {});
    assert.ok(bee.getLogs().length > 0);
    assert.equal(bee.getHistory('probe').values.length, 1);

    seedChannels(bee);
    bee.sendData('clear', 'nope');
    assert.ok(bee.getLogs().length > 0);
    assert.equal(bee.getHistory('probe').values.length, 2);
    assert.ok(bee.getHud().mode);

    const all = bee.sendData('clear', { op: 'hijack' });
    assert.equal(all.payload.op, 'clear');
    assert.equal(bee.getLogs().length, 0);
    assert.equal(bee.getHistory('probe').values.length, 0);
    assert.deepEqual(bee.getHud(), {});

    seedChannels(bee);
    bee.sendData('clear');
    assert.equal(bee.getLogs().length, 0);
    assert.equal(bee.getHistory('probe').values.length, 0);
    assert.deepEqual(bee.getHud(), {});

    bee.destroy();
});

test('metric accepts only finite numbers and numeric strings', () => {
    const bee = makeCore();
    for (const value of [null, '', '  ', [], true, false, 'abc', {}]) {
        bee.sendData('metric', { name: 'm', value, source: 'test' });
    }
    assert.equal(bee.getHistory('m').values.length, 0);

    bee.sendData('metric', { name: 'm', value: 5, source: 'test' });
    bee.sendData('metric', { name: 'm', value: '5', source: 'test' });
    assert.deepEqual(bee.getHistory('m').values, [5, 5]);

    const payload = { label: 'p', x: null, y: null, source: 'test' };
    bee.sendData('coord', payload);
    assert.notEqual(bee.getHud().p.value, '0, 0');
    assert.deepEqual(bee.getHud().p.value, payload);

    bee.destroy();
});

test('undefined or invalid options fall back to the defaults', () => {
    const headless = { ui: false, mount: false, autoAttach: false, autoStart: false };
    for (const bad of [undefined, NaN, 0, 'abc', -3, 2.5]) {
        const bee = new BeeLadybugCore({ ...headless, maxLogs: bad, historySize: bad });
        assert.equal(bee.maxLogs, 250);
        assert.equal(bee.historySize, 120);
        bee.destroy();
    }
    for (const bad of [undefined, NaN, 0, -1, 'abc', Infinity]) {
        const bee = new BeeLadybugCore({ ...headless, slowScale: bad });
        assert.equal(bee.slowScale, 0.25);
        bee.destroy();
    }
    for (const bad of [undefined, '', '   ', 42, null]) {
        const bee = new BeeLadybugCore({ ...headless, toggleKey: bad, exportKey: bad });
        assert.equal(bee.toggleKey, 'F2');
        assert.equal(bee.exportKey, 'F8');
        bee.destroy();
    }
    const bee = new BeeLadybugCore({
        ui: false, mount: false, autoAttach: false, autoStart: false,
        maxLogs: 10, historySize: 5, slowScale: 0.5,
        toggleKey: 'F9', slowKey: 'KeyS', freezeKey: 'KeyF', exportKey: 'KeyE'
    });
    assert.equal(bee.maxLogs, 10);
    assert.equal(bee.historySize, 5);
    assert.equal(bee.slowScale, 0.5);
    assert.equal(bee.toggleKey, 'F9');
    assert.equal(bee.slowKey, 'KeyS');
    assert.equal(bee.freezeKey, 'KeyF');
    assert.equal(bee.exportKey, 'KeyE');
    bee.destroy();
});

test('destroy disables only active adapters and does not throw', () => {
    const bee = makeCore();
    const calls = { on: 0, off: 0, boom: 0 };
    bee.registerAdapter('on', { enable() {}, disable() { calls.on++; } });
    bee.registerAdapter('off', { enabled: false, enable() {}, disable() { calls.off++; } });
    bee.registerAdapter('boom', {
        enable() {},
        disable() {
            calls.boom++;
            throw new Error('nope');
        }
    });
    const warn = console.warn;
    console.warn = () => {};
    try {
        assert.doesNotThrow(() => bee.destroy());
    } finally {
        console.warn = warn;
    }
    assert.deepEqual(calls, { on: 1, off: 0, boom: 1 });
    assert.deepEqual(bee.getAdapters(), []);
});

test('a reused payload does not change rows already in the log', () => {
    const bee = makeCore();
    const payload = { message: 'first', source: 'test' };
    bee.sendData('log', payload);
    payload.message = 'second';
    bee.sendData('log', payload);
    const texts = bee.getLogs().filter((p) => p.source === 'test').map((p) => p.payload.message);
    assert.deepEqual(texts, ['first', 'second']);
    bee.destroy();
});

test('formatSimTime rounds to tenths before splitting', () => {
    assert.equal(formatSimTime(0), '00:00.0');
    assert.equal(formatSimTime(59940), '00:59.9');
    assert.equal(formatSimTime(59960), '01:00.0');
    assert.equal(formatSimTime(119960), '02:00.0');
    assert.equal(formatSimTime(342300), '05:42.3');
});

test('registerAdapter with null hooks produces the warn', () => {
    const bee = makeCore();
    assert.doesNotThrow(() => bee.registerAdapter('x', null));
    const last = bee.getLogs().at(-1);
    assert.equal(last.type, 'warn');
    assert.match(String(last.payload.message), /registerAdapter/);
    assert.deepEqual(bee.getAdapters(), []);
    bee.destroy();
});

test('enable or disable that throws: state unchanged and an error row', () => {
    const bee = makeCore();
    bee.registerAdapter('bad', {
        enabled: false,
        enable() { throw new Error('no observer'); },
        disable() { throw new Error('stuck'); }
    });
    const warn = console.warn;
    console.warn = () => {};
    try {
        bee.setAdapterEnabled('bad', true);
        assert.equal(bee.getAdapters()[0].enabled, false);
        let last = bee.getLogs().at(-1);
        assert.equal(last.type, 'error');
        assert.equal(last.source, 'core');
        assert.equal(last.payload.message, 'adapter bad: enable failed (no observer)');

        bee.registerAdapter('bad2', { enable() {}, disable() { throw new Error('stuck'); } });
        bee.setAdapterEnabled('bad2', false);
        assert.equal(bee.getAdapters()[1].enabled, true);
        last = bee.getLogs().at(-1);
        assert.equal(last.payload.message, 'adapter bad2: disable failed (stuck)');
        bee.unregisterAdapter('bad2');
    } finally {
        console.warn = warn;
    }
    bee.destroy();
});

test('a UI that throws in onPacket does not break sendData', () => {
    const bee = makeCore();
    bee.ui = /** @type {any} */ ({
        onPacket() { throw new Error('ui down'); },
        destroy() {}
    });
    const warn = console.warn;
    console.warn = () => {};
    let packet;
    try {
        packet = bee.sendData('log', { message: 'still here', source: 'test' });
    } finally {
        console.warn = warn;
    }
    assert.equal(packet.type, 'log');
    assert.equal(bee.getLogs().at(-1).payload.message, 'still here');
    bee.destroy();
});

test('a paused log still records rows and exports them', () => {
    const bee = makeCore();
    const seen = [];
    bee.subscribe((packet) => seen.push(packet.payload.message));
    bee.sendData('log', { source: 'dom', message: 'before' });
    bee.pauseLog();
    const count = bee.getLogs().length;
    bee.sendData('log', { source: 'dom', message: 'hidden' });
    bee.sendData('error', { source: 'dom', message: 'hidden error' });
    bee.freeze();
    assert.equal(bee.getState().logPaused, true);
    assert.equal(bee.getLogs().length, count + 3);
    assert.ok(seen.includes('hidden'));
    assert.ok(JSON.stringify(bee.exportReport('json').logs).includes('hidden error'));
    bee.toggleLogPause();
    bee.sendData('log', { source: 'dom', message: 'after' });
    const messages = bee.getLogs().map((p) => p.payload.message);
    assert.equal(bee.getState().logPaused, false);
    assert.ok(messages.includes('before') && messages.includes('after'));
    assert.ok(messages.includes('hidden') && messages.includes('hidden error'));
    bee.destroy();
});

test('a long pause keeps the rows being read and newest packets in order regardless of level', () => {
    const bee = new BeeLadybugCore({ ui: false, mount: false, autoAttach: false, autoStart: false, maxLogs: 5 });
    bee.sendData('log', { source: 'dom', message: 'read me' });
    bee.pauseLog();
    const held = bee.getLogs().slice();
    const seen = [];
    bee.subscribe((packet) => seen.push(packet));
    const arrivals = [
        ['error', 'old error'],
        ['log', 'old lead-up'],
        ['warn', 'old warning'],
        ['error', 'old second error'],
        ['log', 'new lead-up'],
        ['error', 'new error'],
        ['warn', 'new warning'],
        ['log', 'new follow-up'],
        ['log', 'newest']
    ].map(([type, message]) => bee.sendData(type, { source: 'dom', message }));
    assert.deepEqual(bee.getLogs(), [...held, ...arrivals.slice(-5)]);
    assert.deepEqual(seen, arrivals);
    assert.deepEqual(
        bee.exportReport('json').logs.map((p) => [p.message, p.level]),
        bee.getLogs().map((p) => [p.payload.message, p.level])
    );
    bee.resumeLog();
    const after = bee.getLogs();
    assert.equal(after.length, 5);
    assert.deepEqual(after.slice(0, -1), arrivals.slice(-4));
    assert.equal(after.at(-1).level, 'warn');
    assert.equal(after.at(-1).payload.message, 'Log RESUMED (4 rows did not fit, 2 of them errors)');
    bee.destroy();
});

test('pause overflow reports zero dropped errors and counts them afresh each pause', () => {
    const bee = new BeeLadybugCore({ ui: false, mount: false, autoAttach: false, autoStart: false, maxLogs: 2 });
    bee.pauseLog();
    bee.sendData('log', { message: 'old info' });
    bee.sendData('warn', { message: 'new warning' });
    bee.sendData('error', { message: 'new error' });
    bee.pauseLog();
    bee.resumeLog();
    assert.equal(bee.getLogs().at(-1).payload.message, 'Log RESUMED (1 row did not fit, 0 of them errors)');

    bee.pauseLog();
    bee.sendData('error', { message: 'only error' });
    bee.sendData('log', { message: 'at capacity' });
    bee.resumeLog();
    assert.equal(bee.getLogs().at(-1).payload.message, 'Log RESUMED');
    const after = bee.getLogs().slice();
    bee.resumeLog();
    assert.deepEqual(bee.getLogs(), after);

    bee.pauseLog();
    bee.sendData('log', { level: 'error', message: 'old error-level log' });
    bee.sendData('log', { message: 'new lead-up' });
    bee.sendData('error', { message: 'latest error' });
    bee.resumeLog();
    assert.equal(bee.getLogs().at(-1).payload.message, 'Log RESUMED (1 row did not fit, 1 of them errors)');
    bee.destroy();
});

test('a one-row pause buffer retains the latest arrival and counts every dropped error', () => {
    const bee = new BeeLadybugCore({ ui: false, mount: false, autoAttach: false, autoStart: false, maxLogs: 1 });
    bee.pauseLog();
    const held = bee.getLogs().slice();
    bee.sendData('error', { message: 'first' });
    bee.sendData('error', { message: 'second' });
    const latest = bee.sendData('warn', { message: 'last' });
    assert.deepEqual(bee.getLogs(), [...held, latest]);
    bee.resumeLog();
    assert.equal(bee.getLogs().length, 1);
    assert.equal(bee.getLogs()[0].payload.message, 'Log RESUMED (2 rows did not fit, 2 of them errors)');
    bee.destroy();
});
