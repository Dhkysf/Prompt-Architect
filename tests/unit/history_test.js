const vm = require("vm");
const assert = require("assert");
const { sharedScripts, pageScripts, loadScripts } = require("../helpers/harness");

function makeNode(tagName, initialValue = "", initialClasses = "") {
    const listeners = {};
    const attributes = {};
    const classSet = new Set(initialClasses.split(/\s+/).filter(Boolean));
    const node = {
        tagName: String(tagName).toUpperCase(),
        value: initialValue,
        type: "",
        textContent: "",
        placeholder: "",
        checked: false,
        disabled: false,
        hidden: false,
        focused: false,
        dataset: {},
        children: [],
        parentNode: null,
        get firstChild() {
            return this.children.length > 0 ? this.children[0] : null;
        },
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            return child;
        },
        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx !== -1) {
                this.children.splice(idx, 1);
                child.parentNode = null;
            }
            return child;
        },
        classList: {
            _set: classSet,
            add(...cls) { cls.forEach(c => classSet.add(c)); },
            remove(...cls) { cls.forEach(c => classSet.delete(c)); },
            toggle(c, force) {
                if (force === undefined) {
                    if (classSet.has(c)) classSet.delete(c);
                    else classSet.add(c);
                } else if (force) {
                    classSet.add(c);
                } else {
                    classSet.delete(c);
                }
            },
            contains(c) { return classSet.has(c); }
        },
        get className() {
            return Array.from(classSet).join(" ");
        },
        set className(val) {
            classSet.clear();
            String(val || "").split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
        },
        setAttribute(k, v) { attributes[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(attributes, k) ? attributes[k] : null; },
        removeAttribute(k) { delete attributes[k]; },
        focus() { this.focused = true; },
        addEventListener(evt, fn) {
            listeners[evt] = listeners[evt] || [];
            listeners[evt].push(fn);
        },
        dispatch(evt, eventObj = {}) {
            for (const fn of listeners[evt] || []) fn(eventObj);
        }
    };
    Object.defineProperty(node, "innerHTML", {
        get() { return ""; },
        set() { throw new Error("innerHTML must never be used"); }
    });
    return node;
}

function walkNodes(node, out = []) {
    out.push(node);
    for (const child of node.children) {
        walkNodes(child, out);
    }
    return out;
}

function createHistoryHarness(pageName = "claude", { config, saved = null, initialHistoryRaw = null } = {}) {
    const btnLabels = {
        claude: "Architect Claude Prompt",
        gemini: "Architect Gemini Prompt",
        gpt: "Architect GPT-5.1 Prompt"
    };
    const elements = {
        "pa-provider": makeNode("select", "gemini"),
        "pa-api-key": Object.assign(makeNode("input", ""), { type: "password" }),
        "pa-key-toggle": makeNode("button"),
        "pa-key-toggle-icon": makeNode("i"),
        "pa-model": makeNode("input", ""),
        "pa-base-url-wrap": makeNode("div"),
        "pa-base-url": makeNode("input", ""),
        "pa-remember": makeNode("input"),
        "pa-forget-btn": makeNode("button"),
        "pa-settings-hint": makeNode("span"),
        "statusBanner": Object.assign(makeNode("div"), { hidden: true }),
        "statusMessage": makeNode("span"),
        "statusIcon": makeNode("i"),
        "compiledOutput": makeNode("pre"),
        "charCountLabel": makeNode("span"),
        "simplePromptInput": makeNode("textarea", ""),
        "generateBtn": makeNode("button"),
        "generateBtnText": makeNode("span", btnLabels[pageName]),
        "pa-history-list": makeNode("ul"),
        "pa-history-count": makeNode("span", "0 saved"),
        "pa-history-empty": makeNode("p"),
        "pa-history-clear-btn": Object.assign(makeNode("button"), { disabled: true })
    };

    if (pageName === "claude") {
        Object.assign(elements, {
            "field-role": makeNode("textarea", ""),
            "field-task": makeNode("textarea", ""),
            "field-context": makeNode("textarea", ""),
            "field-reasoning": makeNode("textarea", ""),
            "field-stop": makeNode("textarea", ""),
            "field-output": makeNode("textarea", ""),
            "formatCleanBtn": makeNode("button", "", "text-xs px-2.5 py-1 rounded-md bg-claude-surfaceHover text-claude-text font-medium transition"),
            "formatXmlBtn": makeNode("button", "", "text-xs px-2.5 py-1 rounded-md text-claude-muted hover:text-claude-text transition")
        });
    } else if (pageName === "gemini") {
        Object.assign(elements, {
            "field-role": makeNode("textarea", ""),
            "field-constraints": makeNode("textarea", ""),
            "field-output": makeNode("textarea", ""),
            "field-context": makeNode("textarea", ""),
            "field-task": makeNode("textarea", ""),
            "field-final": makeNode("textarea", ""),
            "formatXmlBtn": makeNode("button", "", "text-xs px-2.5 py-1 rounded-md bg-gemini-surfaceHover text-gemini-text font-medium transition cursor-pointer"),
            "formatMdBtn": makeNode("button", "", "text-xs px-2.5 py-1 rounded-md text-gemini-muted hover:text-gemini-text transition cursor-pointer")
        });
    } else {
        Object.assign(elements, {
            "field-role": makeNode("textarea", ""),
            "field-objective": makeNode("textarea", ""),
            "field-scope": makeNode("textarea", ""),
            "field-tone": makeNode("textarea", ""),
            "field-structure": makeNode("textarea", ""),
            "field-tools": makeNode("textarea", ""),
            "field-verbosity": makeNode("textarea", ""),
            "field-closing": makeNode("textarea", ""),
            "formatCleanBtn": makeNode("button", "", "text-xs px-2.5 py-1 rounded-md bg-gpt-surfaceHover text-gpt-text font-medium transition cursor-pointer"),
            "formatMdBtn": makeNode("button", "", "text-xs px-2.5 py-1 rounded-md text-gpt-muted hover:text-gpt-text transition cursor-pointer")
        });
    }

    const storage = {};
    if (saved !== null && saved !== undefined) {
        storage["pa_api_settings_v1"] = JSON.stringify(saved);
    }
    if (initialHistoryRaw !== null && initialHistoryRaw !== undefined) {
        storage[`pa_history_v1_${pageName}`] = initialHistoryRaw;
    }

    const domListeners = [];
    const localStorageStub = {
        getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
        setItem: (k, v) => { storage[k] = String(v); },
        removeItem: (k) => { delete storage[k]; }
    };

    const context = {
        document: {
            getElementById: (id) => elements[id] || null,
            createElement: (tag) => makeNode(tag)
        },
        localStorage: localStorageStub,
        AbortController,
        TypeError,
        console: { error: () => {}, log: () => {} },
        requestAnimationFrame: (fn) => { fn(); return 1; },
        cancelAnimationFrame: () => {},
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {},
        addEventListener(evt, fn) {
            if (evt === "DOMContentLoaded") domListeners.push(fn);
        }
    };
    if (config !== undefined) {
        context.PA_CONFIG = config;
    }
    context.window = context;
    vm.createContext(context);

    loadScripts(context, [...sharedScripts(), ...pageScripts(pageName)]);

    return {
        window: context,
        elements,
        storage,
        localStorage: localStorageStub,
        historyKey: `pa_history_v1_${pageName}`,
        triggerDomReady() {
            for (const fn of domListeners) fn();
        }
    };
}

function makeClaudeResult(label) {
    return {
        role: `Role ${label}`,
        task: `Task ${label}`,
        context: `Context ${label}`,
        reasoning: `Reasoning ${label}`,
        stopConditions: `Stop ${label}`,
        output: `Output ${label}`
    };
}

const cases = [
    ["max 10 entries, newest first, and per-theme storage keys", async () => {
        const hc = createHistoryHarness("claude");
        hc.triggerDomReady();

        for (let i = 1; i <= 12; i++) {
            hc.elements.simplePromptInput.value = `Idea ${i}`;
            hc.elements["field-role"].value = `Role ${i}`;
            hc.window.clearAllFields();
        }

        const stored = JSON.parse(hc.storage[hc.historyKey]);
        assert.strictEqual(stored.length, 10);
        assert.strictEqual(stored[0].idea, "Idea 12");
        assert.strictEqual(stored[9].idea, "Idea 3");
        assert.strictEqual(hc.elements["pa-history-count"].textContent, "10 saved");
        assert.strictEqual(hc.elements["pa-history-list"].children.length, 10);
        assert.strictEqual(hc.elements["pa-history-empty"].hidden, true);
        assert.strictEqual(hc.elements["pa-history-clear-btn"].disabled, false);

        const firstPreview = walkNodes(hc.elements["pa-history-list"].children[0]).find(n => n.tagName === "SPAN");
        const lastPreview = walkNodes(hc.elements["pa-history-list"].children[9]).find(n => n.tagName === "SPAN");
        assert.strictEqual(firstPreview.textContent, "Idea 12");
        assert.strictEqual(lastPreview.textContent, "Idea 3");

        const hg = createHistoryHarness("gemini");
        hg.triggerDomReady();
        hg.elements.simplePromptInput.value = "Gemini only";
        hg.window.clearAllFields();
        assert.strictEqual(JSON.parse(hg.storage["pa_history_v1_gemini"]).length, 1);
        assert.strictEqual(hg.storage["pa_history_v1_claude"], undefined);

        const hgpt = createHistoryHarness("gpt");
        hgpt.triggerDomReady();
        hgpt.elements.simplePromptInput.value = "GPT only";
        hgpt.window.clearAllFields();
        assert.strictEqual(JSON.parse(hgpt.storage["pa_history_v1_gpt"]).length, 1);
        assert.strictEqual(hgpt.storage["pa_history_v1_claude"], undefined);
        assert.strictEqual(hgpt.storage["pa_history_v1_gemini"], undefined);
    }],
    ["skips identical consecutive snapshot and skips empty state", () => {
        const h = createHistoryHarness("claude");
        h.triggerDomReady();
        h.window.clearAllFields();
        delete h.storage[h.historyKey];

        h.elements.simplePromptInput.value = "Same idea";
        h.elements["field-role"].value = "Same role";
        h.window.clearAllFields();
        assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 1);

        // Empty state after clear adds nothing
        h.window.clearAllFields();
        assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 1);

        // Identical state again adds nothing
        h.elements.simplePromptInput.value = "Same idea";
        h.elements["field-role"].value = "Same role";
        h.window.clearAllFields();
        assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 1);

        // Different format creates a new entry
        h.elements.simplePromptInput.value = "Same idea";
        h.elements["field-role"].value = "Same role";
        h.window.setFormatMode("xml");
        h.window.clearAllFields();
        assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 2);
    }],
    ["never stores API keys, model names, or base URLs in history JSON", async () => {
        const secrets = [
            "cfg-gem-key-123", "cfg-or-key-456", "cfg-cust-key-789",
            "saved-gem-key-111", "ui-gem-key-222",
            "cfg-gem-model", "saved-or-model", "ui-cust-model",
            "http://127.0.0.1:29999/v1"
        ];
        const h = createHistoryHarness("claude", {
            config: {
                provider: "gemini",
                geminiApiKey: "cfg-gem-key-123",
                geminiModel: "cfg-gem-model",
                openrouterApiKey: "cfg-or-key-456",
                customApiKey: "cfg-cust-key-789",
                customBaseUrl: "http://127.0.0.1:29999/v1"
            },
            saved: {
                geminiApiKey: "saved-gem-key-111",
                openrouterModel: "saved-or-model"
            }
        });
        h.triggerDomReady();

        h.elements["pa-api-key"].value = "ui-gem-key-222";
        h.elements["pa-api-key"].dispatch("input");
        h.elements["pa-model"].value = "ui-cust-model";
        h.elements["pa-model"].dispatch("input");

        h.window.PA.generateStructuredPrompt = async () => makeClaudeResult("1");
        await h.window.architectPrompt();
        h.window.clearAllFields();
        h.window.loadExampleData();

        const raw = h.storage[h.historyKey];
        assert.ok(raw && raw.length > 0);
        for (const secret of secrets) {
            assert.strictEqual(raw.includes(secret), false, `History leaked secret/setting: ${secret}`);
        }
    }],
    ["corrupt JSON or non-array value in history key is treated as empty without crash", () => {
        for (const bad of ["{not-json", '{"a":1}', "123", "null", '"hello"']) {
            const h = createHistoryHarness("claude", { initialHistoryRaw: bad });
            h.triggerDomReady();
            assert.strictEqual(h.elements["pa-history-count"].textContent, "0 saved");
            assert.strictEqual(h.elements["pa-history-list"].children.length, 0);
            assert.strictEqual(h.elements["pa-history-clear-btn"].disabled, true);

            h.window.clearAllFields();
            assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 1);
        }
    }],
    ["failed Architect run adds nothing and leaves fields unchanged", async () => {
        const h = createHistoryHarness("claude");
        h.triggerDomReady();
        const beforeRole = h.elements["field-role"].value;

        // Validation failure (returns null)
        h.window.PA.generateStructuredPrompt = async () => null;
        await h.window.architectPrompt();
        assert.strictEqual(h.storage[h.historyKey], undefined);
        assert.strictEqual(h.elements["field-role"].value, beforeRole);

        // Thrown error
        h.window.PA.generateStructuredPrompt = async () => { throw new Error("Network down"); };
        await h.window.architectPrompt();
        assert.strictEqual(h.storage[h.historyKey], undefined);
        assert.strictEqual(h.elements["field-role"].value, beforeRole);
    }],
    ["restore round-trip restores idea, fields, format, and snapshots current state first", () => {
        const h = createHistoryHarness("gemini");
        h.triggerDomReady();
        h.window.clearAllFields();
        delete h.storage[h.historyKey];

        // Entry 1 (oldest): markdown format
        h.window.setFormatMode("markdown");
        h.elements.simplePromptInput.value = "Oldest idea";
        h.elements["field-role"].value = "Oldest role";
        h.elements["field-final"].value = "Oldest final";
        h.window.updateCombinedPrompt();
        const expectedCompiled = h.elements.compiledOutput.textContent;
        h.window.clearAllFields();

        // Fill 9 more so oldest is at index 9 (10th slot)
        for (let i = 2; i <= 10; i++) {
            h.elements.simplePromptInput.value = `Idea ${i}`;
            h.elements["field-role"].value = `Role ${i}`;
            h.window.clearAllFields();
        }
        assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 10);

        // Current state before restore
        h.window.setFormatMode("xml");
        h.elements.simplePromptInput.value = "Current unsaved";
        h.elements["field-role"].value = "Current role";

        const oldestLi = h.elements["pa-history-list"].children[9];
        const restoreBtn = walkNodes(oldestLi).find(n => n.tagName === "BUTTON" && n.textContent === "Restore");
        restoreBtn.dispatch("click");

        assert.strictEqual(h.elements.simplePromptInput.value, "Oldest idea");
        assert.strictEqual(h.elements["field-role"].value, "Oldest role");
        assert.strictEqual(h.elements["field-final"].value, "Oldest final");
        assert.strictEqual(h.elements.formatMdBtn.getAttribute("aria-pressed"), "true");
        assert.strictEqual(h.elements.formatXmlBtn.getAttribute("aria-pressed"), "false");
        assert.strictEqual(h.elements.compiledOutput.textContent, expectedCompiled);

        // Current state was snapshotted at index 0
        const afterRestore = JSON.parse(h.storage[h.historyKey]);
        assert.strictEqual(afterRestore[0].idea, "Current unsaved");

        // Delete one entry
        const deleteBtn = walkNodes(h.elements["pa-history-list"].children[0]).find(n => n.tagName === "BUTTON" && n.textContent === "Delete");
        deleteBtn.dispatch("click");
        assert.strictEqual(JSON.parse(h.storage[h.historyKey]).length, 9);

        // Clear history leaves API settings untouched
        h.storage["pa_api_settings_v1"] = JSON.stringify({ provider: "gemini" });
        h.elements["pa-history-clear-btn"].dispatch("click");
        assert.strictEqual(h.storage[h.historyKey], undefined);
        assert.strictEqual(h.elements["pa-history-count"].textContent, "0 saved");
        assert.strictEqual(h.elements["pa-history-clear-btn"].disabled, true);
        assert.ok(h.storage["pa_api_settings_v1"]);
    }],
    ["storage setItem throwing warns once and page keeps working", async () => {
        const h = createHistoryHarness("claude");
        h.triggerDomReady();
        h.localStorage.setItem = () => { throw new Error("QuotaExceededError"); };

        h.window.clearAllFields();
        assert.strictEqual(h.elements.statusBanner.hidden, false);
        assert.match(h.elements.statusMessage.textContent, /blocked saving history/i);

        h.window.PA.hideStatus();
        h.elements.simplePromptInput.value = "New idea";
        h.window.PA.generateStructuredPrompt = async () => makeClaudeResult("OK");
        await h.window.architectPrompt();

        assert.strictEqual(h.elements["field-role"].value, "Role OK");
        assert.strictEqual(h.elements.statusMessage.textContent, "Claude prompt architected across all 6 structural layers!");

        h.window.PA.hideStatus();
        h.window.loadExampleData();
        assert.strictEqual(h.elements.statusMessage.textContent, "Loaded the reference blueprint example.");
    }],
    ["XSS payload in idea renders as plain text and buttons have type=button and cursor-pointer", () => {
        const xss = "<img src=x onerror=alert(1)>";
        const h = createHistoryHarness("claude", {
            initialHistoryRaw: JSON.stringify([{
                id: "1",
                savedAt: "2026-01-01T12:00:00.000Z",
                idea: xss,
                fields: { role: "R" },
                format: "clean"
            }])
        });
        h.triggerDomReady();

        const nodes = walkNodes(h.elements["pa-history-list"]);
        assert.strictEqual(nodes.some(n => n.tagName === "IMG"), false);
        const span = nodes.find(n => n.tagName === "SPAN");
        assert.strictEqual(span.textContent, xss);

        const buttons = nodes.filter(n => n.tagName === "BUTTON");
        assert.strictEqual(buttons.length, 2);
        for (const btn of buttons) {
            assert.strictEqual(btn.getAttribute("type"), "button");
            assert.strictEqual(btn.classList.contains("history-item__btn"), true);
        }
    }],
    ["snapshots pair fields with the idea that produced them, not newly typed input", async () => {
        const h = createHistoryHarness("claude");
        h.triggerDomReady();

        const exampleIdea = h.elements.simplePromptInput.value;
        const exampleRole = h.elements["field-role"].value;
        assert.ok(exampleIdea);
        assert.ok(exampleRole);

        h.elements.simplePromptInput.value = "B";
        h.window.PA.generateStructuredPrompt = async () => makeClaudeResult("B");
        await h.window.architectPrompt();

        const afterArchitect = JSON.parse(h.storage[h.historyKey]);
        assert.strictEqual(afterArchitect.length, 1);
        assert.strictEqual(afterArchitect[0].idea, exampleIdea);
        assert.strictEqual(afterArchitect[0].fields.role, exampleRole);
        assert.strictEqual(h.elements["field-role"].value, "Role B");

        const restoreBtn = walkNodes(h.elements["pa-history-list"].children[0])
            .find(n => n.tagName === "BUTTON" && n.textContent === "Restore");
        restoreBtn.dispatch("click");
        assert.strictEqual(h.elements.simplePromptInput.value, exampleIdea);
        assert.strictEqual(h.elements["field-role"].value, exampleRole);

        h.window.clearAllFields();
        h.elements.simplePromptInput.value = "C";
        h.elements["field-role"].value = "Manual role C";
        h.window.loadExampleData();

        const afterLoadExample = JSON.parse(h.storage[h.historyKey]);
        assert.strictEqual(afterLoadExample[0].idea, "C");
        assert.strictEqual(afterLoadExample[0].fields.role, "Manual role C");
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
