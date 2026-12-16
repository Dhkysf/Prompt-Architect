const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.resolve(__dirname, "..", "..");
const PAGES = {
    claude: "claude.html",
    gemini: "gemini.html",
    gpt: "gpt.html"
};

const scriptCache = new Map();

function readPageScriptList(theme) {
    const file = PAGES[theme];
    assert.ok(file, `Unknown page theme: ${theme}`);
    const html = fs.readFileSync(path.join(ROOT, file), "utf8");
    const out = [];
    for (const m of html.matchAll(/<script\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
        const raw = m[1];
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
        const clean = raw.split(/[?#]/)[0];
        if (clean.startsWith("vendor/") || path.basename(clean).toLowerCase() === "config.js") continue;
        out.push(clean);
    }
    return out;
}

const scriptsByPage = Object.fromEntries(
    Object.keys(PAGES).map(theme => [theme, readPageScriptList(theme)])
);

function sharedScripts() {
    const lists = Object.values(scriptsByPage);
    assert.ok(lists.length > 0, "Expected at least one page");
    const sets = lists.map(list => new Set(list));
    const common = lists[0].filter(s => sets.every(set => set.has(s)));
    for (const list of lists.slice(1)) {
        const inPage = list.filter(s => common.includes(s));
        assert.deepStrictEqual(inPage, common, "Shared scripts must appear in the same order on all pages");
    }
    assert.ok(common.length > 0, "Expected at least one shared script");
    return common;
}

function pageScripts(theme) {
    assert.ok(Object.prototype.hasOwnProperty.call(scriptsByPage, theme), `Unknown page theme: ${theme}`);
    const shared = new Set(sharedScripts());
    return scriptsByPage[theme].filter(s => !shared.has(s));
}

function loadScripts(context, relPaths) {
    for (const rel of relPaths) {
        let code = scriptCache.get(rel);
        if (code === undefined) {
            code = fs.readFileSync(path.join(ROOT, rel), "utf8");
            scriptCache.set(rel, code);
        }
        vm.runInContext(code, context, { filename: rel });
    }
}

function makeElement(initialValue = "", tagName = "") {
    const listeners = {};
    const attributes = {};
    return {
        tagName: String(tagName || "").toUpperCase(),
        value: initialValue,
        type: "",
        disabled: false,
        hidden: false,
        textContent: "",
        placeholder: "",
        checked: false,
        children: [],
        parentNode: null,
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            return child;
        },
        insertBefore(child, ref) {
            child.parentNode = this;
            const idx = ref ? this.children.indexOf(ref) : -1;
            if (idx === -1) this.children.push(child);
            else this.children.splice(idx, 0, child);
            return child;
        },
        querySelector(sel) {
            const m = String(sel || "").match(/^option\[value=["']([^"']+)["']\]$/);
            if (!m) return null;
            return this.children.find(c => c.tagName === "OPTION" && c.value === m[1]) || null;
        },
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
        removeAttribute(k) { delete attributes[k]; },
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
    const providerSelect = makeElement("gemini", "select");
    for (const [val, label] of [
        ["gemini", "Gemini"],
        ["openai", "OpenAI"],
        ["anthropic", "Anthropic (Claude)"],
        ["openrouter", "OpenRouter"],
        ["groq", "Groq"],
        ["deepseek", "DeepSeek"],
        ["mistral", "Mistral"],
        ["together", "Together AI"],
        ["cerebras", "Cerebras"],
        ["custom", "OpenAI-compatible (custom)"]
    ]) {
        const opt = makeElement(val, "option");
        opt.textContent = label;
        providerSelect.appendChild(opt);
    }

    const elements = {
        "pa-provider": providerSelect,
        "pa-api-key": Object.assign(makeElement(""), { type: "password" }),
        "pa-key-toggle": makeElement(""),
        "pa-key-toggle-icon": makeElement(""),
        "pa-model": makeElement(""),
        "pa-base-url-wrap": makeElement(""),
        "pa-base-url": makeElement(""),
        "pa-key-header": makeElement("x-api-key"),
        "pa-remember": makeElement(""),
        "pa-remember-label": Object.assign(makeElement(""), { textContent: "Remember on this browser" }),
        "pa-test-btn": Object.assign(makeElement(""), { textContent: "Test connection" }),
        "pa-forget-btn": makeElement(""),
        "pa-key-link": makeElement(""),
        "pa-settings-hint": makeElement(""),
        "pa-settings-summary": makeElement(""),
        "statusBanner": Object.assign(makeElement(""), { hidden: true }),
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
            getElementById: (id) => elements[id] || null,
            createElement: (tag) => makeElement("", tag)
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

    loadScripts(context, sharedScripts());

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

function anthropicOk() {
    return makeResponse({
        ok: true,
        status: 200,
        jsonBody: { content: [{ type: "tool_use", name: "test_schema", input: { role: "R", task: "T" } }] }
    });
}

module.exports = { ROOT, PAGES, sharedScripts, pageScripts, loadScripts, makeElement, createHarness, makeResponse, geminiOk, openAiOk, anthropicOk };
