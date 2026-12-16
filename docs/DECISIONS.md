# Architecture Decisions (Prompt Architect)

Short date-free log of key technical decisions.

## ADR-01: Zero-build classic scripts for `file://`
- **Decision:** Keep the web app as static HTML, CSS, and classic `<script src="...">` files with no build step, npm, bundler, or framework.
- **Why:** The owner double-clicks HTML files (`file://`), where ES modules (`type="module"`) and local `fetch()` calls (`.json` config) are blocked by browsers.
- **Consequences:** `config.js` sets `window.PA_CONFIG` directly, and all shared modules use IIFEs.

## ADR-02: Vendor third-party scripts with SHA-384
- **Decision:** Vendor third-party JS and fonts in `vendor/` with SHA-384 hashes recorded in `vendor/README.md`, rather than loading from a CDN.
- **Why:** The Tailwind Play CDN sends no CORS header, making Subresource Integrity (SRI) impossible; vendoring also enables offline use.
- **Consequences:** Vendored files are never edited and are verified by `tests/unit/repo_check_test.js`.

## ADR-03: Optional git-ignored `config.js`
- **Decision:** Keep `config.js` optional and git-ignored, never serve it in `tools/serve.js`, and never bundle it into the desktop app.
- **Why:** Any website open in the same browser could load `http://localhost:8765/config.js` as a script and read the key; fresh clones and GitHub Pages have no `config.js`.
- **Consequences:** `js/core/settings.js` falls back to `DEFAULT_CONFIG`, and desktop users enter keys in the API settings panel.

## ADR-04: Keys in headers, `custom` defaults to `x-api-key`
- **Decision:** Send API keys only in HTTP headers (never `?key=` URLs), and default the `custom` provider's key header to `x-api-key`.
- **Why:** URLs leak keys into logs and history; 9router's `Access-Control-Allow-Headers: *` does not cover `Authorization` in browser CORS preflight.
- **Consequences:** Gateways that require `Authorization: Bearer` use the **Send key as** selector (`customKeyHeader: "authorization"`).

## ADR-05: Local dev server for 9router in browser
- **Decision:** Provide `node tools/serve.js` on `http://127.0.0.1:8765` (localhost) for browser use with 9router.
- **Why:** 9router rejects non-loopback `Origin` headers (`null` from `file://`, `tauri.localhost` from WebView2).
- **Consequences:** Web users using 9router open `http://localhost:8765/index.html`; preset cloud providers still work on `file://`.

## ADR-06: Tauri v2 for Windows desktop wrapper
- **Decision:** Wrap the static web app in Tauri v2 instead of Electron.
- **Why:** Produces a small (~2 MB) NSIS installer, requires no npm runtime, and supports least-privilege capabilities.
- **Consequences:** Desktop-specific logic lives in `src-tauri/` and is guarded in JS by `window.__TAURI__`.

## ADR-07: Rust `reqwest` + `rustls` HTTP client with loopback `.no_proxy()`
- **Decision:** Route desktop HTTP requests through Rust `http_request` (`reqwest` + `rustls` with `ring`, no OpenSSL, no `tauri-plugin-http`), using a `.no_proxy()` client for loopback `http://`, with redirects off (`Policy::none()`), an 8 MiB response cap, and `http://` restricted to literal `localhost`, `127.0.0.1`, or `[::1]`.
- **Why:** `tauri-plugin-http` stamps an `Origin` header (breaking 9router); routing loopback `http://` through a system proxy would expose plaintext API keys; disabling redirects and non-loopback `http://` prevents SSRF and key leakage.
- **Consequences:** 9router works out of the box in the desktop app without `tools/serve.js`.

## ADR-08: Windows Credential Manager for desktop keys
- **Decision:** Store desktop API keys in Windows Credential Manager (`keyring` crate, service `com.promptarchitect.desktop`, entries `<provider>.com.promptarchitect.desktop`) and guard Remember/Forget races with `forgetEpoch`.
- **Why:** Keeps secrets out of plaintext `localStorage` on disk and prevents in-flight `secrets_load` / `secret_set` calls from resurrecting forgotten keys.
- **Consequences:** `js/core/settings.js` strips `*ApiKey` from `localStorage` on desktop and migrates legacy `localStorage` keys on startup.

## ADR-09: Preset providers require `Origin: null` CORS for web (desktop-only presets allowed)
- **Decision:** Include a provider as a web preset only when its API passes CORS preflight from `Origin: null`. Providers that fail browser CORS (xAI and Fireworks) are included as **presets in desktop only** (`desktopOnly: true` in `PROVIDER_META`), hidden on the web with an info-banner fallback to Gemini.
- **Why:** The web build must work when double-clicked as `file://`, whereas the desktop app sends requests from Rust (`reqwest`, no CORS).
- **Consequences:** Desktop users get xAI and Fireworks presets out of the box; web users never see them or hit CORS errors, and can still use CORS-enabled gateways via `custom`.

## ADR-10: Provider-native structured output modes
- **Decision:** Call Anthropic directly with forced `tool_use` and `anthropic-dangerous-direct-browser-access: true`; use `json_object` (with required keys appended to the system prompt) for DeepSeek; use strict `json_schema` for other OpenAI-compatible providers.
- **Why:** Matches each provider's supported structured-output mechanism without a backend proxy.
- **Consequences:** `js/core/providers.js` branches by `kind` and `jsonMode` from `PROVIDER_META`.

## ADR-11: Verify model IDs against official docs
- **Decision:** Always verify model IDs against the provider's official documentation, never from memory.
- **Why:** `claude-sonnet-5-5` is valid; a prior audit flagged it as invalid based on stale model knowledge.
- **Consequences:** Reviewers and agents check official docs before changing or flagging model placeholders/defaults.

## ADR-12: Scoped Tauri opener capability
- **Decision:** Restrict `opener:allow-open-url` in `src-tauri/capabilities/default.json` to the exact provider "Get a key" origins in `PROVIDER_META`.
- **Why:** Avoids a wildcard `https://*` permission in the desktop capability.
- **Consequences:** Adding a provider with a `keyUrl` requires adding its origin to `default.json` (enforced by `tests/unit/desktop_test.js`).

## ADR-13: Shared strict asset allowlist
- **Decision:** Use one allowlist (`tools/assets.js`) for both `tools/stage_desktop.js` and `tools/serve.js`.
- **Why:** Prevents drift and guarantees neither the desktop bundle nor the local dev server exposes `config.js`, `*.local.js`, `AUDIT.md`, or dotfiles.
- **Consequences:** Only the 4 HTML pages and their referenced local CSS/JS/assets/fonts (plus `LICENSE`) are staged or served.

## ADR-14: MIT license and bundled third-party notices
- **Decision:** License the repo under MIT (`LICENSE`) and generate `THIRD-PARTY-LICENSES.txt` via `cargo-about`, bundling both in the NSIS installer.
- **Why:** Satisfies attribution and notice requirements for statically linked Rust crates (including MPL-2.0 crates and `ring`) and vendored JS/fonts.
- **Consequences:** Updating `src-tauri/Cargo.lock` or `vendor/` requires regenerating `THIRD-PARTY-LICENSES.txt` and updating `tests/helpers/desktop_crates.json`.

## ADR-15: Hyphenated release asset names and SHA-256
- **Decision:** Rename the NSIS installer to `Prompt-Architect_<ver>_x64-setup.exe` for GitHub Releases and publish its SHA-256 checksum in the release notes.
- **Why:** GitHub Releases replaces spaces with dots in uploaded filenames, and the installer is unsigned (SmartScreen).
- **Consequences:** `README.md` and `tests/unit/desktop_test.js` reference the hyphenated filename.

## ADR-16: Keep Tailwind Play for `v0.1.0` (Superseded by ADR-26)
- **Decision:** Keep vendored `vendor/tailwindcss-play-3.4.17.js` for `v0.1.0` and defer removing it to the editor-page redesign.
- **Why:** Preserves the zero-build editor pages for the initial release despite runtime CSS compilation and `style-src 'unsafe-inline'`.
- **Consequences:** `dangerousDisableAssetCspModification: ["style-src"]` remained in `src-tauri/tauri.conf.json` until ADR-26 removed Tailwind Play.

## ADR-17: Original landing page with vendored Newsreader and deterministic terrain
- **Decision:** Build `index.html` as an original design with vendored Newsreader variable font (SIL OFL 1.1), deterministic wireframe terrain (`assets/hero-terrain.svg` via `tools/gen_terrain.js`), and no Google Fonts.
- **Why:** Eliminates unsolicited Google Fonts network calls on launch and keeps the landing page zero-build and deterministic.
- **Consequences:** `tests/unit/terrain_test.js` and `tests/unit/repo_check_test.js` enforce terrain geometry and no Google Fonts on `index.html`.

## ADR-18: Name each page's model in the UI
- **Decision:** Name each editor page's model in the UI (`Claude`, `Gemini`, `GPT-5.1`) instead of `"Master"`, while keeping `systemPrompt`, `userPrompt`, `schemaName`, and download filenames unchanged.
- **Why:** Clearer user-facing copy without altering tested prompt schemas or output filenames.
- **Consequences:** `tests/unit/repo_check_test.js` enforces no user-visible `"Master Prompt"` in editor HTML or UI config.

## ADR-19: `data-action` delegation instead of inline handlers
- **Decision:** Replace all inline `on*=` HTML event handlers with `data-action` attributes handled by delegated listeners in `js/core/page.js`.
- **Why:** Allows Tauri CSP to drop `script-src-attr 'unsafe-inline'`.
- **Consequences:** `tests/unit/repo_check_test.js` rejects any inline `on*=` attribute in HTML.

## ADR-20: English replies to the owner
- **Decision:** Agents always reply to the owner in simple, beginner-friendly English.
- **Why:** Owner preference for clear communication across code, docs, commits, and chat.
- **Consequences:** All UI text, docs, commit messages, and agent replies stay in English.

## ADR-21: Modular `js/core/` IIFEs and data-only `js/pages/`
- **Decision:** Split core logic into one IIFE per job under `js/core/` (public API on `window.PA`, private cross-file internals on `window.PA._`, never bare globals) and keep `js/pages/<page>.js` as data-only `PA.initPage({...})` configs.
- **Why:** Avoids global namespace collisions and keeps all three editor pages sharing one controller.
- **Consequences:** Shared UI or engine changes apply once in `js/core/` and are verified across all editor pages.

## ADR-22: XSS-safe per-page prompt history
- **Decision:** Store up to 10 recent prompts per page in `localStorage` (`pa_history_v1_<theme>`, no keys/models/URLs) and render them only via DOM APIs (`createElement`/`textContent`, never `innerHTML`).
- **Why:** Prevents XSS from untrusted `localStorage` data on shared origins such as GitHub Pages.
- **Consequences:** `tests/unit/repo_check_test.js` forbids `innerHTML`/`outerHTML`/`insertAdjacentHTML` in `js/`.

## ADR-23: Git-ignored `AUDIT.md`
- **Decision:** Keep `AUDIT.md` in `.gitignore` so ad-hoc audit reports stay local.
- **Why:** Avoids committing point-in-time audit snapshots into git history.
- **Consequences:** Audits write to `AUDIT.md` without polluting `git status`.

## ADR-24: Committed project rules/skills, git-ignored `modern-web-guidance`
- **Decision:** Commit project-authored `.agents/rules/` and `.agents/skills/`, while keeping the external Apache-2.0 `.agents/skills/modern-web-guidance/` copy git-ignored and unedited.
- **Why:** Shares repo-specific agent context in git without tracking third-party skill files.
- **Consequences:** `tests/unit/agents_test.js` skips git-ignored skill directories when validating committed skills.

## ADR-25: Attribute-driven UI state and shared dark design system
- **Decision:** Drive all dynamic UI state from `js/core/` using HTML attributes (`data-tone`, `data-empty`, `data-loading`, `aria-pressed`, `hidden`, `data-has-key`) and semantic `.history-item*` classes, backed by `css/ui.css` + `css/themes/<page>.css`.
- **Why:** Decouples core JS from Tailwind class names so each editor page can migrate cleanly without breaking existing behaviour.
- **Consequences:** `tests/unit/ui_contract_test.js` enforces zero Tailwind utility strings in `js/`.

## ADR-26: Tailwind removed; strict style CSP
- **Decision:** Delete `vendor/tailwindcss-play-3.4.17.js`, `js/themes/`, `css/legacy-state.css`, and `css/app.css`, and tighten `src-tauri/tauri.conf.json` CSP to `style-src 'self'; font-src 'self'` without `'unsafe-inline'` or `dangerousDisableAssetCspModification`.
- **Why:** All three editor pages now use static `css/ui.css` + `css/themes/<page>.css` and vendored Newsreader in `vendor/fonts/`, so runtime style injection and Google Fonts are no longer needed.
- **Consequences:** `tests/unit/repo_check_test.js` and `tests/unit/desktop_test.js` enforce zero Tailwind/legacy references, zero inline `style=` attributes, and strict desktop CSP.

## ADR-27: Seamless navigation via cross-document View Transitions (progressive enhancement, MPA kept)
- **Decision:** Add directional cross-document View Transitions (`css/transitions.css` + classic `<script src="js/core/transitions.js">` in `<head>` without `defer`/`async`) across `index.html`, `claude.html`, `gemini.html`, and `gpt.html` using shared `view-transition-name` anchors (`pa-brand`, `pa-nav`, `pa-tab-indicator` on `[aria-current="page"]::before`, `pa-hero-title`, and `pa-link-claude`/`pa-link-gemini`/`pa-link-gpt`), directional types (`enter`, `home`, `forward`, `backward` via `pageswap`/`pagereveal` + Navigation API `navigation.activation`), `<link rel="expect" href="#main" blocking="render">`, `color-scheme: dark` + dark `html` background, and Tauri `backgroundColor: "#060608"`, while keeping the multi-page architecture (no SPA router or JS navigation interception) and `font-display: swap` without `<link rel="preload">` (dropped to avoid `file://` CORS/unused-preload warnings).
- **Why:** Same-document View Transitions are Baseline Newly available (2025-10-14), Navigation API and `:active-view-transition-type()` are Baseline Newly available (2026-01-13), and cross-document View Transitions are Limited availability (Chrome/Edge 126+, Safari 18.2+, unsupported in Firefox), so browsers without support fall back to standard instant navigation with zero JS errors.
- **Consequences:** `@media (prefers-reduced-motion: reduce)` disables both `@view-transition` and `::view-transition-*` animations (`!important`), and `tests/unit/transitions_test.js` + `tests/unit/ui_contract_test.js` enforce direction mapping, opt-in, reduced-motion override, and unique `view-transition-name`s per page.

## ADR-28: Lucide vendored as a generated icon subset
- **Decision:** Replace the full 500 KB `vendor/lucide-1.79.0.min.js` UMD bundle with `vendor/lucide-icons-1.79.0.js` (~8.8 KB), generated by `tools/gen_icons.js` from an upstream Lucide 1.79.0 UMD file whose SHA-384 matches `vendor/README.md`.
- **Why:** The app only uses 11 Lucide icons (`alert-circle`, `bot`, `check-circle-2`, `copy`, `download`, `eye`, `eye-off`, `history`, `info`, `rotate-ccw`, `x`); dropping the unused ~491 KB cuts staged desktop assets from ~921 KB to ~441 KB while keeping `window.lucide.createIcons()` and `document.createElementNS` behaviour identical.
- **Consequences:** `tests/unit/icons_test.js` enforces that every `data-lucide` icon used in HTML/`js/` is in the subset with zero unused icons, `tests/unit/repo_check_test.js` verifies the subset's SHA-384 against `vendor/README.md`, and ISC attribution remains in `THIRD-PARTY-LICENSES.txt` and `src-tauri/about.hbs`.

## ADR-29: Own DESIGN.md generated from the CSS, not a brand file from awesome-design-md
- **Decision:** Author a project-specific `DESIGN.md` in the repo root (Google `DESIGN.md` `version: alpha` front matter + `VoltAgent/awesome-design-md` extra sections) sourced directly from `css/ui.css`, `css/index.css`, `css/transitions.css`, and `css/themes/*.css`, rather than copying a brand `DESIGN.md` from `awesome-design-md`.
- **Why:** Brand `DESIGN.md` files describe light ivory/off-white websites and third-party logos, which conflict with Prompt Architect's dark `#060608` cinematic shell and no-official-logos decision (ADR-17).
- **Consequences:** `tests/unit/design_md_test.js` enforces CSS token parity, `{group.key}` reference resolution, component class existence, canonical section order, and exclusion from `tools/assets.js`.

## ADR-30: App icon unified with the navbar brand mark
- **Decision:** Replace the blue four-point star `src-tauri/app-icon.svg` with `assets/app-icon.svg` (the double-diamond `.pa-brand-mark` / `.brand-mark` SVG in a lavender→violet gradient on a dark rounded square with a soft violet glow), regenerate `src-tauri/icons/` from it (keeping only `bundle.icon` files), and link it as `<link rel="icon" href="assets/app-icon.svg" type="image/svg+xml">` on all 4 pages.
- **Why:** Unifies the Windows installer, taskbar, README, and browser tab icon with the navbar brand mark across every page.
- **Consequences:** `tests/unit/repo_check_test.js` enforces the favicon link and allowlist inclusion, and `tests/unit/desktop_test.js` enforces `src-tauri/icons/` contents.

## ADR-31: Split `js/core/settings.js` into `providers-meta.js`, `settings-store.js`, and `settings.js`
- **Decision:** Split `js/core/settings.js` (~612 lines) into three classic IIFE scripts loaded in order: `js/core/providers-meta.js` (`PROVIDER_META`, `DEFAULT_CONFIG`, URL/provider normalization), `js/core/settings-store.js` (`localStorage` persistence, desktop keyring queue, `getActiveSettings`, `waitForSettingsReady`), and `js/core/settings.js` (`PA.initApiSettings` panel DOM wiring only), keeping every `PA` / `PA._` export name and storage format identical.
- **Why:** Keeps every file in `js/core/` under 400 lines with a single clear responsibility while preserving `file://`, `tools/serve.js`, and strict Tauri CSP compatibility.
- **Consequences:** `tests/unit/ui_contract_test.js` enforces the `<script>` load order, the 400-line cap on `js/core/*.js`, and preservation of all pre-split `PA._` exports.
