const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const { ROOT, PAGES, sharedScripts, pageScripts, loadScripts, createHarness } = require("../helpers/harness");

function walkJs(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkJs(full, out);
        else if (entry.isFile() && entry.name.endsWith(".js")) out.push(full);
    }
    return out;
}

function makeContractNode(tagName, initialValue = "") {
    const listeners = {};
    const attributes = {};
    const classSet = new Set();
    const classOps = [];
    return {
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
        classOps,
        get firstChild() { return this.children.length > 0 ? this.children[0] : null; },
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
            add(...cls) { classOps.push(["add", ...cls]); cls.forEach(c => classSet.add(c)); },
            remove(...cls) { classOps.push(["remove", ...cls]); cls.forEach(c => classSet.delete(c)); },
            toggle(c, force) {
                classOps.push(["toggle", c, force]);
                if (force === undefined) {
                    if (classSet.has(c)) classSet.delete(c);
                    else classSet.add(c);
                } else if (force) classSet.add(c);
                else classSet.delete(c);
            },
            contains(c) { return classSet.has(c); }
        },
        get className() { return Array.from(classSet).join(" "); },
        set className(val) {
            classOps.push(["set", val]);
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
}

function createContractPageHarness(pageName) {
    const elements = {
        "pa-provider": makeContractNode("select", "gemini"),
        "pa-api-key": Object.assign(makeContractNode("input", ""), { type: "password" }),
        "pa-key-toggle": makeContractNode("button"),
        "pa-key-toggle-icon": makeContractNode("i"),
        "pa-model": makeContractNode("input", ""),
        "pa-base-url-wrap": makeContractNode("div"),
        "pa-base-url": makeContractNode("input", ""),
        "pa-key-header": makeContractNode("select", "x-api-key"),
        "pa-remember": makeContractNode("input"),
        "pa-forget-btn": makeContractNode("button"),
        "pa-key-link": makeContractNode("a"),
        "pa-settings-hint": makeContractNode("span"),
        "pa-settings-summary": makeContractNode("summary"),
        "statusBanner": Object.assign(makeContractNode("div"), { hidden: true }),
        "statusMessage": makeContractNode("span"),
        "statusIcon": makeContractNode("i"),
        "compiledOutput": makeContractNode("pre"),
        "charCountLabel": makeContractNode("span"),
        "simplePromptInput": makeContractNode("textarea", ""),
        "generateBtn": makeContractNode("button"),
        "generateBtnText": makeContractNode("span", "Architect"),
        "pa-history-list": makeContractNode("ul"),
        "pa-history-count": makeContractNode("span", "0 saved"),
        "pa-history-empty": makeContractNode("p"),
        "pa-history-clear-btn": Object.assign(makeContractNode("button"), { disabled: true })
    };

    if (pageName === "claude") {
        Object.assign(elements, {
            "field-role": makeContractNode("textarea"),
            "field-task": makeContractNode("textarea"),
            "field-context": makeContractNode("textarea"),
            "field-reasoning": makeContractNode("textarea"),
            "field-stop": makeContractNode("textarea"),
            "field-output": makeContractNode("textarea"),
            "formatCleanBtn": makeContractNode("button"),
            "formatXmlBtn": makeContractNode("button")
        });
    } else if (pageName === "gemini") {
        Object.assign(elements, {
            "field-role": makeContractNode("textarea"),
            "field-constraints": makeContractNode("textarea"),
            "field-output": makeContractNode("textarea"),
            "field-context": makeContractNode("textarea"),
            "field-task": makeContractNode("textarea"),
            "field-final": makeContractNode("textarea"),
            "formatXmlBtn": makeContractNode("button"),
            "formatMdBtn": makeContractNode("button")
        });
    } else {
        Object.assign(elements, {
            "field-role": makeContractNode("textarea"),
            "field-objective": makeContractNode("textarea"),
            "field-scope": makeContractNode("textarea"),
            "field-tone": makeContractNode("textarea"),
            "field-structure": makeContractNode("textarea"),
            "field-tools": makeContractNode("textarea"),
            "field-verbosity": makeContractNode("textarea"),
            "field-closing": makeContractNode("textarea"),
            "formatCleanBtn": makeContractNode("button"),
            "formatMdBtn": makeContractNode("button")
        });
    }

    const storage = {};
    const domListeners = [];
    const context = {
        document: {
            getElementById: (id) => elements[id] || null,
            createElement: (tag) => makeContractNode(tag),
            addEventListener() {}
        },
        localStorage: {
            getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
            setItem: (k, v) => { storage[k] = String(v); },
            removeItem: (k) => { delete storage[k]; }
        },
        AbortController,
        TypeError,
        console: { error: () => {}, log: () => {} },
        requestAnimationFrame: (fn) => { fn(); return 1; },
        cancelAnimationFrame: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
        addEventListener(evt, fn) {
            if (evt === "DOMContentLoaded") domListeners.push(fn);
        }
    };
    context.window = context;
    vm.createContext(context);
    loadScripts(context, [...sharedScripts(), ...pageScripts(pageName)]);

    return {
        window: context,
        elements,
        triggerDomReady() {
            for (const fn of domListeners) fn();
        }
    };
}

const cases = [
    ["js/ contains no Tailwind-style class strings, animate-pulse-subtle, or classList hidden toggles", () => {
        const jsFiles = walkJs(path.join(ROOT, "js"));
        const tailwindRe = /\b(?:bg|text|border|ring|placeholder)-[a-z]+(?:-\d{2,3})?(?:\/\d+)?\b|(?:bg|text|border)-\$\{/;
        const hiddenToggleRe = /\bclassList\.(?:add|remove|toggle)\(\s*['"]hidden['"]/;
        const classAssignRe = /\b(?:classList\.(?:add|remove|toggle)|className\s*=)/;
        const problems = [];

        for (const file of jsFiles) {
            const rel = path.relative(ROOT, file).split(path.sep).join("/");
            const text = fs.readFileSync(file, "utf8");
            if (text.includes("animate-pulse-subtle")) {
                problems.push(`${rel}: contains animate-pulse-subtle`);
            }
            const lines = text.split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                if (hiddenToggleRe.test(line)) {
                    problems.push(`${rel}:${i + 1}: uses classList for 'hidden'`);
                }
                if (classAssignRe.test(line) && tailwindRe.test(line)) {
                    problems.push(`${rel}:${i + 1}: Tailwind class string in classList/className`);
                }
            }
        }
        assert.deepStrictEqual(problems, []);
    }],
    ["status banner uses hidden and data-tone without adding classes", () => {
        const h = createContractPageHarness("claude");
        const banner = h.elements.statusBanner;

        for (const tone of ["info", "success", "warning", "error"]) {
            h.window.PA.showStatus(`msg-${tone}`, tone, "claude");
            assert.strictEqual(banner.hidden, false);
            assert.strictEqual(banner.getAttribute("data-tone"), tone);
        }
        h.window.PA.showStatus("fallback", "unknown-tone", "claude");
        assert.strictEqual(banner.getAttribute("data-tone"), "info");

        h.window.PA.hideStatus();
        assert.strictEqual(banner.hidden, true);
        assert.deepStrictEqual(banner.classOps, []);
    }],
    ["format buttons only update aria-pressed without touching classList", () => {
        for (const [page, alt] of [["claude", "xml"], ["gemini", "markdown"], ["gpt", "markdown"]]) {
            const h = createContractPageHarness(page);
            h.triggerDomReady();
            const btns = Object.entries(h.elements)
                .filter(([k]) => k.startsWith("format"))
                .map(([, v]) => v);
            btns.forEach(b => { b.classOps.length = 0; });

            h.window.setFormatMode(alt);
            for (const b of btns) {
                assert.deepStrictEqual(b.classOps, []);
                assert.ok(["true", "false"].includes(b.getAttribute("aria-pressed")));
            }
        }
    }],
    ["compiledOutput uses data-empty and fields use data-loading without Tailwind classes", async () => {
        const h = createContractPageHarness("claude");
        h.triggerDomReady();
        assert.strictEqual(h.elements.compiledOutput.getAttribute("data-empty"), "false");
        assert.deepStrictEqual(h.elements.compiledOutput.classOps, []);

        h.window.clearAllFields();
        assert.strictEqual(h.elements.compiledOutput.getAttribute("data-empty"), "true");
        assert.deepStrictEqual(h.elements.compiledOutput.classOps, []);

        h.elements.simplePromptInput.value = "Build something";
        let duringPending = null;
        h.window.PA.generateStructuredPrompt = async () => {
            duringPending = h.elements["field-role"].getAttribute("data-loading");
            return { role: "R", task: "T", context: "C", reasoning: "Re", stopConditions: "S", output: "O" };
        };
        await h.window.architectPrompt();
        assert.strictEqual(duringPending, "true");
        assert.strictEqual(h.elements["field-role"].getAttribute("data-loading"), null);
        assert.deepStrictEqual(h.elements["field-role"].classOps, []);
    }],
    ["settings uses hidden for toggles and data-has-key on summary without exposing key", async () => {
        const h = createHarness({ config: { provider: "gemini" } });
        const summary = h.elements["pa-settings-summary"];

        h.window.PA.initApiSettings("claude");
        assert.strictEqual(summary.getAttribute("data-has-key"), "false");
        assert.strictEqual(h.elements["pa-base-url-wrap"].hidden, true);
        assert.strictEqual(h.elements["pa-key-link"].hidden, false);

        h.elements["pa-api-key"].value = "secret-test-value";
        h.elements["pa-api-key"].dispatch("input");
        assert.strictEqual(summary.getAttribute("data-has-key"), "true");
        assert.strictEqual(summary.getAttribute("data-has-key").includes("secret"), false);

        h.elements["pa-provider"].value = "custom";
        h.elements["pa-provider"].dispatch("change");
        assert.strictEqual(h.elements["pa-base-url-wrap"].hidden, false);
        assert.strictEqual(h.elements["pa-key-link"].hidden, true);
        assert.strictEqual(summary.getAttribute("data-has-key"), "false");
    }],
    ["history uses hidden and semantic history-item classes", () => {
        const h = createContractPageHarness("claude");
        h.triggerDomReady();
        assert.strictEqual(h.elements["pa-history-empty"].hidden, false);

        h.elements.simplePromptInput.value = "Idea 1";
        h.elements["field-role"].value = "Role 1";
        h.window.clearAllFields();

        assert.strictEqual(h.elements["pa-history-empty"].hidden, true);
        const li = h.elements["pa-history-list"].children[0];
        assert.strictEqual(li.className, "history-item");
        assert.strictEqual(li.children[0].className, "history-item__info");
        assert.strictEqual(li.children[0].children[0].className, "history-item__time");
        assert.strictEqual(li.children[0].children[1].className, "history-item__title");
        assert.strictEqual(li.children[1].className, "history-item__actions");
        assert.strictEqual(li.children[1].children[0].className, "history-item__btn");
    }],
    ["every page's stylesheets opt in to @view-transition and override prefers-reduced-motion", () => {
        const appPages = ["index.html", ...Object.values(PAGES)];
        const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");

        function extractMediaBlocks(css, condRe) {
            const blocks = [];
            const re = /@media\s*([^{]+)\{/g;
            let m;
            while ((m = re.exec(css)) !== null) {
                if (!condRe.test(m[1])) continue;
                let depth = 1;
                let i = re.lastIndex;
                while (i < css.length && depth > 0) {
                    if (css[i] === "{") depth += 1;
                    else if (css[i] === "}") depth -= 1;
                    i += 1;
                }
                blocks.push(css.slice(re.lastIndex, i - 1));
            }
            return blocks;
        }

        for (const page of appPages) {
            const html = fs.readFileSync(path.join(ROOT, page), "utf8");
            const cssTexts = [];
            for (const m of html.matchAll(/<link\b[^>]*\brel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
                cssTexts.push(stripComments(fs.readFileSync(path.join(ROOT, m[1]), "utf8")));
            }
            const combined = cssTexts.join("\n");
            assert.match(
                combined,
                /@view-transition\s*\{[^}]*\bnavigation\s*:\s*auto\b[^}]*\}/,
                `${page}: stylesheets must opt in to @view-transition { navigation: auto; }`
            );
            const reducedBlocks = extractMediaBlocks(combined, /prefers-reduced-motion\s*:\s*reduce/);
            assert.ok(
                reducedBlocks.some(b =>
                    /@view-transition\s*\{[^}]*\bnavigation\s*:\s*none\b/.test(b) &&
                    /::view-transition-[^{]*\{[^}]*\banimation\s*:\s*none\s*!important\b/.test(b)
                ),
                `${page}: stylesheets must disable view transitions under prefers-reduced-motion: reduce`
            );
            for (const vtType of ["home", "enter", "forward", "backward"]) {
                assert.match(
                    combined,
                    new RegExp(`html:active-view-transition-type\\(${vtType}\\)`),
                    `${page}: stylesheets must define html:active-view-transition-type(${vtType}) rules`
                );
            }
        }
    }],
    ["every view-transition-name in css/ matches at most one element per page and pa-tab-indicator is scoped to [aria-current=\"page\"]", () => {
        const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
        const cssDir = path.join(ROOT, "css");
        const cssFiles = [];
        (function walkCss(dir) {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walkCss(full);
                else if (entry.isFile() && entry.name.endsWith(".css")) cssFiles.push(full);
            }
        })(cssDir);

        const cssRulesByFile = new Map();
        for (const file of cssFiles) {
            const rel = path.relative(ROOT, file).split(path.sep).join("/");
            const text = stripComments(fs.readFileSync(file, "utf8"));
            const entries = [];
            const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
            let m;
            while ((m = ruleRe.exec(text)) !== null) {
                const body = m[2];
                for (const vt of body.matchAll(/\bview-transition-name\s*:\s*([a-zA-Z0-9_-]+)\s*;/g)) {
                    const name = vt[1];
                    if (name === "none") continue;
                    const selectors = m[1].split(",").map(s => s.trim()).filter(Boolean);
                    entries.push({ name, selectors });
                }
            }
            cssRulesByFile.set(rel, entries);
        }

        const linkNames = ["pa-link-claude", "pa-link-gemini", "pa-link-gpt"];
        const indexNames = new Set((cssRulesByFile.get("css/index.css") || []).map(e => e.name));
        for (const req of ["pa-brand", ...linkNames]) {
            assert.ok(indexNames.has(req), `css/index.css must declare view-transition-name: ${req}`);
        }
        const uiNames = new Set((cssRulesByFile.get("css/ui.css") || []).map(e => e.name));
        for (const req of ["pa-brand", "pa-nav", "pa-tab-indicator", "pa-hero-title", ...linkNames]) {
            assert.ok(uiNames.has(req), `css/ui.css must declare view-transition-name: ${req}`);
        }

        for (const [rel, entries] of cssRulesByFile.entries()) {
            for (const { name, selectors } of entries) {
                if (name === "pa-tab-indicator") {
                    for (const sel of selectors) {
                        assert.ok(
                            sel.includes('[aria-current="page"]'),
                            `${rel}: pa-tab-indicator selector "${sel}" must be scoped to [aria-current="page"]`
                        );
                    }
                }
            }
        }

        function parseHtmlElements(html) {
            const voidTags = new Set([
                "area", "base", "br", "col", "embed", "hr", "img", "input",
                "link", "meta", "param", "source", "track", "wbr"
            ]);
            const elements = [];
            const stack = [];
            for (const m of html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9-]*)(\s+[^>]*?)?\s*(\/?)>/g)) {
                const full = m[0];
                const tag = m[1].toLowerCase();
                if (full.startsWith("</")) {
                    for (let i = stack.length - 1; i >= 0; i -= 1) {
                        if (stack[i].tag === tag) {
                            stack.length = i;
                            break;
                        }
                    }
                    continue;
                }
                const rawAttrs = m[2] || "";
                const attrs = {};
                for (const am of rawAttrs.matchAll(/([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
                    attrs[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4] ?? "";
                }
                const classes = new Set((attrs.class || "").split(/\s+/).filter(Boolean));
                const el = { tag, classes, attrs, ancestors: stack.slice() };
                elements.push(el);
                if (!voidTags.has(tag) && m[3] !== "/") {
                    stack.push(el);
                }
            }
            return elements;
        }

        function matchCompoundSelector(el, sel) {
            let s = sel.replace(/::?[a-zA-Z-]+(?:\([^)]*\))?/g, "").trim();
            assert.ok(s && !/[\s>+~]/.test(s), `Unsupported selector for view-transition-name check: "${sel}"`);
            let tag = null;
            const tagMatch = s.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
            if (tagMatch) {
                tag = tagMatch[0].toLowerCase();
                s = s.slice(tagMatch[0].length);
            }
            const classes = [];
            const attrChecks = [];
            while (s.length > 0) {
                if (s[0] === ".") {
                    const cm = s.match(/^\.([a-zA-Z0-9_-]+)/);
                    assert.ok(cm, `Unsupported class selector in "${sel}"`);
                    classes.push(cm[1]);
                    s = s.slice(cm[0].length);
                } else if (s[0] === "[") {
                    const am = s.match(/^\[([a-zA-Z0-9_-]+)(?:=["']([^"']*)["'])?\]/);
                    assert.ok(am, `Unsupported attribute selector in "${sel}"`);
                    attrChecks.push([am[1].toLowerCase(), am[2]]);
                    s = s.slice(am[0].length);
                } else {
                    assert.fail(`Unsupported selector token in "${sel}": "${s}"`);
                }
            }
            if (tag && el.tag !== tag) return false;
            for (const c of classes) if (!el.classes.has(c)) return false;
            for (const [k, v] of attrChecks) {
                if (!Object.prototype.hasOwnProperty.call(el.attrs, k)) return false;
                if (v !== undefined && el.attrs[k] !== v) return false;
            }
            return true;
        }

        function matchSelector(el, sel) {
            const parts = sel.trim().split(/\s+/).filter(Boolean);
            assert.ok(parts.length > 0, `Empty selector in view-transition-name check`);
            if (!matchCompoundSelector(el, parts[parts.length - 1])) return false;
            let idx = el.ancestors.length - 1;
            for (let p = parts.length - 2; p >= 0; p -= 1) {
                let found = false;
                while (idx >= 0) {
                    if (matchCompoundSelector(el.ancestors[idx], parts[p])) {
                        found = true;
                        idx -= 1;
                        break;
                    }
                    idx -= 1;
                }
                if (!found) return false;
            }
            return true;
        }

        const appPages = ["index.html", ...Object.values(PAGES)];
        for (const page of appPages) {
            const html = fs.readFileSync(path.join(ROOT, page), "utf8");
            const elements = parseHtmlElements(html);
            const loadedCss = [];
            for (const m of html.matchAll(/<link\b[^>]*\brel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
                loadedCss.push(m[1].replace(/^\.\//, ""));
            }
            const nameCounts = new Map();
            for (const cssRel of loadedCss) {
                for (const { name, selectors } of cssRulesByFile.get(cssRel) || []) {
                    const matched = elements.filter(el => selectors.some(sel => matchSelector(el, sel)));
                    nameCounts.set(name, (nameCounts.get(name) || 0) + matched.length);
                }
            }
            for (const [name, count] of nameCounts.entries()) {
                assert.ok(count <= 1, `${page}: view-transition-name "${name}" matched ${count} elements (must be <= 1)`);
            }
            for (const reqLink of linkNames) {
                assert.strictEqual(nameCounts.get(reqLink), 1, `${page}: view-transition-name "${reqLink}" must match exactly 1 element`);
            }
        }
    }],
    ["each editor page has exactly one aria-current=\"page\" tab", () => {
        for (const page of Object.values(PAGES)) {
            const html = fs.readFileSync(path.join(ROOT, page), "utf8");
            const matches = [];
            for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
                const attrs = m[1];
                if (/\baria-current\s*=\s*["']page["']/i.test(attrs)) {
                    matches.push(attrs);
                }
            }
            assert.strictEqual(matches.length, 1, `${page}: expected exactly 1 aria-current="page" tab, found ${matches.length}`);
            assert.match(matches[0], /\bclass\s*=\s*["'][^"']*\bpa-tab\b/, `${page}: active tab must have class pa-tab`);
            assert.match(matches[0], new RegExp(`\\bhref\\s*=\\s*["']${page}["']`), `${page}: active tab href must match ${page}`);
        }
    }],
    ["every page loads js/core/transitions.js in <head> without defer or async", () => {
        for (const page of ["index.html", ...Object.values(PAGES)]) {
            const html = fs.readFileSync(path.join(ROOT, page), "utf8");
            const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
            assert.ok(headMatch, `${page}: missing <head>`);
            const scriptMatch = headMatch[1].match(/<script\b([^>]*\bsrc\s*=\s*["']js\/core\/transitions\.js["'][^>]*)>/i);
            assert.ok(scriptMatch, `${page}: <head> must load js/core/transitions.js`);
            assert.strictEqual(/\b(?:defer|async)\b/i.test(scriptMatch[1]), false, `${page}: transitions.js must not use defer or async`);
        }
    }],
    ["shared editor chrome (header, history panel, API settings panel, output actions) is identical across editor pages", () => {
        function extractElementBlock(html, openTagRe, tagName) {
            const m = openTagRe.exec(html);
            assert.ok(m, `Missing <${tagName}> matching ${openTagRe}`);
            const start = m.index;
            const tokenRe = new RegExp(`</?${tagName}\\b[^>]*>`, "gi");
            tokenRe.lastIndex = start;
            let depth = 0;
            let tok;
            while ((tok = tokenRe.exec(html)) !== null) {
                if (tok[0].startsWith("</")) depth -= 1;
                else depth += 1;
                if (depth === 0) return html.slice(start, tok.index + tok[0].length);
            }
            assert.fail(`Unclosed <${tagName}> matching ${openTagRe}`);
        }

        const MODEL_LABELS = { claude: "Claude", gemini: "Gemini", gpt: "GPT-5.1" };
        const pages = Object.keys(PAGES);
        const htmlByPage = Object.fromEntries(
            pages.map(p => [p, fs.readFileSync(path.join(ROOT, PAGES[p]), "utf8")])
        );

        function checkBlock(name, openTagRe, tagName, normalize) {
            const baseline = normalize(extractElementBlock(htmlByPage[pages[0]], openTagRe, tagName), pages[0]);
            for (const p of pages.slice(1)) {
                const current = normalize(extractElementBlock(htmlByPage[p], openTagRe, tagName), p);
                assert.strictEqual(current, baseline, `${name} drifted between ${pages[0]} and ${p}`);
            }
        }

        checkBlock("header/navbar", /<header\s+class="pa-header">/i, "header", (block, p) =>
            block.replace(
                new RegExp(`(<a\\s+class="pa-tab"\\s+href="${PAGES[p]}")\\s+aria-current="page">`, "g"),
                "$1>"
            )
        );
        checkBlock("history panel", /<details\s+id="historyPanel"[^>]*>/i, "details", b => b);
        checkBlock("API settings panel", /<details\s+id="apiSettingsPanel"[^>]*>/i, "details", b => b);
        checkBlock("output action bar", /<div\s+class="pa-output-actions">/i, "div", (block, p) =>
            block.replace(
                `<span id="copyBtnText">Copy ${MODEL_LABELS[p]} Prompt</span>`,
                `<span id="copyBtnText">Copy __MODEL__ Prompt</span>`
            )
        );
    }],
    ["idea footer uses deterministic two-column grid and stacks below 640px", () => {
        const css = fs.readFileSync(path.join(ROOT, "css", "ui.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        assert.match(
            css,
            /\.pa-idea-footer\s*\{[^}]*\bdisplay\s*:\s*grid\s*;[^}]*\bgrid-template-columns\s*:\s*minmax\(0,\s*1fr\)\s+auto\s*;/,
            "css/ui.css: .pa-idea-footer must use display: grid; grid-template-columns: minmax(0, 1fr) auto;"
        );
        assert.match(
            css,
            /\.pa-idea-footer\s+\.pa-btn-orb\s*\{[^}]*\balign-self\s*:\s*end\s*;/,
            "css/ui.css: .pa-idea-footer .pa-btn-orb must declare align-self: end;"
        );
        const media640 = css.match(/@media\s*\(\s*max-width\s*:\s*640px\s*\)\s*\{([\s\S]*?)\n\}/);
        assert.ok(media640, "css/ui.css: missing @media (max-width: 640px) block");
        assert.match(
            media640[1],
            /\.pa-idea-footer\s*\{[^}]*\bgrid-template-columns\s*:\s*1fr\s*;/,
            "css/ui.css: @media (max-width: 640px) must stack .pa-idea-footer to 1fr"
        );
    }],
    ["every editor page loads providers-meta.js and settings-store.js before settings.js", () => {
        for (const page of Object.values(PAGES)) {
            const html = fs.readFileSync(path.join(ROOT, page), "utf8");
            const srcs = Array.from(
                html.matchAll(/<script\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi),
                m => m[1].split(/[?#]/)[0]
            );
            const idxMeta = srcs.indexOf("js/core/providers-meta.js");
            const idxStore = srcs.indexOf("js/core/settings-store.js");
            const idxSettings = srcs.indexOf("js/core/settings.js");
            assert.ok(idxMeta !== -1, `${page}: missing js/core/providers-meta.js`);
            assert.ok(idxStore !== -1, `${page}: missing js/core/settings-store.js`);
            assert.ok(idxSettings !== -1, `${page}: missing js/core/settings.js`);
            assert.ok(idxMeta < idxStore && idxStore < idxSettings, `${page}: script order must be providers-meta -> settings-store -> settings`);
        }
    }],
    ["no file in js/core/ exceeds 400 lines", () => {
        const coreFiles = walkJs(path.join(ROOT, "js", "core"));
        const oversized = [];
        for (const file of coreFiles) {
            const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).length;
            if (lines > 400) {
                oversized.push(`${path.relative(ROOT, file).split(path.sep).join("/")}: ${lines} lines`);
            }
        }
        assert.deepStrictEqual(oversized, []);
    }],
    ["every PA._ export from pre-split settings.js still exists", () => {
        const expectedExports = [
            "DEFAULT_CONFIG",
            "PROVIDER_META",
            "validateCustomBaseUrl",
            "formatUrlOriginPath",
            "isLocalhostUrl",
            "isDesktopApp",
            "getHostFromUrl",
            "getActiveSettings",
            "waitForSettingsReady"
        ];
        const h = createHarness({ config: undefined });
        for (const name of expectedExports) {
            assert.notStrictEqual(h.window.PA._[name], undefined, `Missing PA._.${name}`);
        }
        assert.strictEqual(typeof h.window.PA.initApiSettings, "function", "Missing PA.initApiSettings");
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
