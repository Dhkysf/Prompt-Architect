// Captures headless browser screenshots of the 4 pages from a clean allowlisted temp copy (never loads config.js).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { pathToFileURL } = require("url");
const { collectAllowedAssets } = require("./assets");

const SHOTS = [
    { name: "index", html: "index.html", width: 1440, height: 900, out: "docs/screenshots/index.png" },
    { name: "claude", html: "claude.html", width: 1440, height: 1400, out: "docs/screenshots/claude.png" },
    { name: "gemini", html: "gemini.html", width: 1440, height: 1400, out: "docs/screenshots/gemini.png" },
    { name: "gpt", html: "gpt.html", width: 1440, height: 1400, out: "docs/screenshots/gpt.png" }
];

function findBrowser({ env = process.env, existsSync = fs.existsSync } = {}) {
    const custom = env.BROWSER && env.BROWSER.trim();
    if (custom) {
        return existsSync(custom) ? custom : null;
    }

    const candidates = [
        env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
        env.ProgramFiles && path.join(env.ProgramFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
        env.ProgramFiles && path.join(env.ProgramFiles, "Google", "Chrome", "Application", "chrome.exe"),
        env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Google", "Chrome", "Application", "chrome.exe"),
        env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe")
    ].filter(Boolean);

    return candidates.find(p => existsSync(p)) || null;
}

function buildArgs({ htmlPath, outPath, width, height, userDataDir }) {
    const args = [
        "--headless=new",
        "--hide-scrollbars",
        `--window-size=${width},${height}`,
        "--force-device-scale-factor=1",
        "--virtual-time-budget=5000",
        `--screenshot=${path.resolve(outPath)}`
    ];
    if (userDataDir) {
        args.push(`--user-data-dir=${path.resolve(userDataDir)}`);
        args.push("--no-first-run");
    }
    args.push(pathToFileURL(path.resolve(htmlPath)).href);
    return args;
}

function stageCleanSite(srcRoot, destDir) {
    const { files, missing, forbidden } = collectAllowedAssets(srcRoot);
    if (forbidden.length > 0) {
        throw new Error(`Forbidden asset references:\n${forbidden.join("\n")}`);
    }
    if (missing.length > 0) {
        throw new Error(`Missing asset references:\n${missing.join("\n")}`);
    }
    if (files.has("config.js")) {
        throw new Error("Refusing to stage config.js");
    }
    for (const relPosix of files) {
        const outPath = path.join(destDir, ...relPosix.split("/"));
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.copyFileSync(path.join(srcRoot, ...relPosix.split("/")), outPath);
    }
}

function captureAll(srcRoot = path.resolve(__dirname, "..")) {
    const browser = findBrowser();
    if (!browser) {
        const msg = process.env.BROWSER
            ? `BROWSER="${process.env.BROWSER}" was not found.`
            : "No Edge or Chrome executable found. Set the BROWSER environment variable to your browser path.";
        throw new Error(msg);
    }

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-shots-"));
    const siteDir = path.join(tmp, "site");
    const profileDir = path.join(tmp, "profile");

    try {
        stageCleanSite(srcRoot, siteDir);
        fs.mkdirSync(path.join(srcRoot, "docs", "screenshots"), { recursive: true });

        for (const shot of SHOTS) {
            const outPath = path.join(srcRoot, ...shot.out.split("/"));
            fs.rmSync(outPath, { force: true });
            const args = buildArgs({
                htmlPath: path.join(siteDir, shot.html),
                outPath,
                width: shot.width,
                height: shot.height,
                userDataDir: profileDir
            });
            const res = spawnSync(browser, args, { stdio: "pipe", timeout: 60000, encoding: "utf8" });
            if (res.error) throw res.error;
            if (res.status !== 0 || !fs.existsSync(outPath) || fs.statSync(outPath).size === 0) {
                const errText = (res.stderr || "").trim().slice(0, 400);
                throw new Error(`Failed to capture ${shot.out} (exit ${res.status}): ${errText || "no output"}`);
            }
            const size = fs.statSync(outPath).size;
            console.log(`${shot.out} (${(size / 1024).toFixed(1)} KB, ${size} bytes)`);
        }
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
}

if (require.main === module) {
    try {
        captureAll();
    } catch (err) {
        console.error(err.message);
        process.exit(1);
    }
}

module.exports = { SHOTS, findBrowser, buildArgs, stageCleanSite, captureAll };
