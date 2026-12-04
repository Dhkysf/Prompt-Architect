const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const commonCode = fs.readFileSync(path.join(__dirname, "..", "js", "common.js"), "utf8");

function makeElement(initialValue = "") {
    const listeners = {};
    const attributes = {};
    return {
        value: initialValue,
        type: "",
        disabled: false,
        textContent: "",
        placeholder: "",
        checked: false,
        classList: {
            _set: new Set(),
            add(...cls) { cls.forEach(c => this._set.add(c)); },
            remove(...cls) { cls.forEach(c => this._set.delete(c)); },
            toggle(c, force) {
                if (force === undefined) {
                    if (this._set.has(c)) this._set.delete(c);
                    else this._set.add(c);
                } else if (force) {
                    this._set.add(c);
                } else {
                    this._set.delete(c);
                }
            },
            contains(c) { return this._set.has(c); }
        },
        setAttribute(k, v) { attributes[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(attributes, k) ? attributes[k] : null; },
        addEventListener(evt, fn) {
            listeners[evt] = listeners[evt] || [];
            listeners[evt].push(fn);
        },
        dispatch(evt) {
            for (const fn of listeners[evt] || []) fn();
        }
    };
}

function createHarness({ config, saved = null } = {}) {
    const elements = {
        "pa-provider": makeElement("gemini"),
        "pa-api-key": Object.assign(makeElement(""), { type: "password" }),
        "pa-key-toggle": makeElement(""),
        "pa-key-toggle-icon": makeElement(""),
        "pa-model": makeElement(""),
        "pa-base-url-wrap": makeElement(""),
        "pa-base-url": makeElement(""),
        "pa-remember": makeElement(""),
        "pa-test-btn": Object.assign(makeElement(""), { textContent: "Test connection" }),
        "pa-forget-btn": makeElement(""),
        "pa-settings-hint": makeElement(""),
        "statusBanner": makeElement(""),
        "statusMessage": makeElement(""),
        "statusIcon": makeElement("")
    };

    const storage = {};
    if (saved !== null && saved !== undefined) {
        storage["pa_api_settings_v1"] = JSON.stringify(saved);
    }

    const recordedDelays = [];
    const fetchRequests = [];
    const activeTimeouts = new Map();
    let nextTimeoutId = 1;
    let nextResponder = async () => {
        throw new Error("Unexpected fetch call");
    };

    const windowStub = {};
    if (config !== undefined) {
        windowStub.PA_CONFIG = config;
    }
    windowStub.window = windowStub;

    const localStorageStub = {
        getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
        setItem: (k, v) => { storage[k] = String(v); },
        removeItem: (k) => { delete storage[k]; }
    };

    const context = vm.createContext({
        window: windowStub,
        document: {
            getElementById: (id) => elements[id] || null
        },
        localStorage: localStorageStub,
        URL,
        AbortController,
        TypeError,
        requestAnimationFrame: (fn) => { fn(); return 1; },
        cancelAnimationFrame: () => {},
        setTimeout: (fn, ms = 0) => {
            const id = nextTimeoutId++;
            if (ms >= 60000) {
                activeTimeouts.set(id, ms);
                return id;
            }
            assert.strictEqual(
                activeTimeouts.size,
                0,
                "60s AbortController timeout must be cleared before waiting to retry"
            );
            recordedDelays.push(ms);
            fn();
            return id;
        },
        clearTimeout: (id) => {
            activeTimeouts.delete(id);
        },
        fetch: async (url, options) => {
            fetchRequests.push({ url, options });
            return nextResponder(url, options, fetchRequests.length);
        }
    });

    vm.runInContext(commonCode, context, { filename: "js/common.js" });

    return {
        window: windowStub,
        elements,
        storage,
        localStorage: localStorageStub,
        recordedDelays,
        fetchRequests,
        setResponder(fn) { nextResponder = fn; },
        async runGenerate() {
            return await windowStub.PA.generateStructuredPrompt({
                systemPrompt: "s",
                userPrompt: "u",
                fieldNames: ["role", "task"],
                schemaName: "test_schema",
                themePrefix: "claude"
            });
        }
    };
}

function makeResponse({ ok = true, status = 200, headers = {}, jsonBody = null, jsonError = null }) {
    const normalized = {};
    for (const [k, v] of Object.entries(headers)) {
        normalized[k.toLowerCase()] = v;
    }
    return {
        ok,
        status,
        headers: {
            get(name) {
                const key = String(name || "").toLowerCase();
                return Object.prototype.hasOwnProperty.call(normalized, key) ? normalized[key] : null;
            }
        },
        async json() {
            if (jsonError) throw jsonError;
            return jsonBody;
        }
    };
}

function geminiOk() {
    return makeResponse({
        ok: true,
        status: 200,
        jsonBody: { candidates: [{ content: { parts: [{ text: '{"role":"R","task":"T"}' }] } }] }
    });
}

function openAiOk() {
    return makeResponse({
        ok: true,
        status: 200,
        jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
    });
}

module.exports = { makeElement, createHarness, makeResponse, geminiOk, openAiOk };
