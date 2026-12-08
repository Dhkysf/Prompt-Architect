const vm = require("vm");
const assert = require("assert");
const { sharedScripts, loadScripts } = require("../helpers/harness");

function makeClassList() {
    const set = new Set();
    return {
        add(...cls) { cls.forEach(c => set.add(c)); },
        remove(...cls) { cls.forEach(c => set.delete(c)); },
        contains(c) { return set.has(c); }
    };
}

function createHarness({ clipboardWrite = async () => {}, execCommandImpl = () => true } = {}) {
    let now = 0;
    let nextTimerId = 1;
    const pendingTimers = new Map();
    const events = [];
    let fallbackAccessed = false;
    let selectionRangeArgs = null;
    let selectCalled = false;
    let execCommandArgs = null;

    const copyBtn = {
        id: "copyBtn",
        focus(opts) {
            events.push({ type: "focus", opts, fallbackValue: clipboardFallback.value });
        }
    };

    const copyBtnText = {
        textContent: "Copy Master Prompt",
        dataset: {}
    };

    const clipboardFallback = {
        value: "",
        select() {
            selectCalled = true;
        },
        setSelectionRange(start, end) {
            selectionRangeArgs = [start, end];
        }
    };

    const bannerAttrs = {};
    const statusBanner = {
        hidden: true,
        classList: makeClassList(),
        setAttribute(k, v) { bannerAttrs[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(bannerAttrs, k) ? bannerAttrs[k] : null; },
        removeAttribute(k) { delete bannerAttrs[k]; }
    };
    const statusMessage = { textContent: "" };
    const statusIcon = { setAttribute() {} };

    const elements = {
        copyBtnText,
        clipboardFallback,
        statusBanner,
        statusMessage,
        statusIcon
    };

    const windowStub = { PA_CONFIG: {} };
    windowStub.window = windowStub;

    const context = vm.createContext({
        window: windowStub,
        navigator: {
            clipboard: {
                writeText: clipboardWrite
            }
        },
        document: {
            activeElement: copyBtn,
            getElementById(id) {
                if (id === "clipboardFallback") fallbackAccessed = true;
                return elements[id] || null;
            },
            execCommand(cmd) {
                execCommandArgs = cmd;
                return execCommandImpl(cmd, clipboardFallback);
            }
        },
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        requestAnimationFrame: (fn) => { fn(); return 1; },
        cancelAnimationFrame: () => {},
        setTimeout: (fn, ms = 0) => {
            const id = nextTimerId++;
            pendingTimers.set(id, { fn, runAt: now + ms });
            return id;
        },
        clearTimeout: (id) => {
            pendingTimers.delete(id);
        }
    });

    loadScripts(context, sharedScripts());

    function advanceBy(ms) {
        const target = now + ms;
        while (true) {
            let nextEntry = null;
            for (const [id, entry] of pendingTimers.entries()) {
                if (entry.runAt <= target && (!nextEntry || entry.runAt < nextEntry.runAt)) {
                    nextEntry = { id, ...entry };
                }
            }
            if (!nextEntry) break;
            pendingTimers.delete(nextEntry.id);
            now = nextEntry.runAt;
            nextEntry.fn();
        }
        now = target;
    }

    return {
        copyText: windowStub.PA.copyText,
        copyBtnText,
        clipboardFallback,
        statusBanner,
        statusMessage,
        pendingTimers,
        events,
        advanceBy,
        getStats() {
            return { fallbackAccessed, selectCalled, selectionRangeArgs, execCommandArgs };
        }
    };
}

const cases = [
    ["two copies 500 ms apart -> label resets 2 s after second copy, max 1 timer pending", async () => {
        const h = createHarness();
        await h.copyText("first", "Copied!", "claude");
        assert.strictEqual(h.copyBtnText.textContent, "Copied!");
        assert.strictEqual(h.pendingTimers.size, 1);

        h.advanceBy(500);
        await h.copyText("second", "Copied!", "claude");
        assert.strictEqual(h.copyBtnText.textContent, "Copied!");
        assert.strictEqual(h.pendingTimers.size, 1);

        h.advanceBy(1500);
        assert.strictEqual(h.copyBtnText.textContent, "Copied!");
        assert.strictEqual(h.pendingTimers.size, 1);

        h.advanceBy(500);
        assert.strictEqual(h.copyBtnText.textContent, "Copy Master Prompt");
        assert.strictEqual(h.pendingTimers.size, 0);
    }],
    ["clipboard API rejects + 150,000-char text -> full range, execCommand, cleared before focus", async () => {
        const longText = "x".repeat(150000);
        let valueDuringExec = "";
        const h = createHarness({
            clipboardWrite: async () => { throw new Error("denied"); },
            execCommandImpl: (_cmd, fb) => {
                valueDuringExec = fb.value;
                return true;
            }
        });

        await h.copyText(longText, "Master prompt copied to clipboard!", "claude");
        const stats = h.getStats();
        assert.strictEqual(valueDuringExec.length, 150000);
        assert.deepEqual(stats.selectionRangeArgs, [0, 150000]);
        assert.strictEqual(stats.execCommandArgs, "copy");
        assert.strictEqual(h.clipboardFallback.value, "");
        assert.strictEqual(h.events.length, 1);
        assert.deepEqual(h.events[0], { type: "focus", opts: { preventScroll: true }, fallbackValue: "" });
        assert.strictEqual(h.copyBtnText.textContent, "Copied!");
        assert.strictEqual(h.statusMessage.textContent, "Master prompt copied to clipboard!");
    }],
    ["clipboard API rejects + execCommand returns false -> error banner, label unchanged", async () => {
        const h = createHarness({
            clipboardWrite: async () => { throw new Error("denied"); },
            execCommandImpl: () => false
        });

        await h.copyText("hello", "Master prompt copied to clipboard!", "claude");
        assert.strictEqual(h.statusMessage.textContent, "Unable to copy automatically. Please select the text and press Ctrl+C.");
        assert.strictEqual(h.statusBanner.hidden, false);
        assert.strictEqual(h.statusBanner.getAttribute("data-tone"), "error");
        assert.strictEqual(h.copyBtnText.textContent, "Copy Master Prompt");
        assert.strictEqual(h.pendingTimers.size, 0);
        assert.strictEqual(h.clipboardFallback.value, "");
    }],
    ["clipboard API succeeds -> fallback is never touched", async () => {
        const h = createHarness();
        await h.copyText("hello", "Master prompt copied to clipboard!", "claude");
        const stats = h.getStats();
        assert.strictEqual(stats.fallbackAccessed, false);
        assert.strictEqual(stats.selectCalled, false);
        assert.strictEqual(stats.selectionRangeArgs, null);
        assert.strictEqual(stats.execCommandArgs, null);
        assert.strictEqual(h.copyBtnText.textContent, "Copied!");
        assert.strictEqual(h.statusMessage.textContent, "Master prompt copied to clipboard!");
    }]
];

(async () => {
    let failed = 0;
    for (const [name, fn] of cases) {
        try {
            await fn();
            console.log(`PASS ${name}`);
        } catch (err) {
            failed += 1;
            console.error(`FAIL ${name}: ${err.message}`);
        }
    }
    if (failed > 0) {
        process.exit(1);
    }
})();
