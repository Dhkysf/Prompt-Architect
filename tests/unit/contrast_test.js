const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const { ROOT } = require("../helpers/harness");

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    assert.strictEqual(clean.length, 6, `Expected 6-digit hex, got ${hex}`);
    return [0, 2, 4].map(i => parseInt(clean.slice(i, i + 2), 16));
}

function blend(fg, bg, alpha) {
    return fg.map((c, i) => c * alpha + bg[i] * (1 - alpha));
}

function relativeLuminance([r, g, b]) {
    const lin = v => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(rgb1, rgb2) {
    const l1 = relativeLuminance(rgb1);
    const l2 = relativeLuminance(rgb2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function loadThemeColors(page) {
    const code = fs.readFileSync(path.join(ROOT, "js", "themes", `${page}.js`), "utf8");
    const ctx = { tailwind: {} };
    vm.createContext(ctx);
    vm.runInContext(code, ctx);
    return ctx.tailwind.config.theme.extend.colors[page];
}

function parseFocusBg(page) {
    const css = fs.readFileSync(path.join(ROOT, "css", `${page}.css`), "utf8");
    const m = css.match(/\.section-card:focus-within\s*\{[^}]*background-color:\s*(#[0-9a-fA-F]{6})/);
    assert.ok(m, `Missing .section-card:focus-within background-color in css/${page}.css`);
    return m[1];
}

const rows = [];
function check(page, item, fgHex, alpha, bgName, bgHex, minRatio = 4.5) {
    const fgRgb = blend(hexToRgb(fgHex), hexToRgb(bgHex), alpha);
    const ratio = contrastRatio(fgRgb, hexToRgb(bgHex));
    const fgLabel = alpha < 1 ? `${fgHex}/${Math.round(alpha * 100)}` : fgHex;
    rows.push({
        page,
        item,
        fg: fgLabel,
        bg: `${bgName} (${bgHex})`,
        ratio: ratio.toFixed(2),
        pass: ratio >= minRatio
    });
}

for (const page of ["gemini", "gpt"]) {
    const colors = loadThemeColors(page);
    const focusHex = parseFocusBg(page);
    const html = fs.readFileSync(path.join(ROOT, `${page}.html`), "utf8");

    const bgs = [
        ["bg", colors.bg],
        ["surface", colors.surface],
        ["focus", focusHex]
    ];

    // 1. Base text and muted tokens
    for (const token of ["text", "muted"]) {
        for (const [bgName, bgHex] of bgs) {
            check(page, `token:${token}`, colors[token], 1, bgName, bgHex);
        }
    }

    // 2. Section card labels and nested <span ...> badges
    const labelRe = /<label\s+for="(field-[^"]+)"[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/label>/gi;
    const textTokenRe = new RegExp(`text-${page}-([a-zA-Z]+)(?:/(\\d+))?`);
    for (const m of html.matchAll(labelRe)) {
        const [, fieldId, labelClass, inner] = m;
        const tm = labelClass.match(textTokenRe);
        assert.ok(tm, `Missing text-${page}-* token on label for ${fieldId} in ${page}.html`);
        const labelToken = tm[1];
        const labelAlpha = tm[2] ? Number(tm[2]) / 100 : 1;
        assert.ok(colors[labelToken], `Unknown color token ${labelToken} in ${page}.js`);

        for (const [bgName, bgHex] of [["surface", colors.surface], ["focus", focusHex]]) {
            check(page, `label:${fieldId}`, colors[labelToken], labelAlpha, bgName, bgHex);
        }

        const spanRe = /<span\s+class="([^"]*)"[^>]*>([\s\S]*?)<\/span>/gi;
        for (const sm of inner.matchAll(spanRe)) {
            const [, spanClass, spanText] = sm;
            const stm = spanClass.match(textTokenRe);
            const spanToken = stm ? stm[1] : labelToken;
            let spanAlpha = stm && stm[2] ? Number(stm[2]) / 100 : 1;
            const op = spanClass.match(/\bopacity-(\d+)\b/);
            if (op) spanAlpha *= Number(op[1]) / 100;
            assert.ok(colors[spanToken], `Unknown color token ${spanToken} in ${page}.js`);

            for (const [bgName, bgHex] of [["surface", colors.surface], ["focus", focusHex]]) {
                check(page, `badge:${fieldId}:${spanText.trim()}`, colors[spanToken], spanAlpha, bgName, bgHex);
            }
        }
    }

    // 3. Placeholders on inputs and textareas
    const phRe = /<(?:input|textarea)\b[^>]*class="([^"]*)"[^>]*>/gi;
    const phTokenRe = new RegExp(`placeholder-${page}-([a-zA-Z]+)(?:/(\\d+))?`);
    const seenPh = new Set();
    for (const m of html.matchAll(phRe)) {
        const cls = m[1];
        const pm = cls.match(phTokenRe);
        if (!pm) continue;
        const token = pm[1];
        const alpha = pm[2] ? Number(pm[2]) / 100 : 1;
        assert.ok(colors[token], `Unknown placeholder token ${token} in ${page}.js`);

        const targetBgs = cls.includes(`bg-${page}-bg`)
            ? [["bg", colors.bg]]
            : [["surface", colors.surface], ["focus", focusHex]];

        for (const [bgName, bgHex] of targetBgs) {
            const key = `${pm[0]}@${bgName}`;
            if (seenPh.has(key)) continue;
            seenPh.add(key);
            check(page, pm[0], colors[token], alpha, bgName, bgHex);
        }
    }
}

// 4. Landing page (index.html / css/index.css) text tokens on real backgrounds
const indexCss = fs.readFileSync(path.join(ROOT, "css", "index.css"), "utf8");
const rootBlock = indexCss.match(/:root\s*\{([\s\S]*?)\}/);
assert.ok(rootBlock, "Missing :root block in css/index.css");
const idxTokens = {};
for (const m of rootBlock[1].matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    idxTokens[m[1]] = m[2];
}
for (const req of ["--bg", "--surface", "--surface-chip", "--text", "--text-headline-muted", "--text-secondary", "--text-muted"]) {
    assert.ok(idxTokens[req], `Missing ${req} hex token in css/index.css`);
}
const idxBgs = [["bg", idxTokens["--bg"]], ["surface", idxTokens["--surface"]], ["chip", idxTokens["--surface-chip"]]];
for (const token of ["--text", "--text-secondary", "--text-muted"]) {
    for (const [bgName, bgHex] of idxBgs) {
        check("index", `token:${token}`, idxTokens[token], 1, bgName, bgHex, 4.5);
    }
}
check("index", "token:--text-headline-muted (3:1 large)", idxTokens["--text-headline-muted"], 1, "bg", idxTokens["--bg"], 3.0);

// 5. New design system tokens (css/themes/*.css + css/ui.css glass surfaces)
const uiCss = fs.readFileSync(path.join(ROOT, "css", "ui.css"), "utf8");
const glassTokens = {};
for (const m of uiCss.matchAll(/(--glass-[a-z0-9-]+)\s*:\s*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)\s*;/g)) {
    glassTokens[m[1]] = { rgb: [Number(m[2]), Number(m[3]), Number(m[4])], alpha: Number(m[5]) };
}
for (const req of ["--glass-nav", "--glass-card", "--glass-card-focus", "--glass-inset", "--glass-panel"]) {
    assert.ok(glassTokens[req], `Missing ${req} rgba() token in css/ui.css`);
}
assert.ok(glassTokens["--glass-panel"].alpha >= 0.96, `Expected --glass-panel alpha >= 0.96, got ${glassTokens["--glass-panel"].alpha}`);

function rgbToHex([r, g, b]) {
    return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}

for (const page of ["claude", "gemini", "gpt"]) {
    const themeCss = fs.readFileSync(path.join(ROOT, "css", "themes", `${page}.css`), "utf8");
    const themeTokens = {};
    for (const m of themeCss.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
        themeTokens[m[1]] = m[2];
    }
    const bgHex = themeTokens["--bg"];
    assert.ok(bgHex, `Missing --bg in css/themes/${page}.css`);
    const bgRgb = hexToRgb(bgHex);

    const surfaces = [
        ["ds:bg", bgHex],
        ["ds:surface", themeTokens["--surface"]],
        ["ds:surface-2", themeTokens["--surface-2"]],
        ["ds:--glass-panel-opaque", rgbToHex(glassTokens["--glass-panel"].rgb)]
    ];
    for (const [gName, gVal] of Object.entries(glassTokens)) {
        surfaces.push([`ds:${gName}`, rgbToHex(blend(gVal.rgb, bgRgb, gVal.alpha))]);
    }

    const fgTokens = ["--text", "--muted", "--accent-text", ...Object.keys(themeTokens).filter(k => /^--sec-.*-text$/.test(k))];
    for (const fg of fgTokens) {
        assert.ok(themeTokens[fg], `Missing ${fg} in css/themes/${page}.css`);
        for (const [sName, sHex] of surfaces) {
            check(page, `ds:${fg}`, themeTokens[fg], 1, sName, sHex, 4.5);
        }
    }
}

const cols = {
    page: Math.max(4, ...rows.map(r => r.page.length)),
    item: Math.max(4, ...rows.map(r => r.item.length)),
    fg: Math.max(2, ...rows.map(r => r.fg.length)),
    bg: Math.max(2, ...rows.map(r => r.bg.length)),
    ratio: 5
};

const fmt = r => [
    r.page.padEnd(cols.page),
    r.item.padEnd(cols.item),
    r.fg.padEnd(cols.fg),
    r.bg.padEnd(cols.bg),
    r.ratio.padStart(cols.ratio),
    r.pass ? "PASS" : "FAIL"
].join(" | ");

console.log(fmt({ page: "page", item: "item", fg: "fg", bg: "bg", ratio: "ratio", pass: true }).replace(/PASS$/, "status"));
console.log("-".repeat(cols.page + cols.item + cols.fg + cols.bg + cols.ratio + 19));
for (const r of rows) console.log(fmt(r));

const failed = rows.filter(r => !r.pass);
console.log(`\n${rows.length} checks, ${failed.length} failed`);
if (failed.length > 0) process.exit(1);
