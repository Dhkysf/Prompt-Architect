const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

const { ROOT } = require("../helpers/harness");
const { collectAllowedAssets } = require("../../tools/assets");
const { SHOTS, findBrowser, buildArgs, stageCleanSite } = require("../../tools/capture_screenshots");

const cases = [
    ["SHOTS defines all 4 pages with expected dimensions and output paths", () => {
        assert.deepStrictEqual(SHOTS, [
            { name: "index", html: "index.html", width: 1440, height: 900, out: "docs/screenshots/index.png" },
            { name: "claude", html: "claude.html", width: 1440, height: 1400, out: "docs/screenshots/claude.png" },
            { name: "gemini", html: "gemini.html", width: 1440, height: 1400, out: "docs/screenshots/gemini.png" },
            { name: "gpt", html: "gpt.html", width: 1440, height: 1400, out: "docs/screenshots/gpt.png" }
        ]);
    }],
    ["findBrowser honors BROWSER env var and does not fall back when missing", () => {
        const custom = "C:\\Custom\\browser.exe";
        const edgeX86 = path.join("C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe");
        const env = {
            BROWSER: custom,
            "ProgramFiles(x86)": "C:\\Program Files (x86)",
            ProgramFiles: "C:\\Program Files",
            LOCALAPPDATA: "C:\\Users\\Test\\AppData\\Local"
        };
        assert.strictEqual(findBrowser({ env, existsSync: p => p === custom || p === edgeX86 }), custom);
        assert.strictEqual(findBrowser({ env, existsSync: p => p === edgeX86 }), null);
    }],
    ["findBrowser checks Edge x86, Edge, Chrome, Chrome x86, and Chrome LocalAppData in order", () => {
        const env = {
            "ProgramFiles(x86)": "C:\\Program Files (x86)",
            ProgramFiles: "C:\\Program Files",
            LOCALAPPDATA: "C:\\Users\\Test\\AppData\\Local"
        };
        const edgeX86 = path.join(env["ProgramFiles(x86)"], "Microsoft", "Edge", "Application", "msedge.exe");
        const edge64 = path.join(env.ProgramFiles, "Microsoft", "Edge", "Application", "msedge.exe");
        const chrome64 = path.join(env.ProgramFiles, "Google", "Chrome", "Application", "chrome.exe");
        const chromeX86 = path.join(env["ProgramFiles(x86)"], "Google", "Chrome", "Application", "chrome.exe");
        const chromeLocal = path.join(env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe");

        assert.strictEqual(findBrowser({ env, existsSync: p => p === edgeX86 || p === chrome64 }), edgeX86);
        assert.strictEqual(findBrowser({ env, existsSync: p => p === edge64 || p === chrome64 }), edge64);
        assert.strictEqual(findBrowser({ env, existsSync: p => p === chrome64 || p === chromeLocal }), chrome64);
        assert.strictEqual(findBrowser({ env, existsSync: p => p === chromeX86 || p === chromeLocal }), chromeX86);
        assert.strictEqual(findBrowser({ env, existsSync: p => p === chromeLocal }), chromeLocal);
        assert.strictEqual(findBrowser({ env, existsSync: () => false }), null);
    }],
    ["buildArgs includes headless, hide-scrollbars, size, scale, budget, screenshot, and file URL", () => {
        const htmlPath = path.join(ROOT, "index.html");
        const outPath = path.join(ROOT, "docs", "screenshots", "index.png");
        const userDataDir = path.join(os.tmpdir(), "pa-profile");
        const args = buildArgs({ htmlPath, outPath, width: 1440, height: 900, userDataDir });

        assert.ok(args.includes("--headless=new"));
        assert.ok(args.includes("--hide-scrollbars"));
        assert.ok(args.includes("--window-size=1440,900"));
        assert.ok(args.includes("--force-device-scale-factor=1"));
        assert.ok(args.includes("--virtual-time-budget=5000"));
        assert.ok(args.includes(`--screenshot=${path.resolve(outPath)}`));
        assert.ok(args.includes(`--user-data-dir=${path.resolve(userDataDir)}`));
        assert.ok(args.includes("--no-first-run"));
        assert.strictEqual(args[args.length - 1], pathToFileURL(path.resolve(htmlPath)).href);
    }],
    ["stageCleanSite copies allowlisted assets only and excludes config.js, .env, and docs/", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-shot-stage-"));
        try {
            const fakeRepo = path.join(tmp, "repo");
            const siteDir = path.join(tmp, "site");
            fs.mkdirSync(path.join(fakeRepo, "css"), { recursive: true });
            fs.mkdirSync(path.join(fakeRepo, "js", "core"), { recursive: true });
            fs.mkdirSync(path.join(fakeRepo, "docs", "screenshots"), { recursive: true });

            for (const page of ["index.html", "claude.html", "gemini.html", "gpt.html"]) {
                fs.writeFileSync(
                    path.join(fakeRepo, page),
                    '<html><link rel="stylesheet" href="css/ui.css"><script src="config.js"></script><script src="js/core/ui.js"></script></html>'
                );
            }
            fs.writeFileSync(path.join(fakeRepo, "css", "ui.css"), "body{}");
            fs.writeFileSync(path.join(fakeRepo, "js", "core", "ui.js"), "console.log(1);");
            fs.writeFileSync(path.join(fakeRepo, "config.js"), "window.PA_CONFIG={geminiApiKey:'AIzaFakeKeyForTestOnly1234567890123456'};");
            fs.writeFileSync(path.join(fakeRepo, ".env"), "SECRET=1");
            fs.writeFileSync(path.join(fakeRepo, "docs", "screenshots", "old.png"), "png");

            stageCleanSite(fakeRepo, siteDir);

            assert.strictEqual(fs.existsSync(path.join(siteDir, "index.html")), true);
            assert.strictEqual(fs.existsSync(path.join(siteDir, "css", "ui.css")), true);
            assert.strictEqual(fs.existsSync(path.join(siteDir, "js", "core", "ui.js")), true);
            assert.strictEqual(fs.existsSync(path.join(siteDir, "config.js")), false);
            assert.strictEqual(fs.existsSync(path.join(siteDir, ".env")), false);
            assert.strictEqual(fs.existsSync(path.join(siteDir, "docs", "screenshots", "old.png")), false);
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
        }

        const realAllowed = collectAllowedAssets(ROOT).files;
        assert.strictEqual(realAllowed.has("config.js"), false);
        assert.strictEqual(Array.from(realAllowed).some(f => f.startsWith("docs/")), false);
    }]
];

let failed = 0;
for (const [name, fn] of cases) {
    try {
        fn();
        console.log(`PASS ${name}`);
    } catch (err) {
        failed += 1;
        console.error(`FAIL ${name}: ${err.stack}`);
    }
}
process.exit(failed ? 1 : 0);
