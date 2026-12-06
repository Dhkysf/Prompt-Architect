const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const { ROOT, loadScripts } = require("../helpers/harness");

function createUiClickHarness(tauriObj) {
    const docListeners = {};
    const statusBanner = {
        classList: { add() {}, remove() {}, contains() { return false; } }
    };
    const statusMessage = { textContent: "" };
    const statusIcon = { setAttribute() {} };

    const windowStub = {
        location: { href: "http://tauri.localhost/claude.html" }
    };
    if (tauriObj !== undefined) {
        windowStub.__TAURI__ = tauriObj;
    }
    windowStub.window = windowStub;

    const context = vm.createContext({
        window: windowStub,
        URL,
        Promise,
        requestAnimationFrame: (fn) => { fn(); return 1; },
        cancelAnimationFrame: () => {},
        document: {
            getElementById: (id) => ({ statusBanner, statusMessage, statusIcon }[id] || null),
            addEventListener(evt, fn) {
                docListeners[evt] = docListeners[evt] || [];
                docListeners[evt].push(fn);
            }
        }
    });

    loadScripts(context, ["js/core/ui.js"]);

    function dispatchClick({ target, button = 0, defaultPrevented = false }) {
        let prevented = defaultPrevented;
        const event = {
            target,
            button,
            get defaultPrevented() { return prevented; },
            preventDefault() { prevented = true; }
        };
        for (const fn of docListeners.click || []) fn(event);
        return { prevented };
    }

    return { dispatchClick, statusMessage };
}

function makeLinkTarget({ href = null, targetAttr = "_blank", child = false } = {}) {
    const link = {
        getAttribute(name) {
            if (name === "href") return href;
            if (name === "target") return targetAttr;
            return null;
        }
    };
    const matchesSelector = href !== null && targetAttr === "_blank";
    if (child) {
        return {
            closest(sel) {
                return sel === 'a[target="_blank"][href]' && matchesSelector ? link : null;
            }
        };
    }
    return {
        closest(sel) {
            return sel === 'a[target="_blank"][href]' && matchesSelector ? link : null;
        }
    };
}

const cases = [
    ["without window.__TAURI__: clicking https _blank link does not preventDefault", () => {
        const h = createUiClickHarness(undefined);
        const res = h.dispatchClick({ target: makeLinkTarget({ href: "https://aistudio.google.com/apikey" }) });
        assert.strictEqual(res.prevented, false);
    }],
    ["with window.__TAURI__.opener.openUrl: intercepts https _blank links and ignores others", async () => {
        const opened = [];
        const h = createUiClickHarness({
            opener: {
                openUrl: async (url) => { opened.push(url); }
            }
        });

        const r1 = h.dispatchClick({ target: makeLinkTarget({ href: "https://aistudio.google.com/apikey", child: true }) });
        assert.strictEqual(r1.prevented, true);
        assert.deepStrictEqual(opened, ["https://aistudio.google.com/apikey"]);

        // Internal link (not _blank)
        const r2 = h.dispatchClick({ target: makeLinkTarget({ href: "gemini.html", targetAttr: null }) });
        assert.strictEqual(r2.prevented, false);

        // Non-HTTPS schemes
        for (const badHref of ["http://example.com", "javascript:alert(1)", "file:///C:/secret.txt"]) {
            const rBad = h.dispatchClick({ target: makeLinkTarget({ href: badHref }) });
            assert.strictEqual(rBad.prevented, false);
        }

        // Right-click and already-prevented events
        assert.strictEqual(h.dispatchClick({ target: makeLinkTarget({ href: "https://openai.com" }), button: 2 }).prevented, false);
        assert.strictEqual(h.dispatchClick({ target: makeLinkTarget({ href: "https://openai.com" }), defaultPrevented: true }).prevented, true);
        assert.strictEqual(opened.length, 1);

        // Rejected openUrl shows error status
        const hErr = createUiClickHarness({
            opener: {
                openUrl: async () => { throw new Error("blocked"); }
            }
        });
        hErr.dispatchClick({ target: makeLinkTarget({ href: "https://aistudio.google.com/apikey" }) });
        await new Promise(r => setImmediate(r));
        assert.strictEqual(hErr.statusMessage.textContent, "Could not open link in your default browser.");
    }],
    ["with window.__TAURI__.core.invoke fallback: invokes plugin:opener|open_url", () => {
        const calls = [];
        const h = createUiClickHarness({
            core: {
                invoke: async (cmd, args) => { calls.push({ cmd, args }); }
            }
        });
        const res = h.dispatchClick({ target: makeLinkTarget({ href: "https://openrouter.ai/keys" }) });
        assert.strictEqual(res.prevented, true);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(calls)), [{ cmd: "plugin:opener|open_url", args: { url: "https://openrouter.ai/keys" } }]);
    }],
    ["tools/stage_desktop.js stages only allowlisted web assets and excludes config.js and dotfiles", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-stage-"));
        try {
            const fakeRepo = path.join(tmp, "repo");
            const outDir = path.join(tmp, "dist");
            fs.mkdirSync(path.join(fakeRepo, "css"), { recursive: true });
            fs.mkdirSync(path.join(fakeRepo, "js", "core"), { recursive: true });
            fs.mkdirSync(path.join(fakeRepo, "vendor"), { recursive: true });
            fs.mkdirSync(path.join(outDir, "stale"), { recursive: true });

            fs.writeFileSync(path.join(fakeRepo, "index.html"), "<html></html>");
            fs.writeFileSync(path.join(fakeRepo, "config.js"), "window.PA_CONFIG={geminiApiKey:'secret'};");
            fs.writeFileSync(path.join(fakeRepo, ".env"), "SECRET=1");
            fs.writeFileSync(path.join(fakeRepo, "css", "app.css"), "body{}");
            fs.writeFileSync(path.join(fakeRepo, "js", "core", "ui.js"), "console.log(1);");
            fs.writeFileSync(path.join(fakeRepo, "vendor", "lucide.js"), "console.log(2);");
            fs.writeFileSync(path.join(fakeRepo, "vendor", "README.md"), "# readme");
            fs.writeFileSync(path.join(outDir, "stale", "old.txt"), "stale");

            execFileSync(process.execPath, [path.join(ROOT, "tools", "stage_desktop.js"), fakeRepo, outDir]);

            assert.strictEqual(fs.existsSync(path.join(outDir, "index.html")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "css", "app.css")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "js", "core", "ui.js")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "vendor", "lucide.js")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "config.js")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, ".env")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "vendor", "README.md")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "stale", "old.txt")), false);
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
        }
    }],
    ["Tauri config and capabilities enforce global API, CSP, NSIS, and least-privilege opener", () => {
        const conf = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "tauri.conf.json"), "utf8"));
        assert.strictEqual(conf.app.withGlobalTauri, true);
        assert.strictEqual(conf.build.frontendDist, "dist");
        assert.ok(Array.isArray(conf.bundle.targets) && conf.bundle.targets.includes("nsis"));

        const csp = conf.app.security.csp;
        assert.strictEqual(typeof csp, "string");
        assert.ok(csp.includes("ipc: http://ipc.localhost"));
        assert.ok(csp.includes("https://fonts.googleapis.com"));
        assert.ok(csp.includes("https://fonts.gstatic.com"));
        assert.ok(csp.includes("script-src-attr 'unsafe-inline'"));
        assert.ok(conf.app.security.dangerousDisableAssetCspModification.includes("style-src"));

        const cap = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "capabilities", "default.json"), "utf8"));
        const permIds = cap.permissions.map(p => (typeof p === "string" ? p : p.identifier));
        assert.strictEqual(permIds.includes("opener:default"), false);
        assert.strictEqual(permIds.includes("opener:allow-open-path"), false);
        assert.strictEqual(permIds.includes("opener:allow-reveal-item-in-dir"), false);
        const openUrlPerm = cap.permissions.find(p => typeof p === "object" && p.identifier === "opener:allow-open-url");
        assert.ok(openUrlPerm, "Expected opener:allow-open-url permission");
        assert.deepStrictEqual(openUrlPerm.allow, [{ url: "https://*" }]);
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
