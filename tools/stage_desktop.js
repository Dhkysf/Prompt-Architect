// Stages only the static web assets into src-tauri/dist/ so config.js and repo/dev files are never bundled.
const fs = require("fs");
const path = require("path");

const ALLOWED_HTML = ["index.html", "claude.html", "gemini.html", "gpt.html"];

const srcRoot = path.resolve(process.argv[2] || path.resolve(__dirname, ".."));
const destDir = path.resolve(process.argv[3] || path.join(srcRoot, "src-tauri", "dist"));

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });

for (const page of ALLOWED_HTML) {
    const srcFile = path.join(srcRoot, page);
    if (!fs.existsSync(srcFile)) {
        console.error(`Missing required HTML file: ${srcFile}`);
        process.exit(1);
    }
    fs.copyFileSync(srcFile, path.join(destDir, page));
}

function copyAssetDir(relDir) {
    const srcDir = path.join(srcRoot, relDir);
    if (!fs.existsSync(srcDir)) return;
    const outDir = path.join(destDir, relDir);
    fs.mkdirSync(outDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        if (entry.name.startsWith(".") || entry.name.toLowerCase() === "config.js") continue;
        const nextRel = path.join(relDir, entry.name);
        if (entry.isDirectory()) {
            copyAssetDir(nextRel);
        } else if (entry.isFile() && (entry.name.endsWith(".css") || entry.name.endsWith(".js"))) {
            fs.copyFileSync(path.join(srcRoot, nextRel), path.join(destDir, nextRel));
        }
    }
}

for (const dir of ["css", "js", "vendor"]) {
    copyAssetDir(dir);
}

// Verify every local src/href in staged HTML files exists in dist.
const refRe = /<(?:script|link|a)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
const missingRefs = [];
for (const page of ALLOWED_HTML) {
    const htmlPath = path.join(destDir, page);
    const html = fs.readFileSync(htmlPath, "utf8");
    for (const m of html.matchAll(refRe)) {
        const raw = m[1];
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) continue;
        const clean = raw.split(/[?#]/)[0];
        if (path.basename(clean).toLowerCase() === "config.js") continue;
        const resolved = path.resolve(path.dirname(htmlPath), clean);
        const relToDest = path.relative(destDir, resolved);
        if (relToDest.startsWith("..") || path.isAbsolute(relToDest) || !fs.existsSync(resolved)) {
            missingRefs.push(`${page}: ${raw}`);
        }
    }
}
if (missingRefs.length > 0) {
    console.error("Missing staged asset references:\n" + missingRefs.map(r => `  ${r}`).join("\n"));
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
            if (lower === "config.js" || lower.endsWith(".md")) {
                console.error(`Forbidden file in dist: ${full}`);
                process.exit(1);
            }
            const rel = path.relative(destDir, full).split(path.sep).join("/");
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
