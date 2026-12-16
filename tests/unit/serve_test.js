// Dev server must never serve config.js, including Windows aliases of its name.
const assert = require("assert");
const fs = require("fs");
const http = require("http");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const expected = {
    "/config.js": 404, "/CONFIG.JS": 404, "/config.js.": 404, "/config.js%20": 404,
    "/config.js::$DATA": 404, "/CONFIG~1.JS": 404, "/js/../config.js": 404,
    "/../README.md": 403, "/.git/config": 404, "/index.html": 200,
    "/AUDIT.md": 404, "/DESIGN.md": 404, "/README.md": 404, "/tools/serve.js": 404,
    "/docs/screenshots/index.png": 404,
    "/src-tauri/Cargo.toml": 404, "/js/foo.local.js": 404
};

// Temp copy of what serve.js needs, so a real config.js is never created, read or deleted.
const repo = path.resolve(__dirname, "..", "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-serve-"));
for (const f of ["tools/assets.js", "tools/serve.js", "index.html", "claude.html", "gemini.html", "gpt.html", "css/index.css"]) {
    fs.mkdirSync(path.join(tmp, path.dirname(f)), { recursive: true });
    if (fs.existsSync(path.join(repo, f))) {
        fs.copyFileSync(path.join(repo, f), path.join(tmp, f));
    } else {
        fs.writeFileSync(path.join(tmp, f), "<html></html>");
    }
}
fs.mkdirSync(path.join(tmp, ".git"));
fs.mkdirSync(path.join(tmp, "src-tauri"), { recursive: true });
fs.mkdirSync(path.join(tmp, "js"), { recursive: true });
fs.mkdirSync(path.join(tmp, "docs", "screenshots"), { recursive: true });
fs.writeFileSync(path.join(tmp, "docs", "screenshots", "index.png"), "png");
fs.writeFileSync(path.join(tmp, ".git", "config"), "[core]\n");
fs.writeFileSync(path.join(tmp, "config.js"), "window.PA_CONFIG={};\n");
fs.writeFileSync(path.join(tmp, "AUDIT.md"), "# audit\n");
fs.writeFileSync(path.join(tmp, "DESIGN.md"), "# design\n");
fs.writeFileSync(path.join(tmp, "README.md"), "# readme\n");
fs.writeFileSync(path.join(tmp, "src-tauri", "Cargo.toml"), "[package]\n");
fs.writeFileSync(path.join(tmp, "js", "foo.local.js"), "console.log(1);\n");

let child;
function cleanup() {
    if (child) child.kill();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
const timer = setTimeout(() => { console.error("serve_test: timed out"); cleanup(); process.exit(1); }, 2500);

function freePort() {
    return new Promise((resolve, reject) => {
        const s = net.createServer().on("error", reject).listen(0, "127.0.0.1", () => {
            const { port } = s.address();
            s.close(() => resolve(port));
        });
    });
}

function status(port, urlPath, method = "GET") {
    return new Promise((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, path: urlPath, method, agent: false }, res => {
            res.resume();
            resolve(res.statusCode);
        });
        req.on("error", reject);
        req.end();
    });
}

(async () => {
    try {
        const port = await freePort();
        child = spawn(process.execPath, [path.join(tmp, "tools", "serve.js")], { env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
        await new Promise((resolve, reject) => {
            child.stdout.once("data", resolve);
            child.once("exit", code => reject(new Error(`serve.js exited with code ${code}`)));
        });
        const actual = {};
        for (const p of Object.keys(expected)) actual[p] = await status(port, p);
        assert.deepStrictEqual(actual, expected);
        assert.strictEqual(await status(port, "/index.html", "POST"), 405);
        assert.strictEqual(await status(port, "/index.html", "HEAD"), 200);
        console.log(`serve_test: ${Object.keys(expected).length + 2} cases passed`);
    } catch (err) {
        console.error("serve_test FAILED:", err.message);
        process.exitCode = 1;
    } finally {
        clearTimeout(timer);
        cleanup();
    }
})();
