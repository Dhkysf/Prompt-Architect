const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const { ROOT } = require("../helpers/harness");

const TRANSITIONS_PATH = path.join(ROOT, "js", "core", "transitions.js");

function loadTransitions({ withEvents = true, navigation = undefined } = {}) {
    const listeners = {};
    const windowStub = {
        URL,
        navigation
    };
    if (withEvents) {
        windowStub.addEventListener = (evt, fn) => {
            listeners[evt] = listeners[evt] || [];
            listeners[evt].push(fn);
        };
    }
    windowStub.window = windowStub;

    const context = vm.createContext({
        window: windowStub,
        URL
    });

    const code = fs.readFileSync(TRANSITIONS_PATH, "utf8");
    vm.runInContext(code, context, { filename: "js/core/transitions.js" });

    return {
        window: windowStub,
        dispatch(evt, eventObj) {
            for (const fn of listeners[evt] || []) {
                fn(eventObj);
            }
        }
    };
}

function makeFakeViewTransition() {
    const added = [];
    return {
        added,
        types: {
            add(type) {
                added.push(type);
            }
        }
    };
}

const cases = [
    ["transitionType maps index/editor/same/external URLs", () => {
        const { window } = loadTransitions();
        const transitionType = window.PA._.transitionType;

        assert.strictEqual(transitionType("index.html", "claude.html"), "enter");
        assert.strictEqual(transitionType("index.html", "gpt.html"), "enter");
        assert.strictEqual(transitionType("claude.html", "index.html"), "home");
        assert.strictEqual(transitionType("gpt.html", "index.html"), "home");

        assert.strictEqual(transitionType("claude.html", "gemini.html"), "forward");
        assert.strictEqual(transitionType("gemini.html", "gpt.html"), "forward");
        assert.strictEqual(transitionType("claude.html", "gpt.html"), "forward");

        assert.strictEqual(transitionType("gpt.html", "claude.html"), "backward");
        assert.strictEqual(transitionType("gpt.html", "gemini.html"), "backward");
        assert.strictEqual(transitionType("gemini.html", "claude.html"), "backward");

        assert.strictEqual(transitionType("gemini.html", "gemini.html"), null);

        // file:// paths
        assert.strictEqual(
            transitionType("file:///E:/app/index.html", "file:///E:/app/claude.html"),
            "enter"
        );
        assert.strictEqual(
            transitionType("file:///E:/app/claude.html", "file:///E:/app/index.html"),
            "home"
        );

        // http://localhost paths, trailing slash -> index.html, query/hash ignored
        assert.strictEqual(
            transitionType("http://localhost:8765/", "http://localhost:8765/claude.html"),
            "enter"
        );
        assert.strictEqual(
            transitionType("http://localhost:8765/claude.html?a=1#main", "http://localhost:8765/gemini.html#top"),
            "forward"
        );

        // External / unknown / invalid inputs -> null
        assert.strictEqual(
            transitionType("http://localhost:8765/claude.html", "https://example.com/index.html"),
            null
        );
        assert.strictEqual(
            transitionType("https://example.com/other", "http://localhost:8765/index.html"),
            null
        );
        assert.strictEqual(
            transitionType("claude.html", "https://example.com/index.html"),
            null
        );
        assert.strictEqual(transitionType("claude.html", "other.html"), null);
        assert.strictEqual(transitionType("", "claude.html"), null);
        assert.strictEqual(transitionType(null, "claude.html"), null);
    }],
    ["pageswap and pagereveal add computed types and degrade gracefully", () => {
        const nav = {
            activation: {
                from: { url: "http://localhost:8765/claude.html" },
                entry: { url: "http://localhost:8765/index.html" }
            }
        };
        const h = loadTransitions({ withEvents: true, navigation: nav });

        const vtSwap = makeFakeViewTransition();
        h.dispatch("pageswap", {
            viewTransition: vtSwap,
            activation: {
                from: { url: "http://localhost:8765/index.html" },
                entry: { url: "http://localhost:8765/claude.html" }
            }
        });
        assert.deepStrictEqual(vtSwap.added, ["enter"]);

        const vtReveal = makeFakeViewTransition();
        h.dispatch("pagereveal", { viewTransition: vtReveal });
        assert.deepStrictEqual(vtReveal.added, ["home"]);

        // Graceful no-ops
        h.dispatch("pageswap", { viewTransition: null });
        h.dispatch("pageswap", { viewTransition: {}, activation: nav.activation });
        h.dispatch("pagereveal", { viewTransition: makeFakeViewTransition() });

        const hNoNav = loadTransitions({ withEvents: true, navigation: undefined });
        const vtNoNav = makeFakeViewTransition();
        hNoNav.dispatch("pagereveal", { viewTransition: vtNoNav });
        assert.deepStrictEqual(vtNoNav.added, []);
    }],
    ["loads cleanly when window.addEventListener is missing", () => {
        const h = loadTransitions({ withEvents: false });
        assert.strictEqual(typeof h.window.PA._.transitionType, "function");
        assert.strictEqual(h.window.PA._.transitionType("index.html", "claude.html"), "enter");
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
            console.error(`FAIL ${name}: ${err.stack}`);
        }
    }
    process.exit(failed ? 1 : 0);
})();
