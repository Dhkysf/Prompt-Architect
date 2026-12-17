const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const { ROOT, loadScripts, createHarness } = require("../helpers/harness");

function createUiClickHarness(tauriObj) {
    const docListeners = {};
    const bannerAttrs = {};
    const statusBanner = {
        hidden: true,
        classList: { add() {}, remove() {}, contains() { return false; } },
        setAttribute(k, v) { bannerAttrs[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(bannerAttrs, k) ? bannerAttrs[k] : null; },
        removeAttribute(k) { delete bannerAttrs[k]; }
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
    ["tools/stage_desktop.js stages only the 4 HTML pages, verifies refs, and prints size", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-stage-"));
        try {
            const fakeRepo = path.join(tmp, "repo");
            const outDir = path.join(tmp, "dist");
            fs.mkdirSync(path.join(fakeRepo, "css"), { recursive: true });
            fs.mkdirSync(path.join(fakeRepo, "js", "core"), { recursive: true });
            fs.mkdirSync(path.join(fakeRepo, "vendor"), { recursive: true });
            fs.mkdirSync(path.join(outDir, "stale"), { recursive: true });

            for (const page of ["index.html", "claude.html", "gemini.html", "gpt.html"]) {
                fs.writeFileSync(
                    path.join(fakeRepo, page),
                    '<html><link rel="stylesheet" href="css/ui.css"><script src="js/core/ui.js"></script><script src="vendor/lucide.js"></script></html>'
                );
            }
            fs.writeFileSync(path.join(fakeRepo, "prototype.html"), "<html></html>");
            fs.writeFileSync(path.join(fakeRepo, "config.js"), "window.PA_CONFIG={geminiApiKey:'secret'};");
            fs.writeFileSync(path.join(fakeRepo, ".env"), "SECRET=1");
            fs.writeFileSync(path.join(fakeRepo, "css", "ui.css"), "body{}");
            fs.writeFileSync(path.join(fakeRepo, "js", "core", "ui.js"), "console.log(1);");
            fs.writeFileSync(path.join(fakeRepo, "js", "secret.local.js"), "console.log('secret');");
            fs.writeFileSync(path.join(fakeRepo, "js", "scratch.js"), "console.log('scratch');");
            fs.writeFileSync(path.join(fakeRepo, "vendor", "lucide.js"), "console.log(2);");
            fs.writeFileSync(path.join(fakeRepo, "vendor", "README.md"), "# readme");
            fs.writeFileSync(path.join(outDir, "stale", "old.txt"), "stale");

            const stdout = execFileSync(process.execPath, [path.join(ROOT, "tools", "stage_desktop.js"), fakeRepo, outDir], { encoding: "utf8" });
            assert.match(stdout, /Staged 7 files \(\d+ bytes/);

            assert.strictEqual(fs.existsSync(path.join(outDir, "index.html")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "prototype.html")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "css", "ui.css")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "js", "core", "ui.js")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "js", "secret.local.js")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "js", "scratch.js")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "vendor", "lucide.js")), true);
            assert.strictEqual(fs.existsSync(path.join(outDir, "config.js")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, ".env")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "vendor", "README.md")), false);
            assert.strictEqual(fs.existsSync(path.join(outDir, "stale", "old.txt")), false);

            // Missing referenced asset fails loudly
            fs.writeFileSync(path.join(fakeRepo, "claude.html"), '<html><script src="js/missing.js"></script></html>');
            assert.throws(() => {
                execFileSync(process.execPath, [path.join(ROOT, "tools", "stage_desktop.js"), fakeRepo, outDir], { stdio: "pipe" });
            });

            // Forbidden asset reference (*.local.js) fails loudly
            fs.writeFileSync(path.join(fakeRepo, "claude.html"), '<html><script src="js/secret.local.js"></script></html>');
            assert.throws(() => {
                execFileSync(process.execPath, [path.join(ROOT, "tools", "stage_desktop.js"), fakeRepo, outDir], { stdio: "pipe" });
            });
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
        }
    }],
    ["Tauri config and capabilities enforce global API, tighter CSP, NSIS, and least-privilege permissions", () => {
        const conf = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "tauri.conf.json"), "utf8"));
        assert.strictEqual(conf.app.withGlobalTauri, true);
        assert.strictEqual(conf.app.windows[0].backgroundColor, "#060608");
        assert.strictEqual(conf.build.frontendDist, "dist");
        assert.ok(Array.isArray(conf.bundle.targets) && conf.bundle.targets.includes("nsis"));

        const csp = conf.app.security.csp;
        assert.strictEqual(typeof csp, "string");
        assert.ok(csp.includes("connect-src 'self' ipc: http://ipc.localhost;"));
        assert.strictEqual(csp.includes("script-src-attr"), false);
        assert.ok(csp.includes("style-src 'self';"));
        assert.ok(csp.includes("font-src 'self';"));
        assert.strictEqual(csp.includes("'unsafe-inline'"), false);
        assert.strictEqual(csp.includes("fonts.googleapis.com"), false);
        assert.strictEqual(csp.includes("fonts.gstatic.com"), false);
        assert.strictEqual(conf.app.security.dangerousDisableAssetCspModification, undefined);

        const cap = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "capabilities", "default.json"), "utf8"));
        const permIds = cap.permissions.map(p => (typeof p === "string" ? p : p.identifier));
        assert.strictEqual(permIds.includes("opener:default"), false);
        assert.strictEqual(permIds.includes("opener:allow-open-path"), false);
        assert.strictEqual(permIds.includes("opener:allow-reveal-item-in-dir"), false);
        for (const reqPerm of ["allow-http-request", "allow-secrets-load", "allow-secret-set", "allow-secret-delete"]) {
            assert.ok(permIds.includes(reqPerm), `Expected ${reqPerm} permission`);
        }
        const openUrlPerm = cap.permissions.find(p => typeof p === "object" && p.identifier === "opener:allow-open-url");
        assert.ok(openUrlPerm, "Expected opener:allow-open-url permission");
        assert.strictEqual(openUrlPerm.allow.some(entry => entry.url === "https://*"), false, "Must not allow wildcard https://*");
    }],
    ["opener capability allows exactly PROVIDER_META keyUrl origins and nothing else", () => {
        const ctx = vm.createContext({
            window: {},
            URL,
            Promise,
            localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
        });
        ctx.window.window = ctx.window;
        loadScripts(ctx, ["js/core/providers-meta.js"]);
        const meta = ctx.window.PA._.PROVIDER_META;
        const expectedOrigins = new Set(
            Object.values(meta)
                .map(m => m.keyUrl)
                .filter(Boolean)
                .map(u => `https://${new URL(u).host}/*`)
        );

        const cap = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "capabilities", "default.json"), "utf8"));
        const openUrlPerm = cap.permissions.find(p => typeof p === "object" && p.identifier === "opener:allow-open-url");
        assert.ok(openUrlPerm, "Expected opener:allow-open-url permission");
        const actualOrigins = openUrlPerm.allow.map(entry => entry.url);
        assert.strictEqual(actualOrigins.length, expectedOrigins.size, "Allowlist count must match PROVIDER_META keyUrl count");
        assert.deepStrictEqual(new Set(actualOrigins), expectedOrigins);
        assert.ok(actualOrigins.includes("https://console.x.ai/*"));
        assert.ok(actualOrigins.includes("https://app.fireworks.ai/*"));
    }],
    ["desktop keyring: Remember/Forget use secret_set/secret_delete and never store keys in localStorage", async () => {
        const keyring = {};
        const calls = [];
        const h = createHarness({
            config: { provider: "gemini" },
            saved: { provider: "gemini", geminiApiKey: "legacy-localstorage-key", geminiModel: "m1" }
        });
        h.window.__TAURI__ = {
            core: {
                invoke: async (cmd, args) => {
                    calls.push({ cmd, args });
                    if (cmd === "secrets_load") return Object.assign({}, keyring);
                    if (cmd === "secret_set") {
                        keyring[args.id] = args.key;
                        return null;
                    }
                    if (cmd === "secret_delete") {
                        delete keyring[args.id];
                        return null;
                    }
                    throw new Error(`Unexpected command: ${cmd}`);
                }
            }
        };

        h.window.PA.initApiSettings("claude");
        if (h.window.PA._.waitForSettingsReady) {
            await h.window.PA._.waitForSettingsReady();
        }

        const afterMigration = JSON.parse(h.storage["pa_api_settings_v1"] || "{}");
        assert.strictEqual(afterMigration.geminiApiKey, undefined, "localStorage must not contain geminiApiKey after migration");
        assert.strictEqual(afterMigration.geminiModel, "m1");
        assert.strictEqual(keyring.gemini, "legacy-localstorage-key");

        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");
        h.elements["pa-api-key"].value = "new-keyring-key";
        h.elements["pa-api-key"].dispatch("input");
        if (h.window.PA._.waitForSettingsReady) {
            await h.window.PA._.waitForSettingsReady();
        }

        const afterRemember = JSON.parse(h.storage["pa_api_settings_v1"] || "{}");
        assert.strictEqual(afterRemember.geminiApiKey, undefined, "localStorage must not contain geminiApiKey after Remember");
        assert.strictEqual(keyring.gemini, "new-keyring-key");
        assert.ok(calls.some(c => c.cmd === "secret_set" && c.args.id === "gemini" && c.args.key === "new-keyring-key"));

        h.elements["pa-forget-btn"].dispatch("click");
        if (h.window.PA._.waitForSettingsReady) {
            await h.window.PA._.waitForSettingsReady();
        }
        assert.strictEqual(keyring.gemini, undefined);
        assert.ok(calls.some(c => c.cmd === "secret_delete" && c.args.id === "gemini"));
    }],
    ["desktop http_request adapter: routes via invoke, never calls fetch, maps network/timeout/429, waits for keyring", async () => {
        let resolveLoad;
        const loadPromise = new Promise(r => { resolveLoad = r; });
        const invokeCalls = [];
        let nextHttpResponder = async () => ({
            status: 200,
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ choices: [{ message: { content: '{"role":"R","task":"T"}' } }] })
        });

        const h = createHarness({
            config: { provider: "custom", customBaseUrl: "http://localhost:20128/v1", customModel: "m" }
        });
        h.window.__TAURI__ = {
            core: {
                invoke: async (cmd, args) => {
                    invokeCalls.push({ cmd, args });
                    if (cmd === "secrets_load") return loadPromise;
                    if (cmd === "http_request") return nextHttpResponder(args);
                    return null;
                }
            }
        };

        h.window.PA.initApiSettings("claude");
        const genPromise = h.runGenerate();
        assert.strictEqual(invokeCalls.filter(c => c.cmd === "http_request").length, 0, "must wait for secrets_load");
        resolveLoad({ custom: "delayed-custom-key" });

        const res = await genPromise;
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests.length, 0, "window.fetch must never be called in desktop mode");
        const httpCall = invokeCalls.find(c => c.cmd === "http_request");
        assert.ok(httpCall);
        assert.strictEqual(httpCall.args.headers["x-api-key"], "delayed-custom-key");

        // kind: "network" on localhost -> "Cannot reach..." with 1 call
        nextHttpResponder = async () => { throw { kind: "network", message: "connection refused" }; };
        await assert.rejects(() => h.runGenerate(), /Cannot reach http:\/\/localhost:20128\/v1/);
        assert.strictEqual(invokeCalls.filter(c => c.cmd === "http_request").length, 2);

        // kind: "timeout" -> "Request timed out after 60 seconds."
        nextHttpResponder = async () => { throw { kind: "timeout", message: "timed out" }; };
        await assert.rejects(() => h.runGenerate(), /Request timed out after 60 seconds\./);
        assert.strictEqual(invokeCalls.filter(c => c.cmd === "http_request").length, 3);

        // kind: "blocked" & "too_large" -> 1 call each, no retries
        nextHttpResponder = async () => { throw { kind: "blocked", message: "URL blocked" }; };
        await assert.rejects(() => h.runGenerate(), /URL blocked/);
        assert.strictEqual(invokeCalls.filter(c => c.cmd === "http_request").length, 4);

        nextHttpResponder = async () => { throw { kind: "too_large", message: "Response exceeded 8 MB limit." }; };
        await assert.rejects(() => h.runGenerate(), /Response exceeded 8 MB limit\./);
        assert.strictEqual(invokeCalls.filter(c => c.cmd === "http_request").length, 5);

        // 429 with Retry-After header works through wrapped headers.get
        let call429 = 0;
        nextHttpResponder = async () => {
            call429 += 1;
            if (call429 === 1) {
                return { status: 429, headers: { "Retry-After": "1" }, body: JSON.stringify({ error: { message: "slow down" } }) };
            }
            return { status: 200, headers: { "content-type": "application/json" }, body: JSON.stringify({ choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }) };
        };
        const res429 = await h.runGenerate();
        assert.deepEqual(res429, { role: "R", task: "T" });
        assert.strictEqual(call429, 2);
    }],
    ["desktop keyring race: Forget during in-flight secret_set clears active key and keyring", async () => {
        const keyring = {};
        let resolveSet;
        const h = createHarness({ config: { provider: "gemini" } });
        h.window.__TAURI__ = {
            core: {
                invoke: async (cmd, args) => {
                    if (cmd === "secrets_load") return Object.assign({}, keyring);
                    if (cmd === "secret_set") {
                        return await new Promise((resolve) => {
                            resolveSet = () => {
                                keyring[args.id] = args.key;
                                resolve(null);
                            };
                        });
                    }
                    if (cmd === "secret_delete") {
                        delete keyring[args.id];
                        return null;
                    }
                    throw new Error(`Unexpected command: ${cmd}`);
                }
            }
        };

        h.window.PA.initApiSettings("claude");
        await h.window.PA._.waitForSettingsReady();

        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");
        h.elements["pa-api-key"].value = "secret-key-xyz";
        h.elements["pa-api-key"].dispatch("input");
        await Promise.resolve();

        h.elements["pa-forget-btn"].dispatch("click");
        resolveSet();
        await h.window.PA._.waitForSettingsReady();

        assert.strictEqual(h.window.PA._.getActiveSettings().apiKey, "");
        assert.strictEqual(h.elements["pa-api-key"].value, "");
        assert.strictEqual(h.elements["pa-remember"].checked, false);
        assert.strictEqual(keyring.gemini, undefined);
    }],
    ["desktop keyring race: uncheck Remember during in-flight secrets_load keeps Remember unchecked and loads no key", async () => {
        const keyring = { gemini: "loaded-after-uncheck" };
        let resolveLoad;
        const h = createHarness({ config: { provider: "gemini" } });
        h.window.__TAURI__ = {
            core: {
                invoke: async (cmd, args) => {
                    if (cmd === "secrets_load") {
                        return await new Promise((resolve) => {
                            resolveLoad = () => resolve(Object.assign({}, keyring));
                        });
                    }
                    if (cmd === "secret_delete") {
                        delete keyring[args.id];
                        return null;
                    }
                    throw new Error(`Unexpected command: ${cmd}`);
                }
            }
        };

        h.window.PA.initApiSettings("claude");
        await Promise.resolve();
        h.elements["pa-remember"].checked = false;
        h.elements["pa-remember"].dispatch("change");

        resolveLoad();
        await h.window.PA._.waitForSettingsReady();

        assert.strictEqual(h.elements["pa-remember"].checked, false);
        assert.strictEqual(h.window.PA._.getActiveSettings().apiKey, "");
        assert.strictEqual(h.elements["pa-api-key"].value, "");
        assert.strictEqual(keyring.gemini, undefined);
    }],
    ["desktop copy: Remember label, key placeholder, missing key/model banners, and localhost error omit web/config.js/CORS wording", async () => {
        const h = createHarness({
            config: { provider: "gemini", geminiApiKey: "", openaiApiKey: "k-openai", openaiModel: "" }
        });
        h.window.__TAURI__ = {
            core: {
                invoke: async (cmd) => {
                    if (cmd === "secrets_load") return {};
                    if (cmd === "http_request") {
                        throw { kind: "network", message: "connection refused" };
                    }
                    return null;
                }
            }
        };

        h.window.PA.initApiSettings("claude");
        await h.window.PA._.waitForSettingsReady();

        assert.strictEqual(h.elements["pa-remember-label"].textContent, "Remember on this device (Windows Credential Manager)");
        assert.strictEqual(h.elements["pa-api-key"].placeholder, "Paste API key");
        assert.strictEqual(h.elements["pa-api-key"].placeholder.includes("config.js"), false);

        await h.runGenerate();
        assert.strictEqual(h.elements.statusMessage.textContent, "Add your API key in API settings");

        h.elements["pa-provider"].value = "openai";
        h.elements["pa-provider"].dispatch("change");
        await h.runGenerate();
        assert.strictEqual(h.elements.statusMessage.textContent, "Please enter a model name in API settings.");

        h.elements["pa-provider"].value = "custom";
        h.elements["pa-provider"].dispatch("change");
        await h.runGenerate();
        assert.strictEqual(h.elements.statusMessage.textContent, "Please enter a model name in API settings.");

        h.elements["pa-model"].value = "m";
        h.elements["pa-model"].dispatch("input");
        let caught = null;
        try {
            await h.runGenerate();
        } catch (err) {
            caught = err;
        }
        assert.ok(caught);
        assert.strictEqual(caught.message, "Cannot reach http://localhost:20128/v1. Is 9router (or your local gateway) running?");
        assert.strictEqual(caught.message.includes("CORS"), false);
        assert.strictEqual(caught.message.includes("F12"), false);
    }],
    ["desktop bundle includes THIRD-PARTY-LICENSES.txt, LICENSE, NSIS licenseFile, and matching 0.3.0 versions", () => {
        const noticesPath = path.join(ROOT, "THIRD-PARTY-LICENSES.txt");
        assert.ok(fs.existsSync(noticesPath), "THIRD-PARTY-LICENSES.txt must exist at repo root");
        const notices = fs.readFileSync(noticesPath, "utf8");
        assert.strictEqual(notices.includes("Tailwind CSS"), false, "THIRD-PARTY-LICENSES.txt must not include Tailwind CSS");
        assert.strictEqual(notices.includes("Tailwind Labs"), false, "THIRD-PARTY-LICENSES.txt must not include Tailwind Labs copyright");
        assert.ok(notices.includes("Lucide"), "THIRD-PARTY-LICENSES.txt must include Lucide");
        assert.ok(notices.includes("Cole Bemis"), "THIRD-PARTY-LICENSES.txt must include Cole Bemis copyright");
        assert.ok(notices.includes("Newsreader"), "THIRD-PARTY-LICENSES.txt must include Newsreader");
        assert.ok(notices.includes("SIL OPEN FONT LICENSE Version 1.1"), "THIRD-PARTY-LICENSES.txt must include SIL OFL 1.1");

        const cratesPath = path.join(ROOT, "tests", "helpers", "desktop_crates.json");
        assert.ok(fs.existsSync(cratesPath), "tests/helpers/desktop_crates.json must exist");
        const crates = JSON.parse(fs.readFileSync(cratesPath, "utf8"));
        assert.ok(Array.isArray(crates) && crates.length > 0, "desktop_crates.json must be a non-empty array");

        const lockText = fs.readFileSync(path.join(ROOT, "src-tauri", "Cargo.lock"), "utf8");
        const lockNames = new Set(Array.from(lockText.matchAll(/^name = "([^"]+)"/gm), m => m[1]));
        for (const name of crates) {
            assert.ok(lockNames.has(name), `Crate ${name} in desktop_crates.json must exist in Cargo.lock`);
            const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            assert.match(notices, new RegExp(`^  - ${escaped} `, "m"), `THIRD-PARTY-LICENSES.txt must list ${name}`);
        }

        const conf = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "tauri.conf.json"), "utf8"));
        assert.strictEqual(conf.bundle.licenseFile, "../LICENSE");
        assert.deepStrictEqual(conf.bundle.resources, {
            "../LICENSE": "LICENSE",
            "../THIRD-PARTY-LICENSES.txt": "THIRD-PARTY-LICENSES.txt"
        });
        assert.ok(fs.existsSync(path.resolve(ROOT, "src-tauri", "../LICENSE")));
        assert.ok(fs.existsSync(path.resolve(ROOT, "src-tauri", "../THIRD-PARTY-LICENSES.txt")));

        assert.strictEqual(conf.version, "0.3.0");
        const cargoToml = fs.readFileSync(path.join(ROOT, "src-tauri", "Cargo.toml"), "utf8");
        assert.match(cargoToml, /^version = "0\.3\.0"$/m);
        const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
        assert.ok(readme.includes("Prompt-Architect_0.3.0_x64-setup.exe"), "README.md must reference Prompt-Architect_0.3.0_x64-setup.exe");
    }],
    ["tools/stage_desktop.js on real repo stages exact expected files including new index assets", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-real-stage-"));
        try {
            execFileSync(process.execPath, [path.join(ROOT, "tools", "stage_desktop.js"), ROOT, tmp], { encoding: "utf8" });
            const actual = [];
            function walkDist(dir) {
                for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                    const full = path.join(dir, entry.name);
                    if (entry.isDirectory()) walkDist(full);
                    else actual.push(path.relative(tmp, full).split(path.sep).join("/"));
                }
            }
            walkDist(tmp);
            actual.sort();
            const expected = [
                "LICENSE",
                "assets/app-icon.svg",
                "assets/hero-terrain.svg",
                "claude.html",
                "css/index.css",
                "css/themes/claude.css",
                "css/themes/gemini.css",
                "css/themes/gpt.css",
                "css/transitions.css",
                "css/ui.css",
                "gemini.html",
                "gpt.html",
                "index.html",
                "js/core/history.js",
                "js/core/net.js",
                "js/core/page.js",
                "js/core/parse.js",
                "js/core/providers.js",
                "js/core/providers-meta.js",
                "js/core/settings-store.js",
                "js/core/settings.js",
                "js/core/transitions.js",
                "js/core/ui.js",
                "js/pages/claude.js",
                "js/pages/gemini.js",
                "js/pages/gpt.js",
                "js/pages/index.js",
                "vendor/fonts/newsreader-latin-opsz-normal.woff2",
                "vendor/lucide-icons-1.79.0.js"
            ].sort();
            assert.deepStrictEqual(actual, expected);
            assert.strictEqual(actual.includes("vendor/tailwindcss-play-3.4.17.js"), false);
            assert.strictEqual(actual.includes("css/legacy-state.css"), false);
            assert.strictEqual(actual.includes("css/app.css"), false);
            assert.strictEqual(actual.some(f => f.startsWith("js/themes/")), false);
            assert.strictEqual(actual.some(f => f.startsWith("docs/")), false);
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
        }
    }],
    ["src-tauri/icons contains only bundle.icon files plus 128x128@2x.png and all exist", () => {
        const conf = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "tauri.conf.json"), "utf8"));
        const iconsDir = path.join(ROOT, "src-tauri", "icons");
        const expected = new Set([...conf.bundle.icon, "icons/128x128@2x.png"]);
        for (const relIcon of expected) {
            const full = path.join(ROOT, "src-tauri", relIcon);
            assert.ok(fs.existsSync(full) && fs.statSync(full).isFile(), `Missing icon: src-tauri/${relIcon}`);
        }
        const actual = [];
        (function walkIcons(dir) {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walkIcons(full);
                else actual.push("icons/" + path.relative(iconsDir, full).split(path.sep).join("/"));
            }
        })(iconsDir);
        assert.deepStrictEqual(actual.sort(), [...expected].sort());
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
