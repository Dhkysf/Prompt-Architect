---
trigger: glob
globs: "*.html, css/**, js/**"
description: Frontend rules for HTML, CSS, and client-side JS: modern-web-guidance usage, browser support, page anatomies, script order, data-action, no innerHTML, accessibility, contrast, and UI wording.
---

# Web Frontend Rules

## Web platform and browser support
- **Modern web guidance:** Before changing HTML, CSS, or client-side JS (`*.html`, `css/`, `js/`), use the `modern-web-guidance` skill (`.agents/skills/modern-web-guidance/`): `search` first, then `retrieve` matching ids. Adapt its vanilla examples to `window.PA`, `data-action` delegation, and `css/ui.css` + `css/themes/<page>.css`. Do not use it for `tests/`, `tools/`, `src-tauri/`, or docs.
- **Running it on Windows:** `npx.cmd -y modern-web-guidance@latest <command>` (first run needs network, so it may need to run outside the sandbox).
- **Browser support:** Files run as plain web pages (`file://`, localhost, GitHub Pages) and inside Tauri WebView2 (Chromium). Baseline Widely available features need no fallback. A Baseline Newly available feature is allowed only behind feature detection with a fallback of `<= 20` lines. No polyfill libraries, new dependencies, CDN, or build step.
- **No `legacy-scan`** unless the owner asks for a modernization audit.

## Page structure and script order
- Script load order in all editor HTML files: `config.js` → `js/core/providers-meta.js` → `js/core/settings-store.js` → `js/core/settings.js` → `js/core/ui.js` → `js/core/net.js` → `js/core/parse.js` → `js/core/providers.js` → `js/core/history.js` → `js/core/page.js` → `js/pages/<page>.js`. Keep it.
- Keep the UI language English and each page's colors and layout.
- Read `DESIGN.md` before any visual change. When you change a token in `css/themes/` or `css/ui.css`, update `DESIGN.md` in the same commit (`tests/unit/design_md_test.js` enforces it). Optional lint: `npx.cmd -y -p @google/design.md designmd lint DESIGN.md` (needs network once; never add npm files to the repo; expected: 0 errors; orphaned-tokens warnings for section colours are accepted).
- If you change shared UI (such as the API settings panel or navbar), update **all** editor pages so they stay in sync.
- No inline CSS, JS, or `style=` attributes in HTML, and no `element.style` / `setAttribute('style', ...)` in `js/`. Shared dark design system components live in `css/ui.css`; page tokens live in `css/themes/<page>.css`.
- **UI-state contract:** `js/core/` drives dynamic UI state via attributes and semantic classes: `data-tone="info|success|warning|error"` on `#statusBanner`, `data-empty="true|false"` on `#compiledOutput`, `data-loading="true"` on loading fields, `aria-pressed="true|false"` on format buttons, `hidden` property for visibility, `data-has-key="true|false"` on `#pa-settings-summary`, and `.history-item*` classes in `js/core/history.js`.
- No inline `on*=` event handlers in HTML; use `data-action` attributes with delegated listeners in `js/core/page.js`.
- No `innerHTML`, `outerHTML`, or `insertAdjacentHTML` in `js/` (use `createElement` and `textContent`).

## Accessibility and contrast
- Every `<button>` in HTML must have an explicit `type=` attribute.
- Every input has a `<label>`; decorative header `<svg>` icons have `aria-hidden="true"`; `#statusBanner` uses `role="status" aria-live="polite" aria-atomic="true"`.
- The scrollable preview container (`#compiledOutput` wrapper) has `tabindex="0" role="region" aria-label="Compiled prompt preview"`.
- Text, labels, badges, and placeholders must pass WCAG AA (`>= 4.5:1`; `>= 3:1` for large muted headline on `index.html`), enforced by `tests/unit/contrast_test.js`.
- No Google Fonts on any page (all pages use vendored Newsreader in `vendor/fonts/` and system font stacks).

## UI wording and page anatomies
- Each editor page names its own model in the UI (`Claude`, `Gemini`, `GPT-5.1`) instead of `"Master Prompt"` (enforced by `tests/unit/repo_check_test.js`). Keep `systemPrompt`, `userPrompt`, `schemaName`, and download filenames unchanged.
- In desktop mode (`window.__TAURI__`), omit `config.js`, `"this browser"`, CORS, and `F12` wording.
- **Pages:**
  - `index.html`: landing page linking to the 3 editor pages with keyboard shortcuts `1`/`2`/`3` (`js/pages/index.js`).
  - `claude.html`: 6 parts (`Role`, `Task`, `Context`, `Reasoning`, `Stop Conditions`, `Output`); format: Clean or XML.
  - `gemini.html`: 3 zones / 6 parts (`Role`, `Constraints`, `Output`, `Context`, `Task`, `Final`); format: XML or Markdown.
  - `gpt.html`: 8 layers (`Role`, `Primary Objective`, `Scope`, `Tone`, `Structure`, `Tool Usage`, `Verbosity & Details`, `Interaction & Closing`); format: Clean or Markdown.

## Cross-document View Transitions
- `css/transitions.css` (loaded by `index.html` and all editor pages) opts in with `@view-transition { navigation: auto; }`, defines directional root animations (`enter`, `home`, `forward`, `backward` via `html:active-view-transition-type(...)`), and disables both `@view-transition` and `::view-transition-*` animations (`!important`) under `@media (prefers-reduced-motion: reduce)`.
- `js/core/transitions.js` is loaded in `<head>` without `defer`/`async` on all 4 pages; it computes `PA._.transitionType(fromPath, toPath)` (`index < claude < gemini < gpt`) and applies the type in `pageswap`/`pagereveal` using `navigation.activation`.
- Shared `view-transition-name` values (CSS selectors only, `<= 1` matched element per page): `pa-brand` (`.brand`, `.pa-brand`), `pa-nav` (`.pa-nav`), `pa-tab-indicator` (`.pa-tab[aria-current="page"]::before`), `pa-hero-title` (`.pa-hero-title`), and `pa-link-claude` / `pa-link-gemini` / `pa-link-gpt` (`.nav-links a[href="..."]` on `index.html`, `.pa-tab[href="..."]` on editors). Text morphs use `height: 100%; object-fit: none;` so labels cross-fade without stretching.
