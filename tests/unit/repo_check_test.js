// Replaces the git grep checks from AGENTS.md section 6 so they run without git.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const { ROOT: root, PAGES } = require("../helpers/harness");
const { collectAllowedAssets } = require("../../tools/assets");
const skipDirs = new Set([".git", ".codegraph", "node_modules"]);
const skipRelDirs = new Set(["src-tauri/target", "src-tauri/dist", "src-tauri/gen"]);
const binaryExts = new Set([".png", ".ico", ".icns", ".woff2"]);
let failed = 0;

function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (!skipDirs.has(entry.name) && !skipRelDirs.has(rel(full))) out.push(...walk(full));
        } else if (entry.isFile()) {
            if (dir === root && entry.name.toLowerCase() === "config.js") continue;
            out.push(full);
        }
    }
    return out;
}

function rel(file) {
    return path.relative(root, file).split(path.sep).join("/");
}

function report(name, problems) {
    if (problems.length === 0) {
        console.log(`PASS ${name}`);
        return;
    }
    failed += 1;
    console.log(`FAIL ${name}`);
    for (const p of problems) console.log(`  ${p}`);
}

const files = walk(root);
const htmlFiles = files.filter(f => f.endsWith(".html"));

const expectedHtml = [...Object.values(PAGES), "index.html"];
const actualHtml = htmlFiles.map(rel).sort();
const htmlProblems = expectedHtml.filter(f => !actualHtml.includes(f)).map(f => `missing ${f}`);
report(`HTML files found (${actualHtml.length})`, htmlProblems);

// 1. No API keys in tracked files
const keyRe = /AIza[0-9A-Za-z_-]{35}|sk-or-v1-[0-9a-f]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9_-]{20,}|fw_[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}/;
const keyProblems = [];
for (const file of files) {
    if (binaryExts.has(path.extname(file).toLowerCase())) continue;
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
        if (keyRe.test(lines[i])) keyProblems.push(`${rel(file)}:${i + 1}`);
    }
}
report("no API keys in tracked files", keyProblems);

// 2. No CDN URLs in HTML (and no Google Fonts)
const cdnRe = /cdn\.tailwindcss\.com|unpkg\.com|jsdelivr\.net|img\.shields\.io/;
const gfontsRe = /fonts\.googleapis\.com|fonts\.gstatic\.com/;
const cdnProblems = [];
for (const file of htmlFiles) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
        if (cdnRe.test(lines[i]) || gfontsRe.test(lines[i])) {
            cdnProblems.push(`${rel(file)}:${i + 1}`);
        }
    }
}
report("no CDN URLs in HTML", cdnProblems);

// 3. Local script/link/img/a files exist (including <link rel="stylesheet">)
const refRe = /<(?:script|link|img|a)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
const refProblems = [];
for (const html of htmlFiles) {
    const text = fs.readFileSync(html, "utf8");
    for (const m of text.matchAll(refRe)) {
        const raw = m[1];
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) continue;
        const clean = raw.split(/[?#]/)[0];
        if (path.basename(clean).toLowerCase() === "config.js") continue;
        const target = path.resolve(path.dirname(html), clean);
        if (!fs.existsSync(target)) refProblems.push(`${rel(html)}: ${raw}`);
    }
}
report("local script/link/a files exist", refProblems);

// 4. .gitignore has config.js, .codegraph/, src-tauri/target/, and src-tauri/dist/
const gitignoreLines = new Set(
    fs.readFileSync(path.join(root, ".gitignore"), "utf8").split(/\r?\n/).map(l => l.trim())
);
const ignoreProblems = ["config.js", ".codegraph/", "src-tauri/target/", "src-tauri/dist/"]
    .filter(line => !gitignoreLines.has(line))
    .map(line => `missing ${line}`);
report(".gitignore has config.js, .codegraph/, src-tauri/target/, and src-tauri/dist/", ignoreProblems);

// 5. No innerHTML / outerHTML / insertAdjacentHTML in js/
const htmlAssignRe = /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/;
const jsFiles = files.filter(f => rel(f).startsWith("js/") && f.endsWith(".js"));
const innerHtmlProblems = [];
for (const file of jsFiles) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
        if (htmlAssignRe.test(lines[i])) innerHtmlProblems.push(`${rel(file)}:${i + 1}`);
    }
}
report("no innerHTML in js/", innerHtmlProblems);

// 6. No inline <style> or <script> without src in HTML
const inlineStyleRe = /<style\b/gi;
const scriptTagRe = /<script\b([^>]*)>/gi;
const inlineProblems = [];
for (const file of htmlFiles) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(inlineStyleRe)) {
        const line = text.slice(0, m.index).split("\n").length;
        inlineProblems.push(`${rel(file)}:${line}: inline <style>`);
    }
    for (const m of text.matchAll(scriptTagRe)) {
        if (!/\bsrc\s*=\s*["'][^"']+["']/i.test(m[1])) {
            const line = text.slice(0, m.index).split("\n").length;
            inlineProblems.push(`${rel(file)}:${line}: <script> without src`);
        }
    }
}
report("no inline <style> or <script> without src in HTML", inlineProblems);

// 7. No inline on*= event handlers in HTML
const inlineHandlerProblems = [];
const tagRe = /<[a-zA-Z][^>]*>/g;
const onAttrRe = /\son[a-z]+\s*=/i;
for (const file of htmlFiles) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(tagRe)) {
        if (onAttrRe.test(m[0])) {
            const line = text.slice(0, m.index).split("\n").length;
            inlineHandlerProblems.push(`${rel(file)}:${line}`);
        }
    }
}
report("no inline on*= event handlers in HTML", inlineHandlerProblems);

// 8. Every <button> in HTML has an explicit type=
const buttonTagRe = /<button\b([^>]*)>/gi;
const buttonTypeProblems = [];
for (const file of htmlFiles) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(buttonTagRe)) {
        if (!/\btype\s*=\s*["'][^"']+["']/i.test(m[1])) {
            const line = text.slice(0, m.index).split("\n").length;
            buttonTypeProblems.push(`${rel(file)}:${line}`);
        }
    }
}
report("every <button> in HTML has explicit type=", buttonTypeProblems);

// 9. No user-visible "Master Prompt" / "master prompt" in editor HTML or page UI config
const masterPromptRe = /master\s+prompt/i;
const masterProblems = [];
const ignoredPageConfigKeys = new Set(["systemPrompt", "userPrompt", "schemaName"]);
for (const [page, file] of Object.entries(PAGES)) {
    const htmlLines = fs.readFileSync(path.join(root, file), "utf8").split("\n");
    for (let i = 0; i < htmlLines.length; i++) {
        if (masterPromptRe.test(htmlLines[i])) masterProblems.push(`${file}:${i + 1}`);
    }
    let captured = null;
    const pageRel = `js/pages/${page}.js`;
    const code = fs.readFileSync(path.join(root, pageRel), "utf8");
    vm.runInNewContext(code, { window: { PA: { initPage(cfg) { captured = cfg; } } } });
    for (const [key, val] of Object.entries(captured || {})) {
        if (ignoredPageConfigKeys.has(key)) continue;
        if (typeof val === "string" && masterPromptRe.test(val)) {
            masterProblems.push(`${pageRel}: ${key}`);
        }
    }
}
report('no "Master Prompt" in editor HTML or page UI config', masterProblems);

// 10. Vendor SHA-384 hashes match vendor/README.md
const vendorReadme = fs.readFileSync(path.join(root, "vendor", "README.md"), "utf8");
const vendorHashes = new Map();
for (const line of vendorReadme.split(/\r?\n/)) {
    const m = line.match(/^\|\s*`([^`]+)`\s*\|[^|]*\|[^|]*\|[^|]*\|\s*`(sha384-[^`]+)`\s*\|/);
    if (m) vendorHashes.set(m[1], m[2]);
}
const vendorProblems = [];
const vendorFiles = files.filter(f => rel(f).startsWith("vendor/") && rel(f) !== "vendor/README.md");
for (const f of vendorFiles) {
    const subRel = rel(f).slice("vendor/".length);
    const expectedHash = vendorHashes.get(subRel);
    if (!expectedHash) {
        vendorProblems.push(`undocumented vendor file: ${subRel}`);
        continue;
    }
    const actualHash = "sha384-" + crypto.createHash("sha384").update(fs.readFileSync(f)).digest("base64");
    if (actualHash !== expectedHash) {
        vendorProblems.push(`${subRel}: expected ${expectedHash}, got ${actualHash}`);
    }
}
for (const docFile of vendorHashes.keys()) {
    if (!fs.existsSync(path.join(root, "vendor", docFile))) {
        vendorProblems.push(`missing documented vendor file: ${docFile}`);
    }
}
report("vendor SHA-384 hashes match vendor/README.md", vendorProblems);

// 11. No duplicate id attributes in HTML
const idAttrRe = /\sid\s*=\s*["']([^"']+)["']/gi;
const dupIdProblems = [];
for (const file of htmlFiles) {
    const text = fs.readFileSync(file, "utf8");
    const seen = new Map();
    for (const m of text.matchAll(tagRe)) {
        const line = text.slice(0, m.index).split("\n").length;
        for (const idMatch of m[0].matchAll(idAttrRe)) {
            const id = idMatch[1];
            if (seen.has(id)) {
                dupIdProblems.push(`${rel(file)}:${line}: duplicate id "${id}" (first at line ${seen.get(id)})`);
            } else {
                seen.set(id, line);
            }
        }
    }
}
report("no duplicate id attributes in HTML", dupIdProblems);

// 12. No style= in HTML, no inline styles in js/, no deleted legacy files, no Tailwind/legacy refs
const dsProblems = [];
for (const file of htmlFiles) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(tagRe)) {
        if (/\sstyle\s*=/i.test(m[0])) {
            const line = text.slice(0, m.index).split("\n").length;
            dsProblems.push(`${rel(file)}:${line}: inline style= attribute`);
        }
    }
}
const jsInlineStyleRe = /\.style\b|setAttribute\s*\(\s*["']style["']/;
for (const file of jsFiles) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
        if (jsInlineStyleRe.test(lines[i])) {
            dsProblems.push(`${rel(file)}:${i + 1}: inline style write in js/`);
        }
    }
}
for (const deletedRel of ["vendor/tailwindcss-play-3.4.17.js", "js/themes", "css/legacy-state.css", "css/app.css"]) {
    if (fs.existsSync(path.join(root, deletedRel))) {
        dsProblems.push(`deleted legacy path still exists: ${deletedRel}`);
    }
}
const legacyRefRe = /tailwind|js\/themes|legacy-state|fonts\.googleapis|fonts\.gstatic/i;
const legacySkipFiles = new Set([
    "AUDIT.md",
    "docs/DECISIONS.md",
    "docs/PROGRESS.md",
    "tests/unit/repo_check_test.js",
    "tests/unit/desktop_test.js",
    "tests/unit/ui_contract_test.js",
    "tests/unit/page_test.js",
    "tests/unit/history_test.js"
]);
for (const file of files) {
    if (binaryExts.has(path.extname(file).toLowerCase())) continue;
    const r = rel(file);
    if (legacySkipFiles.has(r) || r.startsWith(".agents/skills/modern-web-guidance/")) continue;
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
        if (legacyRefRe.test(lines[i])) {
            dsProblems.push(`${r}:${i + 1}: legacy reference`);
        }
    }
}
report("no style=, no inline styles in js/, no deleted legacy files or Tailwind refs", dsProblems);

// 13. README.md relative images and links exist (img.shields.io allowed for remote badges)
const readmePath = path.join(root, "README.md");
const readmeProblems = [];
if (!fs.existsSync(readmePath)) {
    readmeProblems.push("README.md does not exist");
} else {
    const readmeText = fs.readFileSync(readmePath, "utf8").replace(/```[\s\S]*?```/g, "");
    const checkLocalRef = (raw, kind) => {
        const clean = raw.trim().split(/[?#]/)[0];
        if (!clean) return;
        const resolved = path.resolve(root, clean);
        const relToRoot = path.relative(root, resolved);
        if (relToRoot.startsWith("..") || path.isAbsolute(relToRoot) || !fs.existsSync(resolved)) {
            readmeProblems.push(`missing ${kind} target: ${raw}`);
        }
    };

    const imgUrls = [];
    for (const m of readmeText.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) imgUrls.push(m[1]);
    for (const m of readmeText.matchAll(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)) imgUrls.push(m[1]);
    for (const raw of imgUrls) {
        if (/^(?:https?:|\/\/)/i.test(raw)) {
            const host = new URL(raw.startsWith("//") ? `https:${raw}` : raw).hostname.toLowerCase();
            if (host !== "img.shields.io") {
                readmeProblems.push(`remote image host not allowed: ${raw}`);
            }
        } else if (!raw.startsWith("#")) {
            checkLocalRef(raw, "image");
        }
    }

    const linkUrls = [];
    const mdNoImgs = readmeText.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
    for (const m of mdNoImgs.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) linkUrls.push(m[1]);
    for (const m of readmeText.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi)) linkUrls.push(m[1]);
    for (const raw of linkUrls) {
        if (/^(?:#|mailto:|https?:|\/\/)/i.test(raw)) continue;
        checkLocalRef(raw, "link");
    }
}
report("README.md relative images and links exist (img.shields.io allowed for remote badges)", readmeProblems);

// 14. No circled-digit characters (U+2460-U+2473) in HTML
const circledDigitRe = /[\u2460-\u2473]/;
const circledDigitProblems = [];
for (const file of htmlFiles) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
        if (circledDigitRe.test(lines[i])) {
            circledDigitProblems.push(`${rel(file)}:${i + 1}`);
        }
    }
}
report("no circled-digit characters (U+2460-U+2473) in HTML", circledDigitProblems);

// 15. Every page links assets/app-icon.svg as its icon and it is allowlisted
const iconProblems = [];
const iconSvgPath = path.join(root, "assets", "app-icon.svg");
if (!fs.existsSync(iconSvgPath)) {
    iconProblems.push("assets/app-icon.svg does not exist");
}
const iconLinkRe = /<link\b[^>]*\brel\s*=\s*["']icon["'][^>]*\bhref\s*=\s*["']assets\/app-icon\.svg["'][^>]*\btype\s*=\s*["']image\/svg\+xml["'][^>]*>/i;
for (const page of expectedHtml) {
    const text = fs.readFileSync(path.join(root, page), "utf8");
    if (!iconLinkRe.test(text)) {
        iconProblems.push(`${page}: missing <link rel="icon" href="assets/app-icon.svg" type="image/svg+xml">`);
    }
}
const allowedAssets = collectAllowedAssets(root);
if (!allowedAssets.files.has("assets/app-icon.svg")) {
    iconProblems.push("assets/app-icon.svg is not in collectAllowedAssets()");
}
report("every page links assets/app-icon.svg as its icon and it is allowlisted", iconProblems);

process.exit(failed ? 1 : 0);
