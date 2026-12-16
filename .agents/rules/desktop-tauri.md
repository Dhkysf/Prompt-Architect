---
trigger: glob
globs: "src-tauri/**, tools/stage_desktop.js, tools/assets.js"
description: Tauri v2 desktop wrapper rules covering Rust HTTP client, URL/proxy policy, Windows Credential Manager secrets, capabilities/opener scope, CSP rationale, asset staging, and Rust checks.
---

# Desktop App Rules (Tauri v2)

## Request path
- When `window.__TAURI__` exists, `js/core/net.js` routes requests through the Rust `http_request` command (`reqwest` + `rustls` with `ring`, no OpenSSL, no `tauri-plugin-http`).
- Rust sends no `Origin` header, so 9router works out of the box without `tools/serve.js`.

## URL, HTTP, and proxy policy (`src-tauri/src/http.rs`)
- **URLs:** `https://` to any host; `http://` only when the host is literally `localhost`, `127.0.0.1`, or `[::1]` (rejects `file:`, other `http://` hosts, subdomains, `@` userinfo, and hex/octal/decimal IP encodings).
- **Methods & redirects:** `GET` and `POST` only; redirects disabled (`Policy::none()`).
- **Headers:** Strips `Origin` and `Host`; rejects duplicate case-insensitive header names and CRLF values.
- **Limits & errors:** Timeout clamped to `1–120 s` (default `60 s`); response capped at `8 MiB`; typed errors (`network` | `timeout` | `blocked` | `too_large`) with no secrets, headers, or bodies in errors or logs.
- **Proxy bypass:** `HttpClient` holds a `proxied` client for `https://` and a `direct` client (`.no_proxy()`) for loopback `http://`, so local API keys never reach a system proxy in cleartext.

## Secret storage (`src-tauri/src/secrets.rs`)
- Desktop API keys live in Windows Credential Manager (`keyring` crate, service `com.promptarchitect.desktop`, entries `<provider>.com.promptarchitect.desktop`) via `secrets_load`, `secret_set`, and `secret_delete`.
- Validation: `id` matches `^[a-z0-9_-]{1,32}$`, `key <= 512` bytes, `MAX_LOAD_IDS = 64`.
- Commands are registered explicitly in `src-tauri/build.rs` (`AppManifest`) and allowed in `src-tauri/capabilities/default.json`.
- `js/core/settings-store.js` (and `js/core/settings.js`) never writes `*ApiKey` to `localStorage` in desktop mode, migrates legacy `localStorage` keys on startup, and guards Remember/Forget races with `forgetEpoch` and `keyringChain`.

## Capabilities & opener scope (`src-tauri/capabilities/default.json`)
- `opener:allow-open-url` allows only the exact provider "Get a key" origins from `PROVIDER_META` (`keyUrl`). Never allow wildcard `https://*`, `opener:default`, `opener:allow-open-path`, or `opener:allow-reveal-item-in-dir`.

## CSP rationale (`src-tauri/tauri.conf.json`)
- `script-src-attr 'unsafe-inline'` is removed (no inline handlers; use `data-action`).
- `connect-src` is tightened to `'self' ipc: http://ipc.localhost` (requests go through Rust).
- `style-src 'self'` and `font-src 'self'` are enforced strictly (no `'unsafe-inline'`, no Google Fonts hosts, and no `dangerousDisableAssetCspModification`); all stylesheets and fonts are local static assets.

## Asset staging (`tools/assets.js`, `tools/stage_desktop.js`)
- Both `tools/stage_desktop.js` and `tools/serve.js` share the strict allowlist in `tools/assets.js`.
- Never bundle `config.js`, `*.local.js`, `*.md`, or dotfiles into `src-tauri/dist/`.

## Rust checks
- `cargo fmt --manifest-path src-tauri/Cargo.toml --check`
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- `cargo test --manifest-path src-tauri/Cargo.toml`
