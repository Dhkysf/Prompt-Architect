// Stages only the static web assets into src-tauri/dist/ so config.js and repo/dev files are never bundled.
const fs = require("fs");
const path = require("path");

const srcRoot = path.resolve(process.argv[2] || path.resolve(__dirname, ".."));
const destDir = path.resolve(process.argv[3] || path.join(srcRoot, "src-tauri", "dist"));

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });

for (const entry of fs.readdirSync(srcRoot, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith(".") || entry.name.toLowerCase() === "config.js") continue;
    if (entry.name.endsWith(".html")) {
        fs.copyFileSync(path.join(srcRoot, entry.name), path.join(destDir, entry.name));
    }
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
