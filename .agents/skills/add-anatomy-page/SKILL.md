---
name: add-anatomy-page
description: >-
  Adds a new prompt anatomy editor page to Prompt Architect or ports a prompt
  builder prototype. Use when creating a new <page>.html editor, porting a
  prototype, or updating page lists, themes, and golden snapshots.
---

# Add Anatomy Page

## 1. Prototype-porting rules (from `gpt.html`)
- **No CDN:** Replace any CDN Lucide/font/CSS links with vendored `vendor/` assets and `css/ui.css`.
- **No `?key=` in URLs:** Remove prototype API-key URL params and use the shared API settings panel.
- **No official logos:** Do not copy third-party official brand logos.
- **No inline code:** No `<style>`, `style=`, or `element.style`; put tokens in `css/themes/<page>.css`, shared components in `css/ui.css`, and page config in `js/pages/<page>.js`.
- **No inline `on*=`:** Use `data-action` attributes handled by `js/core/page.js`.
- **UI wording & a11y:** Name the page's model in the UI (no user-visible `"Master Prompt"`), add explicit `type="button"` on every `<button>`, and pass WCAG AA contrast.
- **Golden snapshots:** Capture compiled-output snapshots from the prototype's own compile function *before* refactoring to `PA.initPage`.

## 2. Files and lists to create or update
Adding a page = `<page>.html` + `css/themes/<page>.css` + `js/pages/<page>.js` + `PAGES` / `expectedHtml` + golden snapshot.

1. `<page>.html`: Keep the exact script load order (`config.js` → `providers-meta.js` → `settings-store.js` → `settings.js` → `ui.js` → `net.js` → `parse.js` → `providers.js` → `history.js` → `page.js` → `pages/<page>.js`) and all `#pa-provider` `<option>`s.
2. `css/themes/<page>.css`: CSS custom properties on `:root, [data-theme="<page>"]` for the page accent, orb, and `--sec-<key>` / `--sec-<key>-text` tokens, paired with `css/ui.css` (checked by `contrast_test.js`).
3. UI-state contract: use `data-tone`, `data-empty`, `data-loading`, `aria-pressed`, `hidden`, `data-has-key`, and `.history-item*` classes, with no inline styles (enforced by `tests/unit/ui_contract_test.js` and `tests/unit/repo_check_test.js`).
4. `js/pages/<page>.js`: Data-only `PA.initPage({...})` config (history key `pa_history_v1_<theme>` is automatic).
5. `index.html` & `js/pages/index.js`: Add the landing page card and keyboard shortcut.
6. All editor HTML files (`claude.html`, `gemini.html`, `gpt.html`, `<page>.html`): Update navbar page-switcher tabs, and add `pa-link-<page>` (`view-transition-name`) in `css/index.css` + `css/ui.css`, matching selectors in `css/transitions.css`, and an entry in `PAGE_ORDER` in `js/core/transitions.js`.
7. `tools/assets.js`: Add `<page>.html` to `ALLOWED_HTML`.
8. `tests/helpers/harness.js`: Add `<page>: "<page>.html"` to `PAGES` (also feeds `repo_check_test.js` `expectedHtml`).
9. `tests/unit/page_test.js`: Add page harness elements and golden compiled-output snapshots.
10. `tests/unit/contrast_test.js`: Add `<page>` to the contrast check loop.
11. `tests/unit/desktop_test.js`: Add `<page>.html`, `css/themes/<page>.css`, and `js/pages/<page>.js` to expected staged files.
12. Docs: Update `DESIGN.md` (new accent, orb, and section tokens, verified by `tests/unit/design_md_test.js`), `README.md`, `.agents/rules/web-frontend.md`, `.agents/rules/project-layout.md`, `docs/PROGRESS.md` (and `AGENTS.md` if counts/summary change).

## 3. Verify
Run all checks in `AGENTS.md` section 6 (`node --check`, `node tests/run_all.js`, git checks, and browser check).
