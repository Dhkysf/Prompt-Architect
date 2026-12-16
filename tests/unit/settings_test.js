const assert = require("assert");
const { createHarness, geminiOk, openAiOk } = require("../helpers/harness");

const STORAGE_KEY = "pa_api_settings_v1";
const observedMessages = [];
const usedKeys = [
    "cfg-k", "saved-k", "ui-k",
    "gk-default-model", "gk-prio", "ok-prio",
    "gk-isolated-cfg", "gk-isolated-saved",
    "rem-key", "cfg-kept-key", "saved-forgotten-key",
    "or-net-err-key", "blocked-k1", "blocked-k2", "blocked-k3"
];

function recordBanner(h) {
    if (h.elements.statusMessage.textContent) {
        observedMessages.push(h.elements.statusMessage.textContent);
    }
}

async function runAndRecordError(h) {
    try {
        await h.runGenerate();
        assert.fail("Expected generateStructuredPrompt to reject");
    } catch (err) {
        observedMessages.push(err.message);
        return err;
    }
}

const cases = [
    ["missing config.js + empty storage -> gemini selected, add-key banner, 0 calls", async () => {
        const h = createHarness({ config: undefined });
        h.window.PA.initApiSettings("claude");
        assert.strictEqual(h.elements["pa-provider"].value, "gemini");
        const res = await h.runGenerate();
        recordBanner(h);
        assert.strictEqual(res, null);
        assert.strictEqual(h.fetchRequests.length, 0);
        assert.match(h.elements.statusMessage.textContent, /Add your API key/);
    }],
    ["old config.js with only provider and customModel -> default localhost base URL", async () => {
        const h = createHarness({ config: { provider: "custom", customModel: "m" } });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => openAiOk());
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.strictEqual(h.fetchRequests[0].url, "http://localhost:20128/v1/chat/completions");
        assert.strictEqual(JSON.parse(h.fetchRequests[0].options.body).model, "m");
    }],
    ["key priority on Gemini (UI > saved > config, whitespace counts as empty)", async () => {
        const hSaved = createHarness({
            config: { provider: "gemini", geminiApiKey: "cfg-k" },
            saved: { geminiApiKey: "saved-k" }
        });
        hSaved.window.PA.initApiSettings("claude");
        hSaved.setResponder(async () => geminiOk());
        await hSaved.runGenerate();
        assert.strictEqual(hSaved.fetchRequests[0].options.headers["x-goog-api-key"], "saved-k");

        const h = createHarness({ config: { provider: "gemini", geminiApiKey: "cfg-k" } });
        h.window.PA.initApiSettings("claude");
        h.storage[STORAGE_KEY] = JSON.stringify({ geminiApiKey: "saved-k" });
        h.setResponder(async () => geminiOk());

        h.elements["pa-api-key"].value = "ui-k";
        h.elements["pa-api-key"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[0].options.headers["x-goog-api-key"], "ui-k");

        h.elements["pa-api-key"].value = "";
        h.elements["pa-api-key"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[1].options.headers["x-goog-api-key"], "saved-k");

        h.elements["pa-api-key"].value = "   ";
        h.elements["pa-api-key"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[2].options.headers["x-goog-api-key"], "saved-k");

        delete h.storage[STORAGE_KEY];
        h.elements["pa-api-key"].value = "";
        h.elements["pa-api-key"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[3].options.headers["x-goog-api-key"], "cfg-k");

        h.elements["pa-api-key"].value = "   ";
        h.elements["pa-api-key"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[4].options.headers["x-goog-api-key"], "cfg-k");
    }],
    ["model priority on OpenRouter (UI > saved > config) and Gemini default model", async () => {
        const h = createHarness({
            config: { provider: "openrouter", openrouterApiKey: "ok-prio", openrouterModel: "cfg-m" }
        });
        h.window.PA.initApiSettings("claude");
        h.storage[STORAGE_KEY] = JSON.stringify({ openrouterModel: "saved-m" });
        h.setResponder(async () => openAiOk());

        h.elements["pa-model"].value = "ui-m";
        h.elements["pa-model"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(JSON.parse(h.fetchRequests[0].options.body).model, "ui-m");

        h.elements["pa-model"].value = "";
        h.elements["pa-model"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(JSON.parse(h.fetchRequests[1].options.body).model, "saved-m");

        h.elements["pa-model"].value = "   ";
        h.elements["pa-model"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(JSON.parse(h.fetchRequests[2].options.body).model, "saved-m");

        delete h.storage[STORAGE_KEY];
        await h.runGenerate();
        assert.strictEqual(JSON.parse(h.fetchRequests[3].options.body).model, "cfg-m");

        const hDef = createHarness({
            config: { provider: "gemini", geminiApiKey: "gk-default-model", geminiModel: "" }
        });
        hDef.window.PA.initApiSettings("claude");
        hDef.setResponder(async () => geminiOk());
        await hDef.runGenerate();
        assert.ok(hDef.fetchRequests[0].url.includes("gemini-3-flash-preview"));
    }],
    ["base URL priority + trailing slashes stripped", async () => {
        const h = createHarness({
            config: { provider: "custom", customBaseUrl: "http://localhost:1111/v1", customModel: "m" }
        });
        h.window.PA.initApiSettings("claude");
        h.storage[STORAGE_KEY] = JSON.stringify({ customBaseUrl: "http://localhost:2222/v1" });
        h.setResponder(async () => openAiOk());

        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[0].url, "http://localhost:2222/v1/chat/completions");

        h.elements["pa-base-url"].value = "http://127.0.0.1:20128/v1///";
        h.elements["pa-base-url"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[1].url, "http://127.0.0.1:20128/v1/chat/completions");

        h.elements["pa-base-url"].value = "";
        h.elements["pa-base-url"].dispatch("input");
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[2].url, "http://localhost:2222/v1/chat/completions");

        delete h.storage[STORAGE_KEY];
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[3].url, "http://localhost:1111/v1/chat/completions");
    }],
    ["provider priority (UI > saved > config)", async () => {
        const h = createHarness({
            config: {
                provider: "openrouter",
                geminiApiKey: "gk-prio",
                openrouterApiKey: "ok-prio",
                openrouterModel: "om",
                customModel: "cm"
            },
            saved: { provider: "custom" }
        });
        h.window.PA.initApiSettings("claude");
        assert.strictEqual(h.elements["pa-provider"].value, "custom");

        h.setResponder(async (url) => (url.includes("generativelanguage.googleapis.com") ? geminiOk() : openAiOk()));
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[0].url, "http://localhost:20128/v1/chat/completions");

        h.elements["pa-provider"].value = "gemini";
        h.elements["pa-provider"].dispatch("change");
        await h.runGenerate();
        assert.match(h.fetchRequests[1].url, /^https:\/\/generativelanguage\.googleapis\.com\//);
        assert.strictEqual(h.fetchRequests[1].options.headers["x-goog-api-key"], "gk-prio");
    }],
    ["key isolation: OpenRouter never uses geminiApiKey", async () => {
        const h = createHarness({
            config: { provider: "openrouter", geminiApiKey: "gk-isolated-cfg", openrouterModel: "om" },
            saved: { geminiApiKey: "gk-isolated-saved" }
        });
        h.window.PA.initApiSettings("claude");
        const res = await h.runGenerate();
        recordBanner(h);
        assert.strictEqual(res, null);
        assert.strictEqual(h.fetchRequests.length, 0);
        assert.match(h.elements.statusMessage.textContent, /Add your API key/);
    }],
    ["custom provider with empty key sends no Authorization header", async () => {
        const h = createHarness({
            config: { provider: "custom", customModel: "m", customApiKey: "" }
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => openAiOk());
        await h.runGenerate();
        const headerKeys = Object.keys(h.fetchRequests[0].options.headers).map(k => k.toLowerCase());
        assert.strictEqual(headerKeys.includes("authorization"), false);
    }],
    ["Remember toggle controls pa_api_settings_v1 persistence", async () => {
        const h = createHarness({ config: { provider: "gemini" } });
        h.window.PA.initApiSettings("claude");
        assert.strictEqual(h.elements["pa-remember"].checked, false);

        h.elements["pa-api-key"].value = "rem-key";
        h.elements["pa-api-key"].dispatch("input");
        assert.strictEqual(h.storage[STORAGE_KEY], undefined);

        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");
        h.elements["pa-model"].value = "rem-model";
        h.elements["pa-model"].dispatch("input");
        h.elements["pa-provider"].value = "openrouter";
        h.elements["pa-provider"].dispatch("change");

        const saved = JSON.parse(h.storage[STORAGE_KEY]);
        assert.strictEqual(saved.geminiApiKey, "rem-key");
        assert.strictEqual(saved.geminiModel, "rem-model");
        assert.strictEqual(saved.provider, "openrouter");
        assert.strictEqual(h.elements.statusMessage.textContent, "");

        h.elements["pa-remember"].checked = false;
        h.elements["pa-remember"].dispatch("change");
        assert.strictEqual(h.storage[STORAGE_KEY], undefined);
    }],
    ["Remember with blocked storage -> unticked, warned once, typed key still used", async () => {
        const h = createHarness({ config: { provider: "gemini" } });
        h.window.PA.initApiSettings("claude");
        h.localStorage.setItem = () => { throw new Error("QuotaExceededError"); };

        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");
        assert.strictEqual(h.elements["pa-remember"].checked, false);
        assert.strictEqual(h.elements.statusMessage.textContent, "This browser blocked saving. Your key is kept for this tab only.");
        recordBanner(h);

        h.window.PA.hideStatus();
        for (const k of ["blocked-k1", "blocked-k2", "blocked-k3"]) {
            h.elements["pa-api-key"].value = k;
            h.elements["pa-api-key"].dispatch("input");
        }
        assert.strictEqual(h.elements.statusBanner.hidden, true);
        assert.strictEqual(h.elements.statusMessage.textContent, "This browser blocked saving. Your key is kept for this tab only.");
        assert.strictEqual(h.elements["pa-remember"].checked, false);
        assert.strictEqual(h.storage[STORAGE_KEY], undefined);

        h.setResponder(async () => geminiOk());
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[0].options.headers["x-goog-api-key"], "blocked-k3");

        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");
        assert.strictEqual(h.elements["pa-remember"].checked, false);
        assert.strictEqual(h.elements.statusBanner.hidden, false);
    }],
    ["Forget key keeps config.js key (by design)", async () => {
        const h = createHarness({
            config: { provider: "gemini", geminiApiKey: "cfg-kept-key" },
            saved: { geminiApiKey: "saved-forgotten-key" }
        });
        h.window.PA.initApiSettings("claude");
        h.elements["pa-forget-btn"].dispatch("click");
        recordBanner(h);

        assert.strictEqual(h.storage[STORAGE_KEY], undefined);
        assert.strictEqual(h.elements["pa-api-key"].value, "");
        assert.strictEqual(h.elements["pa-remember"].checked, false);
        assert.strictEqual(h.elements.statusBanner.hidden, false);
        assert.strictEqual(h.elements.statusMessage.textContent, "Saved API key removed from this browser.");

        h.setResponder(async () => geminiOk());
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[0].options.headers["x-goog-api-key"], "cfg-kept-key");
    }],
    ["localhost TypeError -> 1 call + Cannot reach; OpenRouter TypeError -> retried with backoff", async () => {
        for (const baseUrl of ["http://localhost:20128/v1", "http://127.0.0.1:20128/v1", "http://[::1]:20128/v1"]) {
            const h = createHarness({
                config: { provider: "custom", customBaseUrl: baseUrl, customModel: "m" }
            });
            h.window.PA.initApiSettings("claude");
            h.setResponder(async () => { throw new TypeError("Failed to fetch"); });
            const err = await runAndRecordError(h);
            assert.match(err.message, /Cannot reach .*Is 9router running\?/);
            assert.strictEqual(h.fetchRequests.length, 1);
            assert.deepEqual(h.recordedDelays, []);
        }

        const hOr = createHarness({
            config: { provider: "openrouter", openrouterApiKey: "or-net-err-key", openrouterModel: "m" }
        });
        hOr.window.PA.initApiSettings("claude");
        hOr.setResponder(async () => { throw new TypeError("Failed to fetch"); });
        const errOr = await runAndRecordError(hOr);
        assert.strictEqual(errOr.message.includes("Cannot reach"), false);
        assert.strictEqual(hOr.fetchRequests.length, 4);
        assert.deepEqual(hOr.recordedDelays, [1000, 2000, 4000]);
    }],
    ["eye toggle flips input type and aria attributes, resets on provider change", async () => {
        const h = createHarness({ config: { provider: "gemini" } });
        h.window.PA.initApiSettings("claude");

        const keyEl = h.elements["pa-api-key"];
        const toggleBtn = h.elements["pa-key-toggle"];

        assert.strictEqual(keyEl.type, "password");
        assert.strictEqual(toggleBtn.getAttribute("aria-pressed"), "false");
        assert.strictEqual(toggleBtn.getAttribute("aria-label"), "Show API key");

        toggleBtn.dispatch("click");
        assert.strictEqual(keyEl.type, "text");
        assert.strictEqual(toggleBtn.getAttribute("aria-pressed"), "true");
        assert.strictEqual(toggleBtn.getAttribute("aria-label"), "Hide API key");

        h.elements["pa-provider"].value = "openrouter";
        h.elements["pa-provider"].dispatch("change");
        assert.strictEqual(keyEl.type, "password");
        assert.strictEqual(toggleBtn.getAttribute("aria-pressed"), "false");
        assert.strictEqual(toggleBtn.getAttribute("aria-label"), "Show API key");
    }],
    ["API key never appears in any banner or error message", async () => {
        assert.ok(observedMessages.length > 0);
        for (const msg of observedMessages) {
            for (const key of usedKeys) {
                assert.strictEqual(msg.includes(key), false, `Key leaked in message: ${msg}`);
            }
        }
    }],
    ["customKeyHeader: default x-api-key, old config without field, Remember saves, Forget clears", async () => {
        const hDef = createHarness({ config: { provider: "custom", customModel: "m" } });
        hDef.window.PA.initApiSettings("claude");
        assert.strictEqual(hDef.elements["pa-key-header"].value, "x-api-key");
        assert.strictEqual(hDef.window.PA._.getActiveSettings().customKeyHeader, "x-api-key");

        const hOld = createHarness({ config: { provider: "custom", customBaseUrl: "http://localhost:20128/v1", customModel: "m" } });
        hOld.window.PA.initApiSettings("claude");
        assert.strictEqual(hOld.elements["pa-key-header"].value, "x-api-key");
        assert.strictEqual(hOld.window.PA._.getActiveSettings().customKeyHeader, "x-api-key");

        hOld.elements["pa-remember"].checked = true;
        hOld.elements["pa-remember"].dispatch("change");
        hOld.elements["pa-key-header"].value = "authorization";
        hOld.elements["pa-key-header"].dispatch("change");
        const saved = JSON.parse(hOld.storage[STORAGE_KEY]);
        assert.strictEqual(saved.customKeyHeader, "authorization");
        assert.strictEqual(hOld.window.PA._.getActiveSettings().customKeyHeader, "authorization");

        hOld.elements["pa-forget-btn"].dispatch("click");
        assert.strictEqual(hOld.storage[STORAGE_KEY], undefined);
        const hAfterForget = createHarness({ config: { provider: "custom", customModel: "m" } });
        hAfterForget.window.PA.initApiSettings("claude");
        assert.strictEqual(hAfterForget.elements["pa-key-header"].value, "x-api-key");
    }],
    ["all providers: UI > saved > config priority, placeholder, key link, and base-url visibility", () => {
        const hMeta = createHarness();
        const metas = Object.values(hMeta.window.PA._.PROVIDER_META);
        assert.strictEqual(metas.length, 12);
        const webMetas = metas.filter(m => !m.desktopOnly);

        for (const meta of webMetas) {
            const kf = `${meta.id}ApiKey`;
            const mf = `${meta.id}Model`;
            const cfg = { provider: meta.id, [kf]: `cfg-${meta.id}`, [mf]: `cfg-m-${meta.id}` };
            const saved = { [kf]: `sav-${meta.id}`, [mf]: `sav-m-${meta.id}` };
            const h = createHarness({ config: cfg, saved });
            h.window.PA.initApiSettings("claude");

            assert.strictEqual(h.elements["pa-provider"].value, meta.id);
            assert.strictEqual(h.elements["pa-model"].placeholder, meta.modelPlaceholder);
            assert.strictEqual(h.elements["pa-base-url-wrap"].hidden, meta.id !== "custom");
            assert.strictEqual(h.elements["pa-key-link"].hidden, !meta.keyUrl);
            if (meta.keyUrl) {
                assert.strictEqual(h.elements["pa-key-link"].getAttribute("href"), meta.keyUrl);
            }

            assert.strictEqual(h.window.PA._.getActiveSettings().apiKey, `sav-${meta.id}`);
            assert.strictEqual(h.window.PA._.getActiveSettings().model, `sav-m-${meta.id}`);

            h.elements["pa-api-key"].value = `ui-${meta.id}`;
            h.elements["pa-api-key"].dispatch("input");
            h.elements["pa-model"].value = `ui-m-${meta.id}`;
            h.elements["pa-model"].dispatch("input");
            assert.strictEqual(h.window.PA._.getActiveSettings().apiKey, `ui-${meta.id}`);
            assert.strictEqual(h.window.PA._.getActiveSettings().model, `ui-m-${meta.id}`);

            delete h.storage[STORAGE_KEY];
            h.elements["pa-api-key"].value = "";
            h.elements["pa-api-key"].dispatch("input");
            h.elements["pa-model"].value = "";
            h.elements["pa-model"].dispatch("input");
            assert.strictEqual(h.window.PA._.getActiveSettings().apiKey, `cfg-${meta.id}`);
            assert.strictEqual(h.window.PA._.getActiveSettings().model, `cfg-m-${meta.id}`);
        }
    }],
    ["Remember and Forget cover all providers; old Gemini-only config.js still works", async () => {
        const h = createHarness({ config: { provider: "gemini", geminiApiKey: "old-gem-only" } });
        h.window.PA.initApiSettings("claude");
        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");

        const metas = Object.values(h.window.PA._.PROVIDER_META).filter(m => !m.desktopOnly);
        for (const meta of metas) {
            h.elements["pa-provider"].value = meta.id;
            h.elements["pa-provider"].dispatch("change");
            h.elements["pa-api-key"].value = `rem-k-${meta.id}`;
            h.elements["pa-api-key"].dispatch("input");
            h.elements["pa-model"].value = `rem-m-${meta.id}`;
            h.elements["pa-model"].dispatch("input");
        }

        const saved = JSON.parse(h.storage[STORAGE_KEY]);
        for (const meta of metas) {
            assert.strictEqual(saved[`${meta.id}ApiKey`], `rem-k-${meta.id}`);
            assert.strictEqual(saved[`${meta.id}Model`], `rem-m-${meta.id}`);
        }

        h.elements["pa-forget-btn"].dispatch("click");
        assert.strictEqual(h.storage[STORAGE_KEY], undefined);
        assert.strictEqual(h.elements["pa-remember"].checked, false);

        h.elements["pa-provider"].value = "gemini";
        h.elements["pa-provider"].dispatch("change");
        h.setResponder(async () => geminiOk());
        await h.runGenerate();
        assert.strictEqual(h.fetchRequests[0].options.headers["x-goog-api-key"], "old-gem-only");
    }],
    ["malformed localStorage settings never throw in initApiSettings or getActiveSettings", () => {
        const malformed = [
            "null",
            "[]",
            "123",
            "\"x\"",
            '{"geminiApiKey":123}',
            '{"geminiModel":{}}',
            '{"customBaseUrl":42}',
            '{"provider":5}'
        ];
        for (const raw of malformed) {
            const h = createHarness({ config: undefined });
            h.storage[STORAGE_KEY] = raw;
            h.window.PA.initApiSettings("claude");
            const s = h.window.PA._.getActiveSettings();
            assert.strictEqual(s.provider, "gemini");
            assert.strictEqual(s.apiKey, "");
            assert.strictEqual(s.model, "gemini-3-flash-preview");
            assert.strictEqual(s.baseUrl, "http://localhost:20128/v1");
        }

        const hMixed = createHarness({ config: undefined });
        hMixed.storage[STORAGE_KEY] = '{"provider":5,"geminiModel":"valid-m","unknownField":"x"}';
        hMixed.window.PA.initApiSettings("claude");
        const sMixed = hMixed.window.PA._.getActiveSettings();
        assert.strictEqual(sMixed.provider, "gemini");
        assert.strictEqual(sMixed.model, "valid-m");
    }],
    ["web copy unchanged: Remember label, key placeholder, and missing key/model banners keep browser/config.js wording", async () => {
        const h = createHarness({
            config: { provider: "gemini", geminiApiKey: "", openaiApiKey: "k-openai", openaiModel: "" }
        });
        h.window.PA.initApiSettings("claude");

        assert.strictEqual(h.elements["pa-remember-label"].textContent, "Remember on this browser");
        assert.strictEqual(h.elements["pa-api-key"].placeholder, "Paste API key (or set in config.js)");

        await h.runGenerate();
        assert.strictEqual(h.elements.statusMessage.textContent, "Add your API key in API settings or config.js");

        h.elements["pa-provider"].value = "openai";
        h.elements["pa-provider"].dispatch("change");
        await h.runGenerate();
        assert.strictEqual(h.elements.statusMessage.textContent, "Please enter a model name in API settings or config.js.");

        h.elements["pa-provider"].value = "custom";
        h.elements["pa-provider"].dispatch("change");
        await h.runGenerate();
        assert.strictEqual(h.elements.statusMessage.textContent, "Please enter a model name in API settings or config.js.");
    }],
    ["web hides desktopOnly providers (xai, fireworks) and falls back to gemini with info banner", async () => {
        for (const [id, label] of [["xai", "xAI (Grok)"], ["fireworks", "Fireworks AI"]]) {
            const hCfg = createHarness({ config: { provider: id, [`${id}ApiKey`]: "k", [`${id}Model`]: "m" } });
            hCfg.window.PA.initApiSettings("claude");
            const optValues = hCfg.elements["pa-provider"].children.map(o => o.value);
            assert.strictEqual(optValues.includes(id), false, `web must not render ${id} option`);
            assert.strictEqual(hCfg.elements["pa-provider"].value, "gemini");
            assert.strictEqual(hCfg.elements.statusBanner.hidden, false);
            assert.strictEqual(hCfg.elements.statusBanner.getAttribute("data-tone"), "info");
            assert.ok(hCfg.elements.statusMessage.textContent.includes(label));
            assert.match(hCfg.elements.statusMessage.textContent, /desktop app only/i);
            assert.match(hCfg.elements.statusMessage.textContent, /CORS/i);

            const res = await hCfg.runGenerate();
            assert.strictEqual(res, null);
            assert.strictEqual(hCfg.fetchRequests.length, 0);

            const hSaved = createHarness({ saved: { provider: id } });
            hSaved.window.PA.initApiSettings("claude");
            assert.strictEqual(hSaved.elements["pa-provider"].value, "gemini");
            assert.strictEqual(hSaved.elements.statusBanner.getAttribute("data-tone"), "info");
            assert.ok(hSaved.elements.statusMessage.textContent.includes(label));
        }
    }],
    ["desktop shows xai and fireworks before custom and stores keys in keyring under provider id", async () => {
        const keyring = {};
        const calls = [];
        const h = createHarness({ config: { provider: "xai" } });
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
                    return null;
                }
            }
        };

        h.window.PA.initApiSettings("claude");
        await h.window.PA._.waitForSettingsReady();

        const optValues = h.elements["pa-provider"].children.map(o => o.value);
        assert.ok(optValues.includes("xai"));
        assert.ok(optValues.includes("fireworks"));
        assert.ok(optValues.indexOf("xai") < optValues.indexOf("custom"));
        assert.ok(optValues.indexOf("fireworks") < optValues.indexOf("custom"));
        assert.strictEqual(h.elements["pa-provider"].value, "xai");
        assert.strictEqual(h.elements["pa-key-link"].getAttribute("href"), "https://console.x.ai");
        assert.strictEqual(h.elements["pa-model"].placeholder, "e.g. grok-4.7");

        h.elements["pa-remember"].checked = true;
        h.elements["pa-remember"].dispatch("change");
        h.elements["pa-api-key"].value = "xai-desktop-test-key";
        h.elements["pa-api-key"].dispatch("input");
        h.elements["pa-provider"].value = "fireworks";
        h.elements["pa-provider"].dispatch("change");
        assert.strictEqual(h.elements["pa-key-link"].getAttribute("href"), "https://app.fireworks.ai/settings/users/api-keys");
        assert.strictEqual(h.elements["pa-model"].placeholder, "e.g. accounts/fireworks/models/kimi-k2p5");
        h.elements["pa-api-key"].value = "fw_desktop_test_key";
        h.elements["pa-api-key"].dispatch("input");
        await h.window.PA._.waitForSettingsReady();

        assert.strictEqual(keyring.xai, "xai-desktop-test-key");
        assert.strictEqual(keyring.fireworks, "fw_desktop_test_key");
        assert.ok(calls.some(c => c.cmd === "secrets_load" && c.args.ids.includes("xai") && c.args.ids.includes("fireworks")));

        h.elements["pa-forget-btn"].dispatch("click");
        await h.window.PA._.waitForSettingsReady();
        assert.ok(calls.some(c => c.cmd === "secret_delete" && c.args.id === "xai"));
        assert.ok(calls.some(c => c.cmd === "secret_delete" && c.args.id === "fireworks"));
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
