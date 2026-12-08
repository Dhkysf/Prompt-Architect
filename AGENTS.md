# AGENTS.md

Rules for AI coding agents working in this repository. Read this file fully before every task. If this file and the code disagree, the code wins. Fix this file in the same change.

## 1. Project

**Prompt Architect** is a static, zero-build web app (plus a Tauri v2 Windows desktop wrapper) that expands a short idea into a structured prompt across three editor pages (`claude.html`, `gemini.html`, `gpt.html`) linked from `index.html`.
It supports 10 providers (Gemini, OpenAI, Anthropic, OpenRouter, Groq, DeepSeek, Mistral, Together AI, Cerebras, and `custom` OpenAI-compatible such as 9router) configured via `config.js` or the in-page API settings panel.
Owner: a beginner on Windows who uses the app personally. The repo is **public** on GitHub.

## 2. Hard technical constraints

The app must work when the owner double-clicks the HTML file (`file://`):

- Use classic `<script src="...">` tags only. **No** `type="module"`, `import`, or `export` (blocked on `file://`).
- **No** `fetch()` of local files and no `.json` config. Config stays a `.js` file that sets `window.PA_CONFIG`.
- No build step, no npm, no bundler, no framework, no new CDN dependency unless the owner asks.
- A missing `config.js` must never crash the page (fresh clones and GitHub Pages do not have it). `js/core/settings.js` falls back to defaults.
- Shared logic goes in `js/core/` (one file per job, each an IIFE): public API stays on `window.PA`, private cross-file internals go on `window.PA._` (never bare globals), and cross-file calls resolve at call time. Page-specific logic goes in `js/pages/`. If you change shared UI (for example the API settings panel), update **all** editor pages so they stay in sync.
- Keep the UI language English. Keep each page's colors and layout.
- No third-party scripts from CDNs. Vendored scripts live in `vendor/`, are never edited, and are upgraded only via `vendor/README.md`.
- No inline CSS/JS in HTML; theme colors live in `js/themes/`.
- No inline `on*=` event handlers in HTML; use `data-action` attributes with delegated listeners in `js/core/page.js` (enforced by `tests/unit/repo_check_test.js`).

## 3. Secrets (public repo)

- Never ask the owner for an API key. Never print, log, or echo one. Never put one in the URL, DOM text, error messages, commit messages, or test files.
- Header rules per kind:
  - `gemini`: `x-goog-api-key`
  - `anthropic`: `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`
  - `openai` presets (`openai`, `openrouter`, `groq`, `deepseek`, `mistral`, `together`, `cerebras`): `Authorization: Bearer`
  - `custom`: `x-api-key` by default (or `Authorization: Bearer` when `customKeyHeader` is `"authorization"`), and no auth header when the key is empty. Never use `?key=` in a URL.
- Never open, edit, or `git add` `config.js`. Never use `git add -f`.
- Committed files contain placeholders only (for example `AIza...your-key...`). No local paths (`C:\`, `E:\`), emails, or personal data.
- If you find a real key in tracked files or in git history: **stop**, do not commit or push, and tell the owner to revoke the key in Google AI Studio / OpenRouter. Deleting the commit is not enough.

## 4. Ponytail

Apply Ponytail (`DietrichGebert/ponytail`) to **every** coding task in this repo:

- Check in order: does it need to exist → already in this codebase (`window.PA`, existing helpers) → browser/platform feature → minimum code that works.
- Shortest *complete* diff: finish every caller and all 3 editor pages. No speculative options, wrappers, or "for later" code.
- Never cut validation, error handling, security (section 3), or accessibility.
- End your reply with 1–2 lines: what you skipped or did not check, and any risk the owner must know.
- Run `/ponytail-review` on your diff before committing non-trivial changes.

## 5. Codegraph

If `codegraph_*` MCP tools are available:

- Use them first to find symbols, callers, and impact before reading whole files or grepping; query callers before changing `js/core/`.
- Re-index after adding, moving, or renaming files; keep `.codegraph/` in `.gitignore` and never commit it.
- Otherwise fall back to reading files directly. Never invent codegraph output.

## 6. Verification (before every commit)

Run these and report the results in your reply:

1. `node --check` on every file in `js/core/*.js`, `js/pages/*.js`, and `js/themes/*.js`. If Node is not installed, skip it and say so.
2. `node tests/run_all.js` (all cases must pass). New logic in `js/core/` gets a case in the matching `tests/unit/*_test.js` file in the same commit.
3. Run when git works, from the repo root with `git -C "<repo root>" ...`:
   - `git -C "<repo root>" diff --cached | Select-String -Pattern "AIza[0-9A-Za-z_-]{35}|sk-or-v1-[0-9a-f]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{32,}"` must print nothing.
   - `git -C "<repo root>" check-ignore -v config.js` must show the `.gitignore` rule.
   - `git -C "<repo root>" ls-files config.js` must print nothing.
   - If git reports "must be run in a work tree", skip these and say so in the reply. Do not fail silently.
4. Browser check (when HTML/CSS/app JS changed): first try `file://`; if refused, start `node tools/serve.js` (outside the sandbox on Windows if `EPERM` blocks `fs.realpath.native`), check `claude.html`, `gemini.html`, and `gpt.html` for zero console errors (except expected `config.js` 404), example load, field edit, format toggle, Copy, and no-key banner, then stop the server. Never serve `config.js`.

Do not create throwaway test scripts inside the repo. Use a temp folder or delete them before committing.

## 7. Git and commits

Commit automatically when a task is finished **and** section 6 passes. Do not ask first. Do not commit half-done or failing work.

- **One logical change per commit.** Stage files explicitly by path (`git add js/core/settings.js README.md`). Avoid `git add .` / `-A`. Check `git status` and `git diff --cached` before committing.
- **Never** `git push`, `git push --force`, `git commit --amend` on pushed commits, `git rebase` on pushed history, or `git reset --hard`. The owner pushes manually.
- Do not change git config (`user.name`, `user.email`, remotes).
- Run each Git command as a separate command (no `;`, `&&`, `Write-Host`, or `$LASTEXITCODE` chaining).
- Search repo text with `git grep --no-index --exclude-standard ...` so `.gitignore` is respected.

### Conventional Commits

Format: `<type>(<optional scope>): <summary>` (imperative, lowercase start, no trailing period, max 72 chars; optional body wrapped at 72 chars; `!` + `BREAKING CHANGE:` for breaking changes).

- Types: `feat`, `fix`, `refactor`, `style`, `docs`, `chore`, `perf`, `test`, `revert`
- Scopes: `claude`, `gemini`, `gpt`, `common`, `desktop`, `config`, `readme`, `agents`
- Examples: `feat(common): add OpenAI-compatible provider`, `fix(gemini): keep Markdown toggle state`, `docs(agents): update rules index`

## 8. Docs & talking to the owner

- **When a task is finished, update `docs/PROGRESS.md` (and `docs/DECISIONS.md` if you made or reversed a decision) in the same commit.**
- Every new config field goes in `config.example.js` (placeholder/default), `README.md`, and gets a safe fallback in `js/core/settings.js` in the same commit.
- Keep `README.md` beginner-friendly for Windows (one PowerShell block per step with expected result).
- Update `.agents/rules/project-layout.md` when files are added, moved, or removed.
- Reply in **English**, simple and beginner-friendly. Report what changed, section 6 verification results, commit hash(es), and the Ponytail "skipped / risks" lines. If a request conflicts with this file, explain the risk and ask first.

## Where to find more

- `.agents/rules/desktop-tauri.md` — Tauri v2 HTTP/proxy policy, Credential Manager secrets, capabilities, CSP, Rust checks.
- `.agents/rules/web-frontend.md` — `modern-web-guidance`, browser support, script order, `data-action`, a11y/contrast, page anatomies.
- `.agents/rules/providers.md` — Provider kinds, headers, JSON modes, retries, redaction, model-ID verification.
- `.agents/rules/testing.md` — `tests/run_all.js`, fail-first discipline, VM harness, golden snapshots, test file map.
- `.agents/rules/project-layout.md` — Full directory tree and HTML script load order.
- `.agents/rules/release-checklist.md` — Manual Windows release, `cargo about`, installer naming/SHA-256, smoke tests.
- `.agents/rules/audit-rubric.md` — Manual read-only security/correctness audit rubric and `AUDIT.md` format.
- `.agents/skills/add-provider/SKILL.md` — Procedure for CORS-checking and adding a new provider preset.
- `.agents/skills/add-anatomy-page/SKILL.md` — Procedure for porting or adding a new prompt anatomy page.
- `docs/DECISIONS.md` — Date-free architecture decision log.
- `docs/PROGRESS.md` — Current version, landed work, next steps, open manual checks, and backlog.
