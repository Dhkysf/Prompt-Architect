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
    "/../README.md": 403, "/.git/config": 404, "/js/common.js": 200
};

// Temp copy of what serve.js needs, so a real config.js is never created, read or deleted.
const repo = path.resolve(__dirname, "..", "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-serve-"));
for (const f of ["tools/serve.js", "js/common.js"]) {
    fs.mkdirSync(path.join(tmp, path.dirname(f)), { recursive: true });
    fs.copyFileSync(path.join(repo, f), path.join(tmp, f));
}
fs.mkdirSync(path.join(tmp, ".git"));
fs.writeFileSync(path.join(tmp, ".git", "config"), "[core]\n");
fs.writeFileSync(path.join(tmp, "config.js"), "window.PA_CONFIG={};\n");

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

function status(port, urlPath) {
    return new Promise((resolve, reject) => {
        http.get({ host: "127.0.0.1", port, path: urlPath, agent: false }, res => { res.resume(); resolve(res.statusCode); }).on("error", reject);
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
        console.log(`serve_test: ${Object.keys(expected).length} cases passed`);
    } catch (err) {
        console.error("serve_test FAILED:", err.message);
        process.exitCode = 1;
    } finally {
        clearTimeout(timer);
        cleanup();
    }
})();
