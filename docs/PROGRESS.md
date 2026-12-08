# Progress

## Current version

- **Released:** `v0.1.0` (git tag at `f1e3b25`).
- **Landed since `v0.1.0`:**
  - `7d2c59f`: Added web platform rules and git-ignored `.agents/skills/modern-web-guidance/`.
  - `a21664e`, `749060a`: Vendored Newsreader variable font (SIL OFL 1.1) and updated vendor/third-party notices.
  - `28543a1`, `4c8699e`, `cdbc353`: Added deterministic terrain generator (`tools/gen_terrain.js`), cinematic landing page (`index.html`, `css/index.css`, `js/pages/index.js`), and index/contrast/vendor-hash/staging tests.
  - `20f81ee`: Sloped terrain into the floor and cleared the center column.
  - Restructured agent context into slim `AGENTS.md`, scoped `.agents/rules/`, `.agents/skills/`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, and `tests/unit/agents_test.js`.

## Next: Editor-page redesign → `v0.2.0`

1. **Done — Shared design system & JS decoupling** (`css/ui.css`, `css/themes/*.css`, attribute-driven `js/core/`, `css/legacy-state.css` bridge, `tools/ui-preview.html`, `tests/unit/ui_contract_test.js`). Removed duplicate `pa-settings-summary` id from `#historyPanel` and added HTML duplicate-id check in `tests/unit/repo_check_test.js`.
2. **Done — Claude editor page** (`claude.html` rebuilt on `css/ui.css` + `css/themes/claude.css`; removed Tailwind Play, `js/themes/claude.js`, `css/legacy-state.css`, `css/claude.css`, and Google Fonts). Polished `css/ui.css` for opaque wider navbar dropdown panels, responsive API form grid, nowrap mobile badges, and `contrast_test.js` coverage for `claude` + panel fallback.
3. **Done — Gemini editor page** (`gemini.html` rebuilt on `css/ui.css` + `css/themes/gemini.css`; removed Tailwind Play, `js/themes/gemini.js`, `css/legacy-state.css`, `css/gemini.css`, and Google Fonts).
4. **Done — GPT-5.1 editor page** (`gpt.html` rebuilt on `css/ui.css` + `css/themes/gpt.css`; removed Tailwind Play, `js/themes/gpt.js`, `css/legacy-state.css`, `css/gpt.css`, and Google Fonts).
5. **Done — Remove Tailwind Play & tighten CSP** (deleted `vendor/tailwindcss-play-3.4.17.js`, `js/themes/`, `css/legacy-state.css`, and `css/app.css`; enforced strict `style-src 'self'; font-src 'self'` without `'unsafe-inline'` or `dangerousDisableAssetCspModification`; updated licenses, README, AGENTS, rules, skills, and tests). Editor-page redesign is complete; **`v0.2.0`** is next.
6. **Done — Seamless cross-document View Transitions** (`css/transitions.css` + `js/core/transitions.js` loaded in `<head>` across all 4 pages; shared `pa-brand`/`pa-nav`/`pa-tab-indicator`/`pa-hero-title`/`pa-link-claude`/`pa-link-gemini`/`pa-link-gpt` morphs; directional `enter`/`home`/`forward`/`backward` types via `pageswap`/`pagereveal` + Navigation API; `prefers-reduced-motion: reduce` opt-out; `<link rel="expect" href="#main" blocking="render">`; dark `backgroundColor: "#060608"` on Tauri window; `transitions_test.js`, `ui_contract_test.js`, and `desktop_test.js` checks).
7. Release **`v0.2.0`** using `.agents/rules/release-checklist.md`.

## Open manual checks

- OpenAI **Test connection** sending `max_completion_tokens: 1` on reasoning models is unverified against the live API.
- **Download** (`.md` via `blob:` `<a download>`) inside WebView2 is checked by hand only.

## Backlog

- Add xAI and Fireworks presets in the desktop build only (Rust HTTP has no browser CORS restriction).
- Add `cargo audit` to `.agents/rules/release-checklist.md`.
