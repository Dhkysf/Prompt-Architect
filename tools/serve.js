// Dev-only static server so agents can browser-test over http when file:// is blocked. Never deploy.
// Binds to 127.0.0.1 only; serves only GET/HEAD for the strict asset allowlist shared with stage_desktop.js.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { collectAllowedAssets } = require("./assets");

const root = path.resolve(__dirname, "..");
const realRoot = fs.realpathSync.native(root);
const allowed = collectAllowedAssets(root).files;
const port = Number(process.env.PORT) || 8765;
const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".md": "text/markdown; charset=utf-8",
    ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
    ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2"
};

function send(res, status, body, extraHeaders) {
    res.writeHead(status, Object.assign({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }, extraHeaders));
    res.end(body);
}

http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
        return send(res, 405, "Method not allowed", { Allow: "GET, HEAD" });
    }
    let rel;
    try { rel = decodeURIComponent(req.url.split("?")[0]); } catch { return send(res, 400, "Bad request"); }
    if (rel.includes("\0")) return send(res, 400, "Bad request");
    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep)) return send(res, 403, "Forbidden");
    const parts = path.relative(root, file).split(path.sep);
    // Dotfiles, plus names Windows maps onto another file (":" streams, "~" 8.3 names, trailing dot/space).
    if (parts.some(p => /^\.|[:~]|[. ]$/.test(p)) || path.basename(file).toLowerCase() === "config.js") return send(res, 404, "Not found");
    const relPosix = parts.join("/");
    if (!allowed.has(relPosix)) return send(res, 404, "Not found");

    fs.stat(file, (err, st) => {
        if (err || !st.isFile()) return send(res, 404, "Not found");
        // Check the real path the OS opens to block Windows name aliases and symlink escapes.
        fs.realpath.native(file, (err2, real) => {
            if (err2 || path.basename(real).toLowerCase() === "config.js" || !real.startsWith(realRoot + path.sep)) return send(res, 404, "Not found");
            const realPosix = path.relative(realRoot, real).split(path.sep).join("/");
            if (!allowed.has(realPosix)) return send(res, 404, "Not found");
            const contentType = path.basename(file) === "LICENSE"
                ? "text/plain; charset=utf-8"
                : (types[path.extname(file).toLowerCase()] || "application/octet-stream");
            res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
            if (req.method === "HEAD") return res.end();
            fs.createReadStream(real).pipe(res);
        });
    });
}).listen(port, "127.0.0.1", () => {
    console.log(`Serving http://127.0.0.1:${port}/ (allowlisted assets only)`);
    console.log(`Open http://localhost:${port}/index.html`);
});

// Exit at once on Ctrl+C; server.close() would wait for browser keep-alive sockets.
process.on("SIGINT", () => process.exit(0));
