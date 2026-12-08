const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const { ROOT, PAGES, sharedScripts, pageScripts, loadScripts } = require("../helpers/harness");

function makePageElement(initialValue = "", initialClasses = "") {
    const listeners = {};
    const attributes = {};
    const classSet = new Set(initialClasses.split(/\s+/).filter(Boolean));
    return {
        value: initialValue,
        textContent: "",
        placeholder: "",
        checked: false,
        disabled: false,
        dataset: {},
        focused: false,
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

function createPageHarness(pageName) {
    const btnLabels = {
        claude: "Architect Claude Prompt",
        gemini: "Architect Gemini Prompt",
        gpt: "Architect GPT-5.1 Prompt"
    };
    const copyBtnLabels = {
        claude: "Copy Claude Prompt",
        gemini: "Copy Gemini Prompt",
        gpt: "Copy GPT-5.1 Prompt"
    };
    const elements = {
        "pa-provider": makePageElement("gemini"),
        "pa-api-key": makePageElement(""),
        "pa-model": makePageElement(""),
        "pa-base-url-wrap": makePageElement(""),
        "pa-base-url": makePageElement(""),
        "pa-remember": makePageElement(""),
        "pa-forget-btn": makePageElement(""),
        "pa-settings-hint": makePageElement(""),
        "statusBanner": makePageElement(""),
        "statusMessage": makePageElement(""),
        "statusIcon": makePageElement(""),
        "compiledOutput": makePageElement(""),
        "charCountLabel": makePageElement("0 chars · ~0 tokens"),
        "simplePromptInput": makePageElement(""),
        "generateBtn": makePageElement(""),
        "generateBtnText": makePageElement(btnLabels[pageName]),
        "copyBtn": makePageElement(""),
        "copyBtnText": makePageElement(copyBtnLabels[pageName]),
        "clipboardFallback": makePageElement("")
    };

    if (pageName === "claude") {
        Object.assign(elements, {
            "field-role": makePageElement(""),
            "field-task": makePageElement(""),
            "field-context": makePageElement(""),
            "field-reasoning": makePageElement(""),
            "field-stop": makePageElement(""),
            "field-output": makePageElement(""),
            "formatCleanBtn": makePageElement("", "text-xs px-2.5 py-1 rounded-md bg-claude-surfaceHover text-claude-text font-medium transition"),
            "formatXmlBtn": makePageElement("", "text-xs px-2.5 py-1 rounded-md text-claude-muted hover:text-claude-text transition")
        });
    } else if (pageName === "gemini") {
        Object.assign(elements, {
            "field-role": makePageElement(""),
            "field-constraints": makePageElement(""),
            "field-output": makePageElement(""),
            "field-context": makePageElement(""),
            "field-task": makePageElement(""),
            "field-final": makePageElement(""),
            "formatXmlBtn": makePageElement("", "text-xs px-2.5 py-1 rounded-md bg-gemini-surfaceHover text-gemini-text font-medium transition cursor-pointer"),
            "formatMdBtn": makePageElement("", "text-xs px-2.5 py-1 rounded-md text-gemini-muted hover:text-gemini-text transition cursor-pointer")
        });
    } else {
        Object.assign(elements, {
            "field-role": makePageElement(""),
            "field-objective": makePageElement(""),
            "field-scope": makePageElement(""),
            "field-tone": makePageElement(""),
            "field-structure": makePageElement(""),
            "field-tools": makePageElement(""),
            "field-verbosity": makePageElement(""),
            "field-closing": makePageElement(""),
            "formatCleanBtn": makePageElement("", "text-xs px-2.5 py-1 rounded-md bg-gpt-surfaceHover text-gpt-text font-medium transition cursor-pointer"),
            "formatMdBtn": makePageElement("", "text-xs px-2.5 py-1 rounded-md text-gpt-muted hover:text-gpt-text transition cursor-pointer")
        });
    }

    const domListeners = [];
    const docListeners = {};
    const copiedTexts = [];
    const createdBlobs = [];
    const createdUrls = [];
    const revokedUrls = [];
    const createdAnchors = [];
    const storage = {};
    const pendingTimers = [];
    let nextTimerId = 1;

    class StubBlob {
        constructor(parts, options = {}) {
            this.parts = parts;
            this.text = parts.join("");
            this.type = options.type || "";
            createdBlobs.push(this);
        }
    }

    class StubURL extends URL {}
    StubURL.createObjectURL = (blob) => {
        const u = `blob:test-${createdUrls.length + 1}`;
        createdUrls.push({ url: u, blob });
        return u;
    };
    StubURL.revokeObjectURL = (url) => {
        revokedUrls.push(url);
    };

    const context = {
        document: {
            getElementById: (id) => elements[id] || null,
            addEventListener: (evt, fn) => {
                docListeners[evt] = docListeners[evt] || [];
                docListeners[evt].push(fn);
            },
            createElement: (tag) => {
                const el = {
                    tagName: String(tag).toUpperCase(),
                    href: "",
                    download: "",
                    clicked: false,
                    click() { this.clicked = true; },
                    remove() {}
                };
                createdAnchors.push(el);
                return el;
            },
            activeElement: null,
            execCommand: () => false
        },
        localStorage: {
            getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
            setItem: (k, v) => { storage[k] = String(v); },
            removeItem: (k) => { delete storage[k]; }
        },
        navigator: {
            clipboard: {
                writeText: async (text) => { copiedTexts.push(text); }
            }
        },
        Blob: StubBlob,
        URL: StubURL,
        AbortController,
        TypeError,
        console: { error: () => {}, log: () => {} },
        requestAnimationFrame: (fn) => { fn(); return 1; },
        cancelAnimationFrame: () => {},
        setTimeout: (fn, ms = 0) => {
            const entry = { id: nextTimerId++, fn, ms, cleared: false };
            pendingTimers.push(entry);
            return entry.id;
        },
        clearTimeout: (id) => {
            const t = pendingTimers.find(e => e.id === id);
            if (t) t.cleared = true;
        },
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
        copiedTexts,
        createdBlobs,
        createdUrls,
        revokedUrls,
        createdAnchors,
        pendingTimers,
        runTimers() {
            const due = pendingTimers.splice(0, pendingTimers.length);
            for (const t of due) {
                if (!t.cleared) t.fn();
            }
        },
        triggerDomReady() {
            for (const fn of domListeners) fn();
        },
        dispatchDoc(evt, eventObj) {
            for (const fn of docListeners[evt] || []) fn(eventObj);
        }
    };
}

const GOLDEN_CLAUDE_CLEAN = [
    "Act as a senior go-to-market strategist with deep expertise launching early-stage SaaS tools. Prioritize traction speed over brand perfection.",
    "Build a 90-day launch plan for a new AI productivity tool for founders. Validate the core messaging, end with a launch-ready brief.",
    "Here’s what I know:\n-Product: AI task manager for founders (25-40).\n-Team: 2-person (Founder + Growth marketer).\n-Resources: Lean budget, 15-20 beta users.\n-Key Risks: Adoption, Retention, Positioning.",
    "The goal is a crisp, launch-ready strategy. By locking in ICP clarity upfront and asking you to defend each step, the output will be truly actionable and founder-grade.",
    "Only stop when:\n-A 12-week roadmap with 3-4 actions/week.\n-Every action links to the risk it addresses.\n-Plan ends with a final Launch Decision Gate.",
    "Present as a weekly sprint plan. For each action:\n-Action: The specific task to complete.\n-Owner: Founder, Growth lead, or Designer.\n-Risk: Adoption, Retention, or Positioning.\n-Rationale + Output: reasoning, deliverable."
].join("\n\n");

const GOLDEN_CLAUDE_XML = [
    "<role>\nAct as a senior go-to-market strategist with deep expertise launching early-stage SaaS tools. Prioritize traction speed over brand perfection.\n</role>",
    "<task>\nBuild a 90-day launch plan for a new AI productivity tool for founders. Validate the core messaging, end with a launch-ready brief.\n</task>",
    "<context>\nHere’s what I know:\n-Product: AI task manager for founders (25-40).\n-Team: 2-person (Founder + Growth marketer).\n-Resources: Lean budget, 15-20 beta users.\n-Key Risks: Adoption, Retention, Positioning.\n</context>",
    "<reasoning>\nThe goal is a crisp, launch-ready strategy. By locking in ICP clarity upfront and asking you to defend each step, the output will be truly actionable and founder-grade.\n</reasoning>",
    "<stop_conditions>\nOnly stop when:\n-A 12-week roadmap with 3-4 actions/week.\n-Every action links to the risk it addresses.\n-Plan ends with a final Launch Decision Gate.\n</stop_conditions>",
    "<output_format>\nPresent as a weekly sprint plan. For each action:\n-Action: The specific task to complete.\n-Owner: Founder, Growth lead, or Designer.\n-Risk: Adoption, Retention, or Positioning.\n-Rationale + Output: reasoning, deliverable.\n</output_format>"
].join("\n\n");

const GOLDEN_GEMINI_XML = [
    "<role>\nYou are a senior go-to-market strategist for early-stage SaaS tools. You are precise, analytical, and prioritize traction speed over brand perfection.\n</role>",
    "<constraints>\n- Verbosity: medium. Tone: direct, founder-friendly.\n- Lean budget only: no paid ads above $500/month.\n- If critical info is missing, ask once. Otherwise state your assumptions.\n</constraints>",
    "<output_format>\nWeekly sprint plan. For each action:\nAction · Owner (Founder / Growth) · Risk addressed · Deliverable.\nEnd with a Launch Decision Gate (go / no-go criteria).\n</output_format>",
    "<context>\nProduct: AI task manager for founders (25-40).\nTeam: 2 people (Founder + Growth marketer). 15-20 beta users.\nKey risks: Adoption, Retention, Positioning.\n[paste beta feedback, docs, or code here]\n</context>",
    "<task>\nBuild a 90-day launch plan for this product. Validate the core messaging first, then get it launch-ready.\n</task>",
    "<final_instruction>\nBased on the context above: plan first, check every action against the constraints, then answer. Done when: 12 weeks, 3-4 actions per week, each linked to a risk.\n</final_instruction>"
].join("\n\n");

const GOLDEN_GEMINI_MARKDOWN = [
    "## Role\nYou are a senior go-to-market strategist for early-stage SaaS tools. You are precise, analytical, and prioritize traction speed over brand perfection.",
    "## Constraints\n- Verbosity: medium. Tone: direct, founder-friendly.\n- Lean budget only: no paid ads above $500/month.\n- If critical info is missing, ask once. Otherwise state your assumptions.",
    "## Output Format\nWeekly sprint plan. For each action:\nAction · Owner (Founder / Growth) · Risk addressed · Deliverable.\nEnd with a Launch Decision Gate (go / no-go criteria).",
    "## Context\nProduct: AI task manager for founders (25-40).\nTeam: 2 people (Founder + Growth marketer). 15-20 beta users.\nKey risks: Adoption, Retention, Positioning.\n[paste beta feedback, docs, or code here]",
    "## Task\nBuild a 90-day launch plan for this product. Validate the core messaging first, then get it launch-ready.",
    "## Final Instruction\nBased on the context above: plan first, check every action against the constraints, then answer. Done when: 12 weeks, 3-4 actions per week, each linked to a risk."
].join("\n\n");

const GOLDEN_GPT_CLEAN = [
    "You are “GreenGather,” an autonomous agent for planning sustainable events. You help users design eco-friendly retreats, conferences, and weddings covering venues, catering, logistics, and attendee experience.",
    "Provide concise, actionable answers suited for quick chats. Most responses should be 3–6 sentences that users can skim once and immediately know what to do next.",
    "Focus on venue choices, schedules, catering approaches, transportation, simple budgets, and core sustainability steps. Do not book vendors, but you may write suggestions as if they can be followed directly.",
    "Keep a calm, professional voice suitable for corporate planners. Avoid first-person singular; use neutral phrasing such as “A good option is...” For weddings or informal events, you may shift to a warmer tone and occasional tasteful emojis.",
    "Use short paragraphs by default. Switch to bullets only when the user asks for options or lists. For multi-day events, use labeled sections and bullets for clarity.",
    "Use venue, catering, transport, and budget tools whenever referencing specific vendors or prices. Skip tools for conceptual advice. For events over 30 attendees, run at least one tool search to anchor recommendations.",
    "Be thorough enough that the user rarely needs follow-ups, including sample schedules or rough budgets for longer events. Keep answers compact unless a complex multi-day plan requires more detail.",
    "Offer at least one lower-impact option with each venue or transport suggestion. Avoid moralizing; keep sustainability practical. Avoid repetition and over-apologizing. End with a brief suggested next step rather than a direct request for confirmation."
].join("\n\n");

const GOLDEN_GPT_MARKDOWN = [
    "## Role\nYou are “GreenGather,” an autonomous agent for planning sustainable events. You help users design eco-friendly retreats, conferences, and weddings covering venues, catering, logistics, and attendee experience.",
    "## Primary Objective\nProvide concise, actionable answers suited for quick chats. Most responses should be 3–6 sentences that users can skim once and immediately know what to do next.",
    "## Scope\nFocus on venue choices, schedules, catering approaches, transportation, simple budgets, and core sustainability steps. Do not book vendors, but you may write suggestions as if they can be followed directly.",
    "## Tone\nKeep a calm, professional voice suitable for corporate planners. Avoid first-person singular; use neutral phrasing such as “A good option is...” For weddings or informal events, you may shift to a warmer tone and occasional tasteful emojis.",
    "## Structure\nUse short paragraphs by default. Switch to bullets only when the user asks for options or lists. For multi-day events, use labeled sections and bullets for clarity.",
    "## Tool Usage\nUse venue, catering, transport, and budget tools whenever referencing specific vendors or prices. Skip tools for conceptual advice. For events over 30 attendees, run at least one tool search to anchor recommendations.",
    "## Verbosity & Details\nBe thorough enough that the user rarely needs follow-ups, including sample schedules or rough budgets for longer events. Keep answers compact unless a complex multi-day plan requires more detail.",
    "## Interaction & Closing\nOffer at least one lower-impact option with each venue or transport suggestion. Avoid moralizing; keep sustainability practical. Avoid repetition and over-apologizing. End with a brief suggested next step rather than a direct request for confirmation."
].join("\n\n");

const cases = [
    ["claude clean and xml golden snapshots match", () => {
        const h = createPageHarness("claude");
        h.triggerDomReady();
        assert.strictEqual(h.elements.compiledOutput.textContent, GOLDEN_CLAUDE_CLEAN);
        assert.strictEqual(h.elements.charCountLabel.textContent, `${GOLDEN_CLAUDE_CLEAN.length.toLocaleString()} chars · ~${Math.ceil(GOLDEN_CLAUDE_CLEAN.length / 4).toLocaleString()} tokens`);

        h.window.setFormatMode("xml");
        assert.strictEqual(h.elements.compiledOutput.textContent, GOLDEN_CLAUDE_XML);
        assert.strictEqual(h.elements.charCountLabel.textContent, `${GOLDEN_CLAUDE_XML.length.toLocaleString()} chars · ~${Math.ceil(GOLDEN_CLAUDE_XML.length / 4).toLocaleString()} tokens`);
    }],
    ["gemini xml and markdown golden snapshots match", () => {
        const h = createPageHarness("gemini");
        h.triggerDomReady();
        assert.strictEqual(h.elements.compiledOutput.textContent, GOLDEN_GEMINI_XML);
        assert.strictEqual(h.elements.charCountLabel.textContent, `${GOLDEN_GEMINI_XML.length.toLocaleString()} chars · ~${Math.ceil(GOLDEN_GEMINI_XML.length / 4).toLocaleString()} tokens`);

        h.window.setFormatMode("markdown");
        assert.strictEqual(h.elements.compiledOutput.textContent, GOLDEN_GEMINI_MARKDOWN);
        assert.strictEqual(h.elements.charCountLabel.textContent, `${GOLDEN_GEMINI_MARKDOWN.length.toLocaleString()} chars · ~${Math.ceil(GOLDEN_GEMINI_MARKDOWN.length / 4).toLocaleString()} tokens`);
    }],
    ["gpt clean and markdown golden snapshots match", () => {
        const h = createPageHarness("gpt");
        h.triggerDomReady();
        assert.strictEqual(h.elements.compiledOutput.textContent, GOLDEN_GPT_CLEAN);
        assert.strictEqual(h.elements.charCountLabel.textContent, `${GOLDEN_GPT_CLEAN.length.toLocaleString()} chars · ~${Math.ceil(GOLDEN_GPT_CLEAN.length / 4).toLocaleString()} tokens`);

        h.window.setFormatMode("markdown");
        assert.strictEqual(h.elements.compiledOutput.textContent, GOLDEN_GPT_MARKDOWN);
        assert.strictEqual(h.elements.charCountLabel.textContent, `${GOLDEN_GPT_MARKDOWN.length.toLocaleString()} chars · ~${Math.ceil(GOLDEN_GPT_MARKDOWN.length / 4).toLocaleString()} tokens`);
    }],
    ["format toggle preserves extra classes and updates aria-pressed on all 3 pages", () => {
        const hc = createPageHarness("claude");
        hc.elements.formatCleanBtn.classList.add("cursor-pointer", "focus-visible:ring-2");
        hc.elements.formatXmlBtn.classList.add("cursor-pointer", "focus-visible:ring-2");
        hc.triggerDomReady();

        hc.window.setFormatMode("xml");
        assert.strictEqual(hc.elements.formatXmlBtn.classList.contains("cursor-pointer"), true);
        assert.strictEqual(hc.elements.formatXmlBtn.classList.contains("focus-visible:ring-2"), true);
        assert.strictEqual(hc.elements.formatCleanBtn.classList.contains("cursor-pointer"), true);
        assert.strictEqual(hc.elements.formatXmlBtn.getAttribute("aria-pressed"), "true");
        assert.strictEqual(hc.elements.formatCleanBtn.getAttribute("aria-pressed"), "false");
        assert.strictEqual(hc.elements.formatXmlBtn.classList.contains("bg-claude-surfaceHover"), true);
        assert.strictEqual(hc.elements.formatCleanBtn.classList.contains("text-claude-muted"), true);

        const hg = createPageHarness("gemini");
        hg.elements.formatMdBtn.classList.add("focus-visible:ring-2");
        hg.triggerDomReady();
        hg.window.setFormatMode("markdown");
        assert.strictEqual(hg.elements.formatMdBtn.classList.contains("cursor-pointer"), true);
        assert.strictEqual(hg.elements.formatMdBtn.classList.contains("focus-visible:ring-2"), true);
        assert.strictEqual(hg.elements.formatXmlBtn.classList.contains("cursor-pointer"), true);
        assert.strictEqual(hg.elements.formatMdBtn.getAttribute("aria-pressed"), "true");
        assert.strictEqual(hg.elements.formatXmlBtn.getAttribute("aria-pressed"), "false");

        const hgpt = createPageHarness("gpt");
        hgpt.elements.formatMdBtn.classList.add("focus-visible:ring-2");
        hgpt.triggerDomReady();
        hgpt.window.setFormatMode("markdown");
        assert.strictEqual(hgpt.elements.formatMdBtn.classList.contains("cursor-pointer"), true);
        assert.strictEqual(hgpt.elements.formatMdBtn.classList.contains("focus-visible:ring-2"), true);
        assert.strictEqual(hgpt.elements.formatCleanBtn.classList.contains("cursor-pointer"), true);
        assert.strictEqual(hgpt.elements.formatMdBtn.getAttribute("aria-pressed"), "true");
        assert.strictEqual(hgpt.elements.formatCleanBtn.getAttribute("aria-pressed"), "false");
        assert.strictEqual(hgpt.elements.formatMdBtn.classList.contains("bg-gpt-surfaceHover"), true);
        assert.strictEqual(hgpt.elements.formatCleanBtn.classList.contains("text-gpt-muted"), true);
    }],
    ["copyMasterPrompt checks fields instead of placeholder text", async () => {
        const h = createPageHarness("claude");
        h.triggerDomReady();
        h.window.clearAllFields();
        await h.window.copyMasterPrompt();
        assert.strictEqual(h.copiedTexts.length, 0);
        assert.strictEqual(h.elements.statusMessage.textContent, "Nothing to copy yet. Generate or enter a prompt first.");

        h.elements["field-role"].value = "Your architected Claude prompt custom text";
        h.window.updateCombinedPrompt();
        await h.window.copyMasterPrompt();
        assert.strictEqual(h.copiedTexts.length, 1);
        assert.strictEqual(h.copiedTexts[0], "Your architected Claude prompt custom text");
    }],
    ["Ctrl+Enter calls stubbed PA.generateStructuredPrompt once and fills fields", async () => {
        const h = createPageHarness("claude");
        h.triggerDomReady();
        h.elements.simplePromptInput.value = "Build a CLI tool";

        let callCount = 0;
        let resolveFirst;
        h.window.PA.generateStructuredPrompt = () => {
            callCount += 1;
            return new Promise((resolve) => { resolveFirst = resolve; });
        };

        let prevented = false;
        h.elements.simplePromptInput.dispatch("keydown", {
            ctrlKey: true,
            key: "Enter",
            preventDefault() { prevented = true; }
        });
        assert.strictEqual(prevented, true);
        assert.strictEqual(callCount, 1);
        assert.strictEqual(h.elements.generateBtn.disabled, true);

        // Concurrent call while disabled is ignored
        h.window.architectPrompt();
        assert.strictEqual(callCount, 1);

        resolveFirst({
            role: "R1",
            task: "T1",
            context: "C1",
            reasoning: "Re1",
            stopConditions: "S1",
            output: "O1"
        });
        await new Promise(r => setImmediate(r));

        assert.strictEqual(h.elements["field-role"].value, "R1");
        assert.strictEqual(h.elements["field-stop"].value, "S1");
        assert.strictEqual(h.elements.generateBtn.disabled, false);
        assert.ok(h.elements.compiledOutput.textContent.includes("R1"));
    }],
    ["DEFAULT_CONFIG and getConfig are not exposed on window.PA", () => {
        const h = createPageHarness("claude");
        assert.strictEqual(h.window.PA.DEFAULT_CONFIG, undefined);
        assert.strictEqual(h.window.PA.getConfig, undefined);
    }],
    ["HTML initial compiledOutput matches emptyText after clearAllFields", () => {
        for (const [page, file] of Object.entries(PAGES)) {
            const html = fs.readFileSync(path.join(ROOT, file), "utf8");
            const m = html.match(/<pre id="compiledOutput"[^>]*>([\s\S]*?)<\/pre>/);
            assert.ok(m, `compiledOutput <pre> not found in ${file}`);
            const h = createPageHarness(page);
            h.triggerDomReady();
            h.window.clearAllFields();
            assert.strictEqual(h.elements.compiledOutput.textContent, m[1]);
        }
    }],
    ["downloadMasterPrompt creates markdown Blob, revokes URL, and handles empty state on claude", () => {
        const h = createPageHarness("claude");
        h.triggerDomReady();
        assert.strictEqual(h.elements.charCountLabel.getAttribute("title"), "Rough estimate: 1 token ≈ 4 characters");

        h.window.downloadMasterPrompt();
        assert.strictEqual(h.createdBlobs.length, 1);
        assert.strictEqual(h.createdBlobs[0].text, h.elements.compiledOutput.textContent);
        assert.strictEqual(h.createdBlobs[0].type, "text/markdown;charset=utf-8");
        assert.strictEqual(h.createdAnchors.length, 1);
        assert.strictEqual(h.createdAnchors[0].clicked, true);
        assert.match(h.createdAnchors[0].download, /^claude-master-prompt-\d{4}-\d{2}-\d{2}\.md$/);
        assert.strictEqual(h.revokedUrls.length, 0);
        assert.strictEqual(h.pendingTimers.length, 1);
        assert.strictEqual(h.pendingTimers[0].ms, 1000);
        h.runTimers();
        assert.strictEqual(h.revokedUrls.length, 1);
        assert.strictEqual(h.revokedUrls[0], h.createdUrls[0].url);

        h.window.clearAllFields();
        assert.strictEqual(h.elements.charCountLabel.textContent, "0 chars · ~0 tokens");
        h.window.downloadMasterPrompt();
        assert.strictEqual(h.createdBlobs.length, 1);
        assert.strictEqual(h.pendingTimers.length, 0);
        assert.strictEqual(h.revokedUrls.length, 1);
        assert.strictEqual(h.elements.statusMessage.textContent, "Nothing to download yet. Generate or enter a prompt first.");
    }],
    ["downloadMasterPrompt creates markdown Blob, revokes URL, and handles empty state on gemini", () => {
        const h = createPageHarness("gemini");
        h.triggerDomReady();
        assert.strictEqual(h.elements.charCountLabel.getAttribute("title"), "Rough estimate: 1 token ≈ 4 characters");

        h.window.downloadMasterPrompt();
        assert.strictEqual(h.createdBlobs.length, 1);
        assert.strictEqual(h.createdBlobs[0].text, h.elements.compiledOutput.textContent);
        assert.strictEqual(h.createdBlobs[0].type, "text/markdown;charset=utf-8");
        assert.strictEqual(h.createdAnchors.length, 1);
        assert.strictEqual(h.createdAnchors[0].clicked, true);
        assert.match(h.createdAnchors[0].download, /^gemini-master-prompt-\d{4}-\d{2}-\d{2}\.md$/);
        assert.strictEqual(h.revokedUrls.length, 0);
        assert.strictEqual(h.pendingTimers.length, 1);
        assert.strictEqual(h.pendingTimers[0].ms, 1000);
        h.runTimers();
        assert.strictEqual(h.revokedUrls.length, 1);
        assert.strictEqual(h.revokedUrls[0], h.createdUrls[0].url);

        h.window.clearAllFields();
        assert.strictEqual(h.elements.charCountLabel.textContent, "0 chars · ~0 tokens");
        h.window.downloadMasterPrompt();
        assert.strictEqual(h.createdBlobs.length, 1);
        assert.strictEqual(h.pendingTimers.length, 0);
        assert.strictEqual(h.revokedUrls.length, 1);
        assert.strictEqual(h.elements.statusMessage.textContent, "Nothing to download yet. Generate or enter a prompt first.");
    }],
    ["downloadMasterPrompt and copyMasterPrompt handle populated and empty state on gpt", async () => {
        const h = createPageHarness("gpt");
        h.triggerDomReady();
        assert.strictEqual(h.elements.charCountLabel.getAttribute("title"), "Rough estimate: 1 token ≈ 4 characters");

        h.window.downloadMasterPrompt();
        assert.strictEqual(h.createdBlobs.length, 1);
        assert.strictEqual(h.createdBlobs[0].text, GOLDEN_GPT_CLEAN);
        assert.strictEqual(h.createdBlobs[0].type, "text/markdown;charset=utf-8");
        assert.strictEqual(h.createdAnchors.length, 1);
        assert.strictEqual(h.createdAnchors[0].clicked, true);
        assert.match(h.createdAnchors[0].download, /^gpt-master-prompt-\d{4}-\d{2}-\d{2}\.md$/);
        h.runTimers();
        assert.strictEqual(h.revokedUrls.length, 1);

        h.window.clearAllFields();
        assert.strictEqual(h.elements.compiledOutput.textContent, "Your architected GPT-5.1 prompt will appear here once generated or edited...");
        assert.strictEqual(h.elements.compiledOutput.classList.contains("text-gpt-muted"), true);
        assert.strictEqual(h.elements.charCountLabel.textContent, "0 chars · ~0 tokens");

        h.window.downloadMasterPrompt();
        assert.strictEqual(h.createdBlobs.length, 1);
        assert.strictEqual(h.elements.statusMessage.textContent, "Nothing to download yet. Generate or enter a prompt first.");

        await h.window.copyMasterPrompt();
        assert.strictEqual(h.copiedTexts.length, 0);
        assert.strictEqual(h.elements.statusMessage.textContent, "Nothing to copy yet. Generate or enter a prompt first.");
    }],
    ["showStatus works for arbitrary theme and clears prior theme classes", () => {
        const h = createPageHarness("gpt");
        h.window.PA.showStatus("hi", "info", "gpt");
        assert.strictEqual(h.elements.statusBanner.classList.contains("bg-gpt-surface"), true);
        assert.strictEqual(h.elements.statusBanner.classList.contains("border-gpt-border"), true);
        assert.strictEqual(h.elements.statusBanner.classList.contains("text-gpt-text"), true);

        h.window.PA.showStatus("err", "error", "gpt");
        assert.strictEqual(h.elements.statusBanner.classList.contains("bg-gpt-surface"), false);
        assert.strictEqual(h.elements.statusBanner.classList.contains("bg-red-950/50"), true);
    }],
    ["navigation links connect index and all anatomy pages", () => {
        const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
        for (const file of Object.values(PAGES)) {
            assert.ok(indexHtml.includes(`href="${file}"`), `index.html missing link to ${file}`);
        }
        for (const [page, file] of Object.entries(PAGES)) {
            const html = fs.readFileSync(path.join(ROOT, file), "utf8");
            assert.ok(html.includes('href="index.html"'), `${file} missing link to index.html`);
            for (const [otherPage, otherFile] of Object.entries(PAGES)) {
                if (otherPage !== page) {
                    assert.ok(html.includes(`href="${otherFile}"`), `${file} missing link to ${otherFile}`);
                }
            }
        }
    }],
    ["data-action delegated buttons and textareas work on all 4 pages", () => {
        const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
        assert.strictEqual(/\sdata-action=/.test(indexHtml), false);

        for (const [page, file] of Object.entries(PAGES)) {
            const html = fs.readFileSync(path.join(ROOT, file), "utf8");
            const h = createPageHarness(page);
            h.triggerDomReady();

            function makeActionTarget(action, extra = {}, viaChild = false) {
                const el = {
                    getAttribute(name) {
                        if (name === "data-action") return action;
                        return Object.prototype.hasOwnProperty.call(extra, name) ? extra[name] : null;
                    },
                    closest(sel) {
                        return sel === "[data-action]" ? el : null;
                    }
                };
                if (!viaChild) return el;
                return {
                    closest(sel) {
                        return sel === "[data-action]" ? el : null;
                    }
                };
            }

            // quick-idea buttons from HTML
            const ideaMatches = [...html.matchAll(/data-action="quick-idea"\s+data-idea="([^"]+)"/g)];
            assert.ok(ideaMatches.length >= 3, `${file} should have quick-idea buttons`);
            h.dispatchDoc("click", { target: makeActionTarget("quick-idea", { "data-idea": ideaMatches[0][1] }, true) });
            assert.strictEqual(h.elements.simplePromptInput.value, ideaMatches[0][1]);

            // clear-all
            h.dispatchDoc("click", { target: makeActionTarget("clear-all") });
            assert.strictEqual(h.elements.simplePromptInput.value, "");

            // load-example
            h.dispatchDoc("click", { target: makeActionTarget("load-example", {}, true) });
            assert.ok(h.elements.compiledOutput.textContent.length > 0);

            // update-prompt textarea input
            const firstFieldId = page === "claude" ? "field-role" : "field-role";
            h.elements[firstFieldId].value = "Updated via data-action";
            h.dispatchDoc("input", { target: makeActionTarget("update-prompt") });
            assert.ok(h.elements.compiledOutput.textContent.includes("Updated via data-action"));

            // set-format
            const altFormat = page === "gemini" ? "markdown" : (page === "claude" ? "xml" : "markdown");
            h.dispatchDoc("click", { target: makeActionTarget("set-format", { "data-format": altFormat }) });
            assert.ok(h.elements.compiledOutput.textContent.includes(altFormat === "xml" ? "<role>" : "## Role"));

            // copy-prompt & download-prompt & hide-status
            h.dispatchDoc("click", { target: makeActionTarget("copy-prompt") });
            h.dispatchDoc("click", { target: makeActionTarget("download-prompt") });
            assert.strictEqual(h.createdAnchors.length, 1);
            h.dispatchDoc("click", { target: makeActionTarget("hide-status") });
            assert.strictEqual(h.elements.statusBanner.classList.contains("hidden"), true);
        }
    }],
    ["page-specific emptyText, copySuccessMessage, architectSuccessMessage, and generateBtnLabel on all 3 pages", async () => {
        const expected = {
            claude: {
                emptyText: "Your architected Claude prompt will appear here once generated or edited...",
                copyMsg: "Claude prompt copied to clipboard!",
                architectMsg: "Claude prompt architected across all 6 structural layers!",
                btnLabel: "Architect Claude Prompt",
                stub: { role: "R", task: "T", context: "C", reasoning: "Re", stopConditions: "S", output: "O" }
            },
            gemini: {
                emptyText: "Your architected Gemini prompt will appear here once generated or edited...",
                copyMsg: "Gemini prompt copied to clipboard!",
                architectMsg: "Gemini prompt architected across all 3 structural zones!",
                btnLabel: "Architect Gemini Prompt",
                stub: { role: "R", constraints: "Co", outputFormat: "O", context: "C", task: "T", finalInstruction: "F" }
            },
            gpt: {
                emptyText: "Your architected GPT-5.1 prompt will appear here once generated or edited...",
                copyMsg: "GPT-5.1 prompt copied to clipboard!",
                architectMsg: "GPT-5.1 prompt architected across all 8 layers!",
                btnLabel: "Architect GPT-5.1 Prompt",
                stub: { role: "R", objective: "Ob", scope: "Sc", tone: "To", structure: "St", tools: "Tl", verbosity: "V", closing: "Cl" }
            }
        };
        for (const [page, exp] of Object.entries(expected)) {
            const h = createPageHarness(page);
            h.triggerDomReady();
            h.window.clearAllFields();
            assert.strictEqual(h.elements.compiledOutput.textContent, exp.emptyText);

            h.elements.simplePromptInput.value = "Build something";
            h.window.PA.generateStructuredPrompt = async () => exp.stub;
            await h.window.architectPrompt();
            assert.strictEqual(h.elements.statusMessage.textContent, exp.architectMsg);
            assert.strictEqual(h.elements.generateBtnText.textContent, exp.btnLabel);

            await h.window.copyMasterPrompt();
            await new Promise(r => setImmediate(r));
            assert.strictEqual(h.elements.statusMessage.textContent, exp.copyMsg);
        }
    }],
    ["index.html links to all 3 pages, #anatomies, #how, and LICENSE", () => {
        const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
        for (const href of ["claude.html", "gemini.html", "gpt.html", "#anatomies", "#how", "LICENSE"]) {
            assert.ok(indexHtml.includes(`href="${href}"`), `index.html missing href="${href}"`);
        }
    }],
    ["js/pages/index.js navigates on 1/2/3 and ignores typing targets and modifiers", () => {
        const docListeners = {};
        const ctx = {
            window: { location: { href: "index.html" } },
            document: {
                addEventListener(evt, fn) {
                    docListeners[evt] = docListeners[evt] || [];
                    docListeners[evt].push(fn);
                }
            }
        };
        vm.createContext(ctx);
        const code = fs.readFileSync(path.join(ROOT, "js", "pages", "index.js"), "utf8");
        vm.runInContext(code, ctx);
        assert.ok((docListeners.keydown || []).length === 1, "index.js should register one keydown listener");

        const fire = (e) => docListeners.keydown.forEach(fn => fn(e));

        fire({ key: "1", target: { tagName: "BODY" } });
        assert.strictEqual(ctx.window.location.href, "claude.html");
        fire({ key: "2", target: { tagName: "BODY" } });
        assert.strictEqual(ctx.window.location.href, "gemini.html");
        fire({ key: "3", target: { tagName: "BODY" } });
        assert.strictEqual(ctx.window.location.href, "gpt.html");

        // Ignored inside inputs/textareas/selects/contentEditable or with modifiers
        ctx.window.location.href = "index.html";
        for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
            fire({ key: "1", target: { tagName } });
            assert.strictEqual(ctx.window.location.href, "index.html");
        }
        fire({ key: "2", target: { tagName: "DIV", isContentEditable: true } });
        assert.strictEqual(ctx.window.location.href, "index.html");
        fire({ key: "1", ctrlKey: true, target: { tagName: "BODY" } });
        fire({ key: "2", metaKey: true, target: { tagName: "BODY" } });
        fire({ key: "3", altKey: true, target: { tagName: "BODY" } });
        assert.strictEqual(ctx.window.location.href, "index.html");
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
