// Verifies DESIGN.md front matter, CSS token parity, {colors.x} refs, component classes, and section order.
const fs = require("fs");
const path = require("path");

const { ROOT } = require("../helpers/harness");
const { isForbiddenAsset, collectAllowedAssets } = require("../../tools/assets");

const targetRoot = process.env.PA_DESIGN_TEST_ROOT ? path.resolve(process.env.PA_DESIGN_TEST_ROOT) : ROOT;
const MAX_DESIGN_BYTES = 24000;
const CANONICAL_SECTIONS = [
    "Overview",
    "Colors",
    "Typography",
    "Layout",
    "Elevation & Depth",
    "Shapes",
    "Components",
    "Do's and Don'ts",
    "Responsive Behavior",
    "Agent Prompt Guide"
];
const DIM_RE = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem)$/;
const NUM_RE = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
const ALLOWED_COMPONENT_KEYS = new Set([
    "backgroundColor",
    "textColor",
    "typography",
    "rounded",
    "padding",
    "size",
    "height",
    "width"
]);

let failed = 0;

function report(name, problems) {
    if (problems.length === 0) {
        console.log(`PASS ${name}`);
        return;
    }
    failed += 1;
    console.log(`FAIL ${name}`);
    for (const p of problems) {
        console.log(`  ${p}`);
    }
}

function unquote(val) {
    const t = val.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
        return t.slice(1, -1);
    }
    return t;
}

function stripYamlComment(line) {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inDouble) inSingle = !inSingle;
        else if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
            return line.slice(0, i);
        }
    }
    return line;
}

function parseDesignFrontmatter(text) {
    const startMatch = text.match(/^---\r?\n/);
    if (!startMatch) return null;
    const rest = text.slice(startMatch[0].length);
    const endMatch = rest.match(/\r?\n---(?:\r?\n|$)/);
    if (!endMatch) return null;

    const yamlBlock = rest.slice(0, endMatch.index);
    const root = {};
    let l1Key = null;
    let l2Key = null;

    for (const rawLine of yamlBlock.split(/\r?\n/)) {
        const line = stripYamlComment(rawLine);
        if (!line.trim()) continue;
        const indent = line.match(/^(\s*)/)[1].length;
        const trimmed = line.trim();
        const m = trimmed.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
        if (!m) continue;
        const key = m[1];
        const val = m[2].trim();

        if (indent === 0) {
            l2Key = null;
            if (val === "") {
                root[key] = {};
                l1Key = key;
            } else {
                root[key] = unquote(val);
                l1Key = null;
            }
        } else if (indent === 2 && l1Key && typeof root[l1Key] === "object") {
            if (val === "") {
                root[l1Key][key] = {};
                l2Key = key;
            } else {
                root[l1Key][key] = unquote(val);
                l2Key = null;
            }
        } else if (indent >= 4 && l1Key && l2Key && typeof root[l1Key][l2Key] === "object") {
            root[l1Key][l2Key][key] = unquote(val);
        }
    }

    return { data: root, body: rest.slice(endMatch.index + endMatch[0].length) };
}

function normColor(val) {
    return String(val || "").trim().toLowerCase().replace(/\s*,\s*/g, ", ");
}

function extractCssVars(cssText) {
    const vars = new Map();
    for (const m of cssText.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
        vars.set(m[1].toLowerCase(), m[2].trim());
    }
    return vars;
}

const designPath = path.join(targetRoot, "DESIGN.md");
if (!fs.existsSync(designPath)) {
    report("DESIGN.md exists", ["DESIGN.md does not exist"]);
    process.exit(1);
}

const designText = fs.readFileSync(designPath, "utf8");
const size = Buffer.byteLength(designText, "utf8");
report("DESIGN.md size <= 24000 bytes", size <= MAX_DESIGN_BYTES ? [] : [`DESIGN.md is ${size} bytes (max ${MAX_DESIGN_BYTES})`]);

const parsed = parseDesignFrontmatter(designText);
const fmProblems = [];
if (!parsed) {
    fmProblems.push("missing or invalid YAML front matter");
} else {
    const { data } = parsed;
    if (data.version !== "alpha") fmProblems.push(`expected version: "alpha", got "${data.version || ""}"`);
    if (data.name !== "Prompt Architect") fmProblems.push(`expected name: "Prompt Architect", got "${data.name || ""}"`);
    for (const req of ["colors", "typography", "components"]) {
        if (!data[req] || typeof data[req] !== "object" || Object.keys(data[req]).length === 0) {
            fmProblems.push(`missing or empty front matter section: ${req}`);
        }
    }
}
report("DESIGN.md front matter schema", fmProblems);

if (parsed) {
    const { data, body } = parsed;
    const colors = data.colors || {};

    // Theme colour sync
    const themeProblems = [];
    for (const page of ["claude", "gemini", "gpt"]) {
        const themePath = path.join(targetRoot, "css", "themes", `${page}.css`);
        const themeVars = extractCssVars(fs.readFileSync(themePath, "utf8"));
        const expectedKeys = new Set();
        for (const [cssVar, cssVal] of themeVars.entries()) {
            const name = cssVar.slice(2);
            if (/^(accent|accent-text|orb-hi|orb-mid|orb-lo|sec-.+)$/.test(name)) {
                const key = `${page}-${name}`;
                expectedKeys.add(key);
                if (!Object.prototype.hasOwnProperty.call(colors, key)) {
                    themeProblems.push(`missing ${key} in DESIGN.md colors`);
                } else if (normColor(colors[key]) !== normColor(cssVal)) {
                    themeProblems.push(`${key}: DESIGN.md has "${colors[key]}", css/themes/${page}.css has "${cssVal}"`);
                }
            }
        }
        const prefixRe = new RegExp(`^${page}-(?:accent|accent-text|orb-|sec-)`);
        for (const key of Object.keys(colors)) {
            if (prefixRe.test(key) && !expectedKeys.has(key)) {
                themeProblems.push(`stale key ${key} in DESIGN.md not found in css/themes/${page}.css`);
            }
        }
    }
    report("theme tokens match css/themes/*.css", themeProblems);

    // Shared neutrals & tones sync
    const sharedProblems = [];
    const claudeVars = extractCssVars(fs.readFileSync(path.join(targetRoot, "css", "themes", "claude.css"), "utf8"));
    const uiVars = extractCssVars(fs.readFileSync(path.join(targetRoot, "css", "ui.css"), "utf8"));
    const sharedPairs = [
        ["bg", claudeVars.get("--bg")],
        ["surface", claudeVars.get("--surface")],
        ["surface-2", claudeVars.get("--surface-2")],
        ["border", claudeVars.get("--border")],
        ["text", claudeVars.get("--text")],
        ["muted", claudeVars.get("--muted")],
        ["headline-muted", uiVars.get("--text-headline-muted")],
        ["border-strong", uiVars.get("--border-strong")],
        ["glass-nav", uiVars.get("--glass-nav")],
        ["glass-card", uiVars.get("--glass-card")],
        ["glass-card-focus", uiVars.get("--glass-card-focus")],
        ["glass-inset", uiVars.get("--glass-inset")],
        ["glass-panel", uiVars.get("--glass-panel")],
        ["tone-success-bg", uiVars.get("--tone-success-bg")],
        ["tone-success-border", uiVars.get("--tone-success-border")],
        ["tone-success-text", uiVars.get("--tone-success-text")],
        ["tone-warning-bg", uiVars.get("--tone-warning-bg")],
        ["tone-warning-border", uiVars.get("--tone-warning-border")],
        ["tone-warning-text", uiVars.get("--tone-warning-text")],
        ["tone-error-bg", uiVars.get("--tone-error-bg")],
        ["tone-error-border", uiVars.get("--tone-error-border")],
        ["tone-error-text", uiVars.get("--tone-error-text")]
    ];
    for (const [key, cssVal] of sharedPairs) {
        if (!cssVal) {
            sharedProblems.push(`missing CSS source token for ${key}`);
        } else if (!Object.prototype.hasOwnProperty.call(colors, key)) {
            sharedProblems.push(`missing shared color ${key} in DESIGN.md`);
        } else if (normColor(colors[key]) !== normColor(cssVal)) {
            sharedProblems.push(`${key}: DESIGN.md has "${colors[key]}", CSS has "${cssVal}"`);
        }
    }
    report("shared neutrals & tones match ui.css / themes", sharedProblems);

    // Token references resolve
    const refProblems = [];
    for (const sectionName of ["components", "typography"]) {
        const sec = data[sectionName] || {};
        for (const [compName, compVal] of Object.entries(sec)) {
            if (!compVal || typeof compVal !== "object") continue;
            for (const [prop, val] of Object.entries(compVal)) {
                for (const m of String(val).matchAll(/\{([a-z0-9_-]+)\.([a-z0-9_-]+)\}/gi)) {
                    const [, group, key] = m;
                    if (!data[group] || !Object.prototype.hasOwnProperty.call(data[group], key)) {
                        refProblems.push(`${sectionName}.${compName}.${prop}: unresolved reference {${group}.${key}}`);
                    }
                }
            }
        }
    }
    report("all {group.key} token references resolve", refProblems);

    // Typography dimensions match spec
    const typoDimProblems = [];
    for (const [styleName, styleVal] of Object.entries(data.typography || {})) {
        if (!styleVal || typeof styleVal !== "object") continue;
        if (styleVal.fontSize !== undefined && !DIM_RE.test(String(styleVal.fontSize))) {
            typoDimProblems.push(`typography.${styleName}.fontSize: "${styleVal.fontSize}" is not a valid <number>(px|em|rem) dimension`);
        }
        if (styleVal.letterSpacing !== undefined && !DIM_RE.test(String(styleVal.letterSpacing))) {
            typoDimProblems.push(`typography.${styleName}.letterSpacing: "${styleVal.letterSpacing}" is not a valid <number>(px|em|rem) dimension`);
        }
        if (styleVal.fontWeight !== undefined && !NUM_RE.test(String(styleVal.fontWeight))) {
            typoDimProblems.push(`typography.${styleName}.fontWeight: "${styleVal.fontWeight}" must be a number`);
        }
        if (styleVal.lineHeight !== undefined && !NUM_RE.test(String(styleVal.lineHeight)) && !DIM_RE.test(String(styleVal.lineHeight))) {
            typoDimProblems.push(`typography.${styleName}.lineHeight: "${styleVal.lineHeight}" must be a number or <number>(px|em|rem) dimension`);
        }
    }
    report("typography dimensions match spec", typoDimProblems);

    // Component keys match spec whitelist
    const compKeyProblems = [];
    for (const [compName, compVal] of Object.entries(data.components || {})) {
        if (!compVal || typeof compVal !== "object") continue;
        for (const prop of Object.keys(compVal)) {
            if (!ALLOWED_COMPONENT_KEYS.has(prop)) {
                compKeyProblems.push(`components.${compName}.${prop}: not in spec whitelist (${[...ALLOWED_COMPONENT_KEYS].join(", ")})`);
            }
        }
    }
    report("component keys match spec whitelist", compKeyProblems);

    // Canonical sections in order
    const headingProblems = [];
    const headings = [...body.matchAll(/^##\s+(.+)$/gm)].map(m => m[1].trim());
    let cursor = -1;
    for (const req of CANONICAL_SECTIONS) {
        const idx = headings.indexOf(req);
        if (idx === -1) {
            headingProblems.push(`missing section: ## ${req}`);
        } else if (idx <= cursor) {
            headingProblems.push(`section out of order: ## ${req}`);
        } else {
            cursor = idx;
        }
    }
    report("canonical sections appear in order", headingProblems);

    // Component class names exist in css/
    const classProblems = [];
    const compMatch = body.match(/^##\s+Components\s*\r?\n([\s\S]*?)(?=^##\s+|\s*$)/m);
    if (!compMatch) {
        classProblems.push("missing ## Components section");
    } else {
        const cssFiles = [
            "css/ui.css",
            "css/index.css",
            "css/transitions.css",
            "css/themes/claude.css",
            "css/themes/gemini.css",
            "css/themes/gpt.css"
        ];
        const allCss = cssFiles.map(f => fs.readFileSync(path.join(targetRoot, f), "utf8")).join("\n");
        const seenClasses = new Set();
        for (const m of compMatch[1].matchAll(/`([^`]+)`/g)) {
            for (const cm of m[1].matchAll(/\.([a-zA-Z][a-zA-Z0-9_-]*)/g)) {
                seenClasses.add(cm[1]);
            }
        }
        if (seenClasses.size === 0) {
            classProblems.push("no backticked CSS class names found in ## Components");
        }
        for (const cls of seenClasses) {
            const clsRe = new RegExp(`\\.${cls}(?![a-zA-Z0-9_-])`);
            if (!clsRe.test(allCss)) {
                classProblems.push(`class .${cls} in ## Components not found in css/`);
            }
        }
    }
    report("component class names exist in css/", classProblems);
}

// Asset allowlist exclusion
const assetProblems = [];
if (!isForbiddenAsset("DESIGN.md")) {
    assetProblems.push('isForbiddenAsset("DESIGN.md") must return true');
}
if (!process.env.PA_DESIGN_TEST_ROOT) {
    const allowed = collectAllowedAssets(targetRoot);
    if (allowed.files.has("DESIGN.md")) {
        assetProblems.push("DESIGN.md must not be in collectAllowedAssets()");
    }
}
report("DESIGN.md excluded from staged/served assets", assetProblems);

process.exit(failed ? 1 : 0);
