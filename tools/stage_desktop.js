// Stages only the static web assets into src-tauri/dist/ so config.js and repo/dev files are never bundled.
const fs = require("fs");
const path = require("path");
const { ALLOWED_HTML, isForbiddenAsset, collectAllowedAssets } = require("./assets");

const srcRoot = path.resolve(process.argv[2] || path.resolve(__dirname, ".."));
const destDir = path.resolve(process.argv[3] || path.join(srcRoot, "src-tauri", "dist"));

const { files, missing, forbidden } = collectAllowedAssets(srcRoot);
if (forbidden.length > 0) {
    console.error("Forbidden asset references:\n" + forbidden.map(r => `  ${r}`).join("\n"));
    process.exit(1);
}
if (missing.length > 0) {
    console.error("Missing asset references:\n" + missing.map(r => `  ${r}`).join("\n"));
    process.exit(1);
}

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });

for (const relPosix of files) {
    const outPath = path.join(destDir, ...relPosix.split("/"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.copyFileSync(path.join(srcRoot, ...relPosix.split("/")), outPath);
}

// Verify every local <a href> in staged HTML files exists in dist.
const linkRe = /<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi;
const missingLinks = [];
for (const page of ALLOWED_HTML) {
    const htmlPath = path.join(destDir, page);
    const html = fs.readFileSync(htmlPath, "utf8");
    for (const m of html.matchAll(linkRe)) {
        const raw = m[1];
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) continue;
        const clean = raw.split(/[?#]/)[0];
        const resolved = path.resolve(path.dirname(htmlPath), clean);
        const relToDest = path.relative(destDir, resolved);
        if (relToDest.startsWith("..") || path.isAbsolute(relToDest) || !fs.existsSync(resolved)) {
            missingLinks.push(`${page}: ${raw}`);
        }
    }
}
if (missingLinks.length > 0) {
    console.error("Missing staged link targets:\n" + missingLinks.map(r => `  ${r}`).join("\n"));
    process.exit(1);
}

// Audit dist for forbidden files/directories and collect file list + total size.
const stagedFiles = [];
function auditAndCollect(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const lower = entry.name.toLowerCase();
        if (entry.isDirectory()) {
            if (lower === "tests" || lower === "tools") {
                console.error(`Forbidden directory in dist: ${full}`);
                process.exit(1);
            }
            auditAndCollect(full);
        } else if (entry.isFile()) {
            const rel = path.relative(destDir, full).split(path.sep).join("/");
            if (isForbiddenAsset(rel)) {
                console.error(`Forbidden file in dist: ${full}`);
                process.exit(1);
            }
            const size = fs.statSync(full).size;
            stagedFiles.push({ rel, size });
        }
    }
}
auditAndCollect(destDir);
stagedFiles.sort((a, b) => a.rel.localeCompare(b.rel));

let totalBytes = 0;
for (const f of stagedFiles) {
    totalBytes += f.size;
    console.log(`  ${f.rel} (${f.size} B)`);
}
console.log(`Staged ${stagedFiles.length} files (${totalBytes} bytes, ${(totalBytes / 1024).toFixed(1)} KB) into ${destDir}`);
