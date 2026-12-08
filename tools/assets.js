// Shared strict asset allowlist for tools/stage_desktop.js and tools/serve.js.
const fs = require("fs");
const path = require("path");

const ALLOWED_HTML = ["index.html", "claude.html", "gemini.html", "gpt.html"];
const ALLOWED_LINK_FILES = new Set(["LICENSE"]);

function toPosix(relPath) {
    return relPath.split(path.sep).join("/");
}

function isForbiddenAsset(relPosix) {
    const parts = relPosix.split("/");
    if (parts.some(p => !p || p === ".." || p.startsWith("."))) return true;
    const base = parts[parts.length - 1].toLowerCase();
    return /^config.*\.js$/i.test(base) || base.endsWith(".local.js") || base.endsWith(".md");
}

function isExternalRef(raw) {
    return /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw);
}

function resolveLocalRef(srcRoot, fromDir, raw) {
    const clean = raw.trim().split(/[?#]/)[0];
    if (!clean) return null;
    const resolved = path.resolve(fromDir, clean);
    const rel = path.relative(srcRoot, resolved);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
    return { resolved, relPosix: toPosix(rel) };
}

function collectAllowedAssets(srcRoot) {
    const root = path.resolve(srcRoot);
    const files = new Set();
    const missing = [];
    const forbidden = [];
    const cssQueue = [];
    const visitedCss = new Set();

    const htmlRefRe = /<(?:script\b[^>]*?\bsrc|img\b[^>]*?\bsrc|link\b[^>]*?\bhref)\s*=\s*["']([^"']+)["']/gi;
    const anchorRefRe = /<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi;

    for (const page of ALLOWED_HTML) {
        const pagePath = path.join(root, page);
        if (!fs.existsSync(pagePath) || !fs.statSync(pagePath).isFile()) {
            missing.push(page);
            continue;
        }
        files.add(page);
        const html = fs.readFileSync(pagePath, "utf8");
        for (const m of html.matchAll(htmlRefRe)) {
            const raw = m[1].trim();
            if (!raw || isExternalRef(raw)) continue;
            const clean = raw.split(/[?#]/)[0];
            if (path.basename(clean).toLowerCase() === "config.js") continue;
            const target = resolveLocalRef(root, path.dirname(pagePath), raw);
            if (!target) {
                forbidden.push(`${page}: ${raw}`);
                continue;
            }
            if (isForbiddenAsset(target.relPosix)) {
                forbidden.push(`${page}: ${raw}`);
                continue;
            }
            if (!fs.existsSync(target.resolved) || !fs.statSync(target.resolved).isFile()) {
                missing.push(`${page}: ${raw}`);
                continue;
            }
            files.add(target.relPosix);
            if (target.relPosix.toLowerCase().endsWith(".css")) {
                cssQueue.push(target.relPosix);
            }
        }
        for (const m of html.matchAll(anchorRefRe)) {
            const raw = m[1].trim();
            if (!raw || isExternalRef(raw)) continue;
            const target = resolveLocalRef(root, path.dirname(pagePath), raw);
            if (!target || !ALLOWED_LINK_FILES.has(target.relPosix)) continue;
            if (fs.existsSync(target.resolved) && fs.statSync(target.resolved).isFile()) {
                files.add(target.relPosix);
            }
        }
    }

    const cssUrlRe = /url\(\s*(?:["']([^"']+)["']|([^)"'\s]+))\s*\)/gi;
    const cssImportRe = /@import\s+(?:["']([^"']+)["'])/gi;

    while (cssQueue.length > 0) {
        const cssRel = cssQueue.shift();
        if (visitedCss.has(cssRel)) continue;
        visitedCss.add(cssRel);
        const cssPath = path.join(root, cssRel);
        const cssText = fs.readFileSync(cssPath, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

        const refs = [];
        for (const m of cssText.matchAll(cssUrlRe)) refs.push((m[1] || m[2] || "").trim());
        for (const m of cssText.matchAll(cssImportRe)) refs.push((m[1] || "").trim());

        for (const raw of refs) {
            if (!raw || isExternalRef(raw)) continue;
            const target = resolveLocalRef(root, path.dirname(cssPath), raw);
            if (!target) {
                forbidden.push(`${cssRel}: ${raw}`);
                continue;
            }
            if (isForbiddenAsset(target.relPosix)) {
                forbidden.push(`${cssRel}: ${raw}`);
                continue;
            }
            if (!fs.existsSync(target.resolved) || !fs.statSync(target.resolved).isFile()) {
                missing.push(`${cssRel}: ${raw}`);
                continue;
            }
            files.add(target.relPosix);
            if (target.relPosix.toLowerCase().endsWith(".css")) {
                cssQueue.push(target.relPosix);
            }
        }
    }

    return { files, missing, forbidden };
}

module.exports = { ALLOWED_HTML, isForbiddenAsset, collectAllowedAssets };
