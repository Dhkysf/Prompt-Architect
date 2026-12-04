// Dev-only static server so agents can browser-test over http when file:// is blocked. Never deploy.
// Binds to 127.0.0.1 only; never serves config.js, dotfiles/dot-folders, directories or anything outside the repo root.
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const realRoot = fs.realpathSync.native(root);
const port = Number(process.env.PORT) || 8765;
const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".md": "text/markdown; charset=utf-8",
    ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
    ".png": "image/png", ".ico": "image/x-icon"
};

function send(res, status, body) {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end(body);
}

http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(req.url.split("?")[0]); } catch { return send(res, 400, "Bad request"); }
    if (rel.includes("\0")) return send(res, 400, "Bad request");
    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep)) return send(res, 403, "Forbidden");
    const parts = path.relative(root, file).split(path.sep);
    // Dotfiles, plus names Windows maps onto another file (":" streams, "~" 8.3 names, trailing dot/space).
    if (parts.some(p => /^\.|[:~]|[. ]$/.test(p)) || path.basename(file).toLowerCase() === "config.js") return send(res, 404, "Not found");
    fs.stat(file, (err, st) => {
        if (err || !st.isFile()) return send(res, 404, "Not found");
        // shortcut: typed names can still alias config.js on Windows (e.g. ::$DATA), so check the file the OS opens; switch to a file allowlist if more aliases turn up.
        fs.realpath.native(file, (err2, real) => {
            if (err2 || path.basename(real).toLowerCase() === "config.js" || !real.startsWith(realRoot + path.sep)) return send(res, 404, "Not found");
            res.writeHead(200, { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
            fs.createReadStream(real).pipe(res);
        });
    });
}).listen(port, "127.0.0.1", () => {
    console.log(`Serving http://127.0.0.1:${port}/ (config.js disabled)`);
    console.log(`Open http://localhost:${port}/index.html`);
});

// Exit at once on Ctrl+C; server.close() would wait for browser keep-alive sockets.
process.on("SIGINT", () => process.exit(0));
