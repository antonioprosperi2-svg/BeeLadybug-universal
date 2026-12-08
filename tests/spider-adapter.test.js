import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { BeeLadybugCore, SpiderAdapter, SPIDER_ADAPTER_DEFAULTS, exportReport } from '../src/index.js';

const NativePerformanceObserver = globalThis.PerformanceObserver;

function makeCore() {
    return new BeeLadybugCore({
        ui: false,
        mount: false,
        autoAttach: false,
        autoStart: false
    });
}

function restorePerformanceObserver() {
    if (NativePerformanceObserver) globalThis.PerformanceObserver = NativePerformanceObserver;
    else delete globalThis.PerformanceObserver;
}

function installFakePerformanceObserver(supported) {
    const observers = [];
    function FakePerformanceObserver(cb) {
        this.cb = cb;
        this.opts = null;
        this.disconnected = false;
        observers.push(this);
    }
    FakePerformanceObserver.supportedEntryTypes = supported;
    FakePerformanceObserver.prototype.observe = function observe(opts) {
        this.opts = opts;
    };
    FakePerformanceObserver.prototype.disconnect = function disconnect() {
        this.disconnected = true;
    };
    FakePerformanceObserver.prototype.emit = function emit(entries) {
        this.cb({ getEntries: () => entries });
    };
    globalThis.PerformanceObserver = FakePerformanceObserver;
    return observers;
}

afterEach(() => {
    restorePerformanceObserver();
});

test('SpiderAdapter attach with a native or missing PerformanceObserver does not throw', () => {
    const bee = makeCore();
    const spider = new SpiderAdapter(bee);
    spider.attach();
    assert.equal(bee.getAdapters()[0].name, 'spider');
    spider.detach();
    assert.equal(bee.getAdapters().length, 0);
    bee.destroy();
});

test('SpiderAdapter without longtask logs once and observes resources', () => {
    const observers = installFakePerformanceObserver(['resource']);
    const bee = makeCore();
    const spider = new SpiderAdapter(bee, { resourceThreshold: 500 });
    assert.equal(SPIDER_ADAPTER_DEFAULTS.longTaskThreshold, 50);

    spider.attach();
    const logs = bee.getLogs().filter((packet) => (
        packet.source === 'spider' && String(packet.payload.message).includes('Long task detection')
    ));
    assert.equal(logs.length, 1);
    assert.equal(bee.getAdapters()[0].label, 'SPIDER');
    assert.equal(observers.length, 1);
    assert.deepEqual(observers[0].opts, { entryTypes: ['resource'] });

    observers[0].emit([
        { name: 'https://cdn.example/app.js', duration: 120 },
        { name: 'https://cdn.example/slow.js', duration: 640 }
    ]);
    const warn = bee.getLogs().find((packet) => packet.type === 'warn' && packet.source === 'spider');
    assert.ok(warn);
    assert.match(String(warn.payload.message), /Slow resource: https:\/\/cdn\.example\/slow\.js \(640ms\)/);

    spider.detach();
    assert.equal(observers[0].disconnected, true);
    assert.equal(bee.getAdapters().length, 0);
    bee.destroy();
});

test('SpiderAdapter emits telemetry for long tasks above the threshold', () => {
    const observers = installFakePerformanceObserver(['longtask', 'resource']);
    const bee = makeCore();
    const seen = [];
    bee.subscribe((packet) => {
        if (packet.type === 'telemetry') seen.push(packet);
    });
    const spider = new SpiderAdapter(bee);
    spider.attach();

    const long = observers.find((obs) => obs.opts && obs.opts.entryTypes[0] === 'longtask');
    assert.ok(long, 'expected a longtask observer from the mock');
    long.emit([
        { duration: 20, attribution: [{ containerType: 'window' }] },
        { duration: 90, attribution: [{ containerType: 'iframe' }] }
    ]);

    assert.equal(seen.length, 1);
    assert.equal(seen[0].source, 'spider');
    assert.equal(seen[0].payload.kind, 'longtask');
    assert.equal(seen[0].payload.duration, 90);
    assert.equal(seen[0].payload.attribution, 'iframe');
    assert.equal(bee.getHistory('longtask').last, 90);

    spider.detach();
    bee.destroy();
});

test('snapshot keeps long tasks and slow resources already seen', () => {
    const observers = installFakePerformanceObserver(['longtask', 'resource']);
    const bee = makeCore();
    const spider = new SpiderAdapter(bee, { resourceThreshold: 500 });
    spider.attach();

    const long = observers.find((obs) => obs.opts.entryTypes[0] === 'longtask');
    const resource = observers.find((obs) => obs.opts.entryTypes[0] === 'resource');
    long.emit([
        { duration: 20, attribution: [{ containerType: 'window' }] },
        { duration: 90.4, attribution: [{ containerType: 'iframe' }] }
    ]);
    resource.emit([
        { name: 'https://cdn.example/app.js', duration: 120 },
        { name: 'https://cdn.example/slow.js', duration: 640.2 }
    ]);

    const shot = spider.snapshot();
    assert.deepEqual(shot.items, [
        {
            severity: 'warn',
            selector: 'iframe',
            rule: 'longtask',
            value: '90ms',
            source: 'spider'
        },
        {
            severity: 'warn',
            selector: 'https://cdn.example/slow.js',
            rule: 'resource',
            value: '640ms',
            source: 'spider'
        }
    ]);

    const report = exportReport(bee, { format: 'json' });
    assert.equal(report.adapters.some((section) => section.name === 'spider'), true);

    spider.detach();
    assert.equal(spider.snapshot(), null);
    bee.destroy();
});

function spiderMessages(bee) {
    return bee.getLogs()
        .filter((packet) => packet.source === 'spider' && packet.type === 'log')
        .map((packet) => String(packet.payload.message));
}

test('a missing PerformanceObserver sends one log and detach lets it log again', () => {
    delete globalThis.PerformanceObserver;
    const bee = makeCore();
    const spider = new SpiderAdapter(bee);
    spider.attach();
    bee.setAdapterEnabled('spider', false);
    bee.setAdapterEnabled('spider', true);
    assert.deepEqual(spiderMessages(bee), [
        'PerformanceObserver missing: long tasks and slow resources are not observed.'
    ]);
    spider.detach();
    spider.attach();
    const messages = spiderMessages(bee);
    assert.deepEqual(messages, [
        'PerformanceObserver missing: long tasks and slow resources are not observed.',
        'PerformanceObserver missing: long tasks and slow resources are not observed.'
    ]);
    assert.equal(messages.some((text) => text.includes('Watching')), false);
    assert.equal(messages.some((text) => text.includes('Long task detection')), false);
    assert.equal(messages.some((text) => text.includes('Rilevamento risorse')), false);
    spider.detach();
    bee.destroy();
});

test('a throwing resource observe() logs once and observes only long tasks', () => {
    const observers = [];
    function FakePerformanceObserver(cb) {
        this.cb = cb;
        this.opts = null;
        this.disconnected = false;
        observers.push(this);
    }
    FakePerformanceObserver.supportedEntryTypes = ['longtask', 'resource'];
    FakePerformanceObserver.prototype.observe = function observe(opts) {
        this.opts = opts;
        if (opts.entryTypes[0] === 'resource') throw new Error('resource observe failed');
    };
    FakePerformanceObserver.prototype.disconnect = function disconnect() {
        this.disconnected = true;
    };
    globalThis.PerformanceObserver = FakePerformanceObserver;

    const bee = makeCore();
    const spider = new SpiderAdapter(bee);
    spider.attach();
    bee.setAdapterEnabled('spider', false);
    bee.setAdapterEnabled('spider', true);
    const messages = spiderMessages(bee);
    assert.equal(messages.filter((text) => text === 'Slow resource detection not available in this browser').length, 1);
    assert.equal(messages.includes('SpiderAdapter attached. Watching long tasks.'), true);
    assert.equal(messages.some((text) => text.includes('slow resources')), false);
    assert.equal(messages.some((text) => text.includes('Long task detection')), false);
    spider.detach();
    bee.destroy();
});

test('detach clears the snapshot and a later attach can log again', () => {
    const observers = installFakePerformanceObserver(['resource']);
    const bee = makeCore();
    const spider = new SpiderAdapter(bee, { resourceThreshold: 500 });
    spider.attach();
    observers[0].emit([{ name: 'https://cdn.example/slow.js', duration: 640 }]);
    assert.equal(spider.snapshot().items.length, 1);
    assert.equal(spiderMessages(bee).filter((text) => text.includes('Long task detection')).length, 1);
    assert.equal(spiderMessages(bee).includes('SpiderAdapter attached. Watching slow resources.'), true);

    spider.detach();
    assert.equal(spider.snapshot(), null);
    spider.attach();
    assert.deepEqual(spider.snapshot().items, []);
    assert.equal(spiderMessages(bee).filter((text) => text.includes('Long task detection')).length, 2);
    spider.detach();
    bee.destroy();
});

test('the SPIDER button off keeps the rows and, back on, records a new event', () => {
    const observers = installFakePerformanceObserver(['longtask', 'resource']);
    const bee = makeCore();
    const spider = new SpiderAdapter(bee, { resourceThreshold: 500 });
    spider.attach();
    const long = observers.find((obs) => obs.opts.entryTypes[0] === 'longtask');
    const resource = observers.find((obs) => obs.opts.entryTypes[0] === 'resource');
    long.emit([{ duration: 80, attribution: [{ containerType: 'window' }] }]);
    resource.emit([{ name: 'https://cdn.example/slow.js', duration: 640 }]);

    bee.setAdapterEnabled('spider', false);
    assert.equal(long.disconnected, true);
    assert.equal(resource.disconnected, true);
    long.emit([{ duration: 200, attribution: [{ containerType: 'iframe' }] }]);
    assert.deepEqual(spider.snapshot().items.map((item) => item.value), ['80ms', '640ms']);

    bee.setAdapterEnabled('spider', true);
    const next = observers.filter((obs) => obs.opts && obs.opts.entryTypes[0] === 'longtask').pop();
    next.emit([{ duration: 70, attribution: [{ containerType: 'iframe' }] }]);
    assert.deepEqual(spider.snapshot().items.map((item) => item.value), ['70ms', '80ms', '640ms']);
    spider.detach();
    bee.destroy();
});

test('a non-finite duration is ignored and a 90.4 telemetry comes out as 90', () => {
    const observers = installFakePerformanceObserver(['longtask', 'resource']);
    const bee = makeCore();
    const seen = [];
    bee.subscribe((packet) => {
        if (packet.type === 'telemetry') seen.push(packet);
    });
    const spider = new SpiderAdapter(bee, { resourceThreshold: 500 });
    spider.attach();
    assert.equal(
        spiderMessages(bee).includes('SpiderAdapter attached. Watching long tasks and slow resources.'),
        true
    );
    const long = observers.find((obs) => obs.opts.entryTypes[0] === 'longtask');
    const resource = observers.find((obs) => obs.opts.entryTypes[0] === 'resource');
    long.emit([
        { duration: NaN, attribution: [{ containerType: 'window' }] },
        { duration: Infinity, attribution: [{ containerType: 'window' }] },
        { duration: 90.4, attribution: [{ containerType: 'iframe' }] }
    ]);
    resource.emit([
        { name: 'https://cdn.example/bad.js', duration: NaN },
        { name: 'https://cdn.example/slow.js', duration: 640 }
    ]);

    assert.equal(seen.length, 1);
    assert.equal(seen[0].payload.duration, 90);
    assert.deepEqual(spider.snapshot().items.map((item) => item.value), ['90ms', '640ms']);
    const warns = bee.getLogs().filter((packet) => packet.type === 'warn' && packet.source === 'spider');
    assert.equal(warns.length, 1);
    assert.match(String(warns[0].payload.message), /Slow resource: https:\/\/cdn\.example\/slow\.js \(640ms\)/);
    spider.detach();
    bee.destroy();
});
