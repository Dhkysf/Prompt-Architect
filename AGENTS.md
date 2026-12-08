# AGENTS.md

Rules for AI coding agents working in this repository. Read this file fully before every task. If this file and the code disagree, the code wins. Fix this file in the same change.

## 1. Project

**Prompt Architect** is a small static web app with no build step. You type a short idea, an AI model expands it into a structured "master prompt", and you can edit each part and copy the compiled result.

There are three pages with the same engine and a different prompt anatomy:

- `claude.html`: Claude anatomy with 6 parts: Role, Task, Context, Reasoning, Stop Conditions, Output. Output format: Clean or XML.
- `gemini.html`: Gemini anatomy: Role, Constraints, Output, Context, Task, Final. Output format: Markdown or XML.
- `gpt.html`: GPT-5.1 anatomy with 8 layers: Role, Primary Objective, Scope, Tone, Structure, Tool Usage, Verbosity & Details, Interaction & Closing. Output format: Clean or Markdown.

Providers: Gemini (default model `gemini-3-flash-preview`), OpenAI, Anthropic (Claude), OpenRouter, Groq, DeepSeek, Mistral, Together AI, Cerebras, and OpenAI-compatible (`custom`, for example 9router at `http://localhost:20128/v1`). Adding a provider = one `PROVIDER_META` entry + a `fetch_test` case + docs (plus the `<option>` in `claude.html`, `gemini.html`, and `gpt.html`). Adding a page = `<page>.html` + `js/themes/<page>.js` + `css/<page>.css` + `js/pages/<page>.js` + `PAGES`/`expectedHtml` + golden snapshot (plus `index.html` card, page switcher links, and docs). You can set the key and model in `config.js` or in the "API settings" panel on the page.

Owner: a beginner on Windows who uses the app personally. The repo is **public** on GitHub.

### Layout

```
/
├─ assets/
│  └─ hero-terrain.svg                   deterministic wireframe mountain SVG for index.html
├─ index.html                             landing page linking to Claude, Gemini, and GPT-5.1 pages
├─ claude.html                            markup + <link>/<script src> tags
├─ gemini.html                            markup + <link>/<script src> tags
├─ gpt.html                               markup + <link>/<script src> tags
├─ css/
│  ├─ app.css                             shared CSS rules
│  ├─ claude.css                          Claude page CSS rules
│  ├─ gemini.css                          Gemini page CSS rules
│  ├─ gpt.css                             GPT-5.1 page CSS rules
│  └─ index.css                           landing page CSS rules
├─ js/
│  ├─ themes/
│  │  ├─ claude.js                        Tailwind theme config for Claude
│  │  ├─ gemini.js                        Tailwind theme config for Gemini
│  │  └─ gpt.js                           Tailwind theme config for GPT-5.1
│  ├─ core/
│  │  ├─ settings.js   storage key, DEFAULT_CONFIG, PROVIDER_META, settings & API settings panel
│  │  ├─ ui.js         initIcons, showStatus, hideStatus, copyText
│  │  ├─ net.js        secret extraction/sanitizing, rate-limit wait, non-JSON errors, fetchWithRetry
│  │  ├─ parse.js      parseJsonResponse, coerceFieldValue, validateStructuredResponse
│  │  ├─ providers.js  Gemini, Anthropic & OpenAI-compatible calls, resolveRequestSettings, testConnection, generateStructuredPrompt
│  │  ├─ history.js    per-page prompt history storage, snapshot & render factory
│  │  └─ page.js       PA.initPage controller and window.* globals
│  └─ pages/
│     ├─ claude.js     Claude page: data-only PA.initPage({...}) config
│     ├─ gemini.js     Gemini page: data-only PA.initPage({...}) config
│     ├─ gpt.js        GPT-5.1 page: data-only PA.initPage({...}) config
│     └─ index.js      Landing page keyboard shortcuts (1/2/3)
├─ tests/
│  ├─ helpers/
│  │  ├─ desktop_crates.json
│  │  └─ harness.js        Shared VM harness, HTML script loader, and DOM/localStorage/fetch/clock stubs
│  ├─ unit/
│  │  ├─ contrast_test.js  Node unit test for WCAG AA contrast ratios on all 3 editor pages
│  │  ├─ copy_test.js      Node unit test for copy label timer and clipboard fallback
│  │  ├─ desktop_test.js   Node unit test for Tauri external-link handler, staging script, and config
│  │  ├─ fetch_test.js     Node unit test for rate limits, non-JSON, Base URL & provider casing
│  │  ├─ history_test.js   Node unit test for per-page prompt history, XSS safety, and storage errors
│  │  ├─ page_test.js      Node unit test for page controller, golden compiled output, and toggles
│  │  ├─ parse_test.js     Node unit test for shared response parsing & validation
│  │  ├─ repo_check_test.js  Git-free repo checks: no API keys, no CDN URLs, no innerHTML in js/, local script/link files exist, .gitignore rules
│  │  ├─ serve_test.js     Node test: dev server never serves config.js or its Windows name aliases
│  │  ├─ settings_test.js  Node unit test for settings priority, Remember/Forget & localhost errors
│  │  └─ terrain_test.js   Node unit test for deterministic terrain SVG, slope, and center-band clearance
│  └─ run_all.js           Test runner executing all tests/unit/*_test.js files
├─ tools/
│  ├─ assets.js            Shared strict asset allowlist for stage_desktop.js and serve.js
│  ├─ gen_terrain.js       Deterministic SVG terrain generator for assets/hero-terrain.svg
│  ├─ serve.js             Dev-only static server on 127.0.0.1:8765 for browser tests (never serves config.js)
│  └─ stage_desktop.js     Stages allowlisted HTML/CSS/JS/vendor assets into gitignored src-tauri/dist/
├─ src-tauri/              Tauri v2 Windows desktop wrapper (cargo tauri dev / cargo tauri build)
│  ├─ capabilities/
│  │  └─ default.json
│  ├─ icons/
│  ├─ src/
│  │  ├─ http.rs
│  │  ├─ main.rs
│  │  └─ secrets.rs
│  ├─ about.hbs
│  ├─ about.toml
│  ├─ app-icon.svg
│  ├─ build.rs
│  ├─ Cargo.lock
│  ├─ Cargo.toml
│  └─ tauri.conf.json
├─ vendor/
│  ├─ fonts/
│  │  └─ newsreader-latin-opsz-normal.woff2
│  ├─ tailwindcss-play-3.4.17.js
│  ├─ lucide-1.79.0.min.js
│  └─ README.md      vendored scripts & fonts metadata + upgrade steps
├─ config.example.js   committed template (placeholders only)
├─ config.js           git-ignored, holds the owner's real key. Never read it, print it or commit it
├─ .agents/skills/modern-web-guidance/  git-ignored local copy of the modern-web-guidance skill (Apache-2.0, never edit)
├─ .gitattributes
├─ .gitignore
├─ AUDIT.md
├─ LICENSE
├─ README.md
├─ THIRD-PARTY-LICENSES.txt
└─ AGENTS.md
```

Script load order in all HTML files: `config.js` → `js/core/settings.js` → `js/core/ui.js` → `js/core/net.js` → `js/core/parse.js` → `js/core/providers.js` → `js/core/history.js` → `js/core/page.js` → `js/pages/<page>.js`. Keep it.

## 2. Hard technical constraints

The app must work when the owner double-clicks the HTML file (`file://`):

- Use classic `<script src="...">` tags only. **No** `type="module"`, `import` or `export`. ES modules are blocked on `file://`.
- **No** `fetch()` of local files and no `.json` config, for the same reason. Config stays a `.js` file that sets `window.PA_CONFIG`.
- No build step, no npm, no bundler, no framework, no new CDN dependency unless the owner asks.
- A missing `config.js` must never crash the page (fresh clones and GitHub Pages do not have it). `js/core/settings.js` falls back to defaults.
- Shared logic goes in `js/core/` (one file per job, each an IIFE): public API stays on `window.PA`, private cross-file internals go on `window.PA._` (never bare globals), and cross-file calls resolve at call time. Page-specific logic goes in `js/pages/`. If you change shared UI (for example the API settings panel), update **all** pages so they stay in sync.
- Keep the UI language English. Keep each page's colors and layout.
- No third-party scripts from CDNs. Vendored scripts live in `vendor/`, are never edited, and are upgraded only via the steps in `vendor/README.md`.
- No inline CSS/JS in HTML; theme colors live in `js/themes/`.
- No inline `on*=` event handlers in HTML; use `data-action` attributes with delegated listeners in `js/core/page.js` (enforced by `tests/unit/repo_check_test.js`).

### Desktop app (Tauri v2)

- **Request path:** When `window.__TAURI__` exists, `js/core/net.js` routes requests through the Rust `http_request` command (`reqwest` + `rustls` with `ring`, no OpenSSL, no `tauri-plugin-http`), which sends no `Origin` header so 9router works without `tools/serve.js`.
- **URL & HTTP policy (`src-tauri/src/http.rs`):** `https://` to any host; `http://` only when the host is literally `localhost`, `127.0.0.1`, or `[::1]` (rejects `file:`, other `http://` hosts, subdomains, and `@` userinfo tricks). `GET`/`POST` only, redirects disabled (`Policy::none()`), timeout clamped to 1–120 s, response capped at 8 MB, typed errors (`network` | `timeout` | `blocked` | `too_large`) with no secrets/headers/bodies in errors or logs.
- **Secret storage (`src-tauri/src/secrets.rs`):** Desktop API keys are stored in Windows Credential Manager (`keyring` crate, service `com.promptarchitect.desktop`) via `secrets_load`, `secret_set`, and `secret_delete` (id `^[a-z0-9_-]{1,32}$`, key `<= 512` bytes), registered explicitly in `src-tauri/build.rs` (`AppManifest`) and allowed in `src-tauri/capabilities/default.json`. `js/core/settings.js` never writes keys to `localStorage` in desktop mode and migrates any legacy `localStorage` keys on startup.
- **CSP rationale (`src-tauri/tauri.conf.json`):** `script-src-attr 'unsafe-inline'` is removed (no inline handlers) and `connect-src` is tightened to `'self' ipc: http://ipc.localhost` (requests go through Rust). `dangerousDisableAssetCspModification: ["style-src"]` is kept because Tauri injecting hashes into `style-src` disables `'unsafe-inline'`, which breaks Tailwind Play's runtime `<style>` injection.

### Web platform and browser support

- **Modern web guidance:** Before changing HTML, CSS, or client-side JS (`*.html`, `css/`, `js/`), use the `modern-web-guidance` skill (`.agents/skills/modern-web-guidance/`): `search` first, then `retrieve` the matching ids. Adapt its vanilla examples to this repo (`window.PA`, `data-action` delegation, vendored Tailwind). Do not use it for `tests/`, `tools/`, `src-tauri/` Rust, or docs.
- **Running it on Windows:** `npx.cmd -y modern-web-guidance@latest <command>`. The first run needs network, so it may have to run outside the sandbox.
- **Browser support:** The same files run as plain web pages in any current browser (`file://`, localhost, GitHub Pages) and inside the Tauri desktop app (WebView2, Chromium). Baseline Widely available features need no fallback. A Baseline Newly available feature is allowed only behind feature detection, with a fallback of 20 lines or fewer. No polyfill libraries, new dependencies, CDN, or build step.
- **No `legacy-scan`** unless the owner asks for a modernization audit.

## 3. Secrets (public repo)

- Never ask the owner for an API key. Never print, log or echo one. Never put one in the URL, DOM text, error messages, commit messages or test files.
- Header rules per kind:
  - `gemini`: `x-goog-api-key`
  - `anthropic`: `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`
  - `openai` presets (`openai`, `openrouter`, `groq`, `deepseek`, `mistral`, `together`, `cerebras`): `Authorization: Bearer`
  - `custom`: `x-api-key` by default (or `Authorization: Bearer` when `customKeyHeader` is `"authorization"`), and no auth header when the key is empty. Never use `?key=` in a URL.
- Never open, edit or `git add` `config.js`. Never use `git add -f`.
- Committed files contain placeholders only (for example `AIza...your-key...`). No local paths (`C:\`, `E:\`), emails or personal data.
- If you find a real key in tracked files or in git history: **stop**, do not commit or push, and tell the owner to revoke the key in Google AI Studio / OpenRouter. Deleting the commit is not enough.

## 4. Ponytail

The owner starts prompts with `/ponytail` (skill from `DietrichGebert/ponytail`). Apply its rules to **every** coding task in this repo, even if the prompt does not start with `/ponytail`:

- Before writing, check in this order: does it need to exist → already in this codebase (`window.PA`, existing helpers) → browser/platform feature → minimum code that works.
- Shortest *complete* diff: finish every caller and all 3 editor pages. No speculative options, wrappers or "for later" code.
- Never cut validation, error handling, security (section 3) or accessibility.
- End your reply with 1–2 lines: what you skipped or did not check, and any risk the owner must know.
- If the `/ponytail-review` skill is installed, run it on your diff before committing non-trivial changes.

## 5. Codegraph

If codegraph tools (`codegraph_*` MCP tools) are available:

- Use them first to find symbols, callers and impact (for example everything that calls `PA.generateStructuredPrompt` or `getActiveSettings`) before reading whole files or grepping.
- Before renaming or changing a function in `js/core/`, query its callers. Both page scripts and other core modules may depend on it.
- Re-index after you add, move or rename files.
- If codegraph creates an index folder inside the repo, make sure it is in `.gitignore`. Never commit it.

If codegraph is not available, fall back to reading the files. This repo is small (4 HTML files, 13 app JS files, and 3 Rust files). Do not invent codegraph output.

## 6. Verification (before every commit)

Run these and report the results in your reply:

1. `node --check` on every file in `js/core/*.js`, `js/pages/*.js`, and `js/themes/*.js`. If Node is not installed, skip it and say so.
2. `node tests/run_all.js` (all cases must pass). New logic in `js/core/` gets a case in the matching `tests/unit/*_test.js` file in the same commit. It also runs `tests/unit/repo_check_test.js`, which replaces the old `git grep` secret/CDN scans and the `<script src>` existence check, so no git is needed.
3. Run when git works, from the repo root with `git -C "<repo root>" ...`:
   - `git -C "<repo root>" diff --cached | Select-String -Pattern "AIza[0-9A-Za-z_-]{35}|sk-or-v1-[0-9a-f]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{32,}"` must print nothing.
   - `git -C "<repo root>" check-ignore -v config.js` must show the `.gitignore` rule.
   - `git -C "<repo root>" ls-files config.js` must print nothing.
   - If git reports "must be run in a work tree", skip these and say so in the reply. Do not fail silently.
4. Browser check: first try `file://`. If it is refused (`ERR_DISALLOWED_URL`), start `node tools/serve.js` in the background (on Windows it needs `fs.realpath.native`, which some sandboxes block with EPERM; run it outside the sandbox then) and open `http://127.0.0.1:8765/claude.html`, `http://127.0.0.1:8765/gemini.html`, and `http://127.0.0.1:8765/gpt.html`, run the same checks, then stop the server. Check for no console errors (only the expected 404 for `config.js` is allowed), that the example loads, that editing a field updates the compiled prompt, that the format toggle and Copy work, and that clicking Architect with no key shows the "add your API key" banner instead of sending a request. Never open or print the real `config.js`, and never add another way to serve it.

Do not create throwaway test scripts inside the repo. Use a temp folder or delete them before committing.

### Release checklist (third-party licenses)

When `src-tauri/Cargo.lock` or `vendor/` changes, regenerate `THIRD-PARTY-LICENSES.txt` and update `tests/helpers/desktop_crates.json`:

```powershell
cargo about generate --config src-tauri/about.toml --manifest-path src-tauri/Cargo.toml --output-file THIRD-PARTY-LICENSES.txt src-tauri/about.hbs
```

## 7. Git and commits

Commit automatically when a task is finished **and** section 6 passes. Do not ask first. Do not commit half-done or failing work.

- **One logical change per commit.** Split unrelated changes into separate commits.
- Stage files explicitly by path (`git add js/core/settings.js README.md`). Avoid `git add .` / `-A` so stray files never slip in. Check `git status` and `git diff --cached` before committing.
- **Never** `git push`, `git push --force`, `git commit --amend` on pushed commits, `git rebase` on pushed history, or `git reset --hard`. The owner pushes manually.
- Do not change git config (user.name, user.email, remotes).
- Run each Git command as a separate command. Do not combine them with `;`, `&&`, `Write-Host`, or `$LASTEXITCODE` on a single line.
- To search for text in the repo, use `git grep --no-index --exclude-standard ...` (run it in the sandbox and make sure to respect the .gitignore file).

### Conventional Commits

Format: `<type>(<optional scope>): <summary>`

- Summary: English, imperative mood, lowercase start, no trailing period, max 72 characters.
- Optional body after a blank line: explain *why*, wrapped at 72 characters.
- Breaking change: add `!` after the type/scope and a `BREAKING CHANGE:` footer. Example: a renamed `PA_CONFIG` field that breaks existing `config.js` files.

Types:

- `feat`: new user-visible feature
- `fix`: bug fix
- `refactor`: code change with no behaviour change
- `style`: formatting or CSS/visual tweak with no logic change
- `docs`: README, AGENTS.md, comments only
- `chore`: .gitignore, config template, housekeeping
- `perf`: faster or lighter with the same behaviour
- `test`: tests or self-checks only
- `revert`: revert an earlier commit

Scopes (optional, use when the change is limited to one area): `claude`, `gemini`, `gpt`, `common`, `desktop`, `config`, `readme`, `agents`.

Examples:

```
feat(common): add OpenAI-compatible provider for local gateways
fix(gemini): keep Markdown toggle state after loading the example
refactor(common): reuse OpenRouter request code for custom base URL
chore(config): add customModel to config.example.js
docs(readme): explain where to get a Gemini API key
docs(agents): document codegraph usage
```

## 8. Docs

- Every new config field goes in `config.example.js` (placeholder/default), in `README.md`, and gets a safe fallback in `js/core/settings.js`. All in the same commit.
- Keep `README.md` beginner-friendly for Windows: one PowerShell block per step, with the expected result.
- Update the layout tree in this file when files are added, moved or removed.

## 9. Talking to the owner

- Reply in **English**, simple and beginner-friendly. Explain technical terms briefly. Code, comments, commit messages, README and this file are English too.
- Report what changed, the verification results (section 6), the commit hash(es), and the Ponytail "skipped / risks" lines.
- If a request conflicts with this file (for example "just commit config.js"), explain the risk and ask before doing it.
