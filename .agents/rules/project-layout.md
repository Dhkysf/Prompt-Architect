---
trigger: model_decision
description: Full repository directory tree and HTML script load order for Prompt Architect. Load when locating files, checking project structure, or updating the layout after adding, moving, or removing files.
---

# Project Layout

```
/
├─ .agents/
│  ├─ rules/
│  │  ├─ audit-rubric.md
│  │  ├─ desktop-tauri.md
│  │  ├─ project-layout.md
│  │  ├─ providers.md
│  │  ├─ release-checklist.md
│  │  ├─ testing.md
│  │  └─ web-frontend.md
│  └─ skills/
│     ├─ add-anatomy-page/SKILL.md
│     ├─ add-provider/SKILL.md
│     └─ modern-web-guidance/             git-ignored Apache-2.0 local copy (never edit)
├─ assets/
│  ├─ app-icon.svg                        double-diamond app icon and web favicon
│  └─ hero-terrain.svg                    deterministic wireframe mountain SVG for index.html
├─ docs/
│  ├─ screenshots/
│  │  ├─ claude.png
│  │  ├─ gemini.png
│  │  ├─ gpt.png
│  │  └─ index.png
│  ├─ DECISIONS.md                        date-free ADR log
│  └─ PROGRESS.md                         current version, landed work, next steps, backlog
├─ index.html                             landing page linking to Claude, Gemini, and GPT-5.1 pages
├─ claude.html                            markup + <link>/<script src> tags
├─ gemini.html                            markup + <link>/<script src> tags
├─ gpt.html                               markup + <link>/<script src> tags
├─ css/
│  ├─ themes/
│  │  ├─ claude.css                       Claude CSS custom-property tokens
│  │  ├─ gemini.css                       Gemini CSS custom-property tokens
│  │  └─ gpt.css                          GPT-5.1 CSS custom-property tokens
│  ├─ index.css                           landing page CSS rules
│  ├─ transitions.css                     shared cross-document View Transitions CSS
│  └─ ui.css                              shared dark design system components
├─ js/
│  ├─ core/
│  │  ├─ providers-meta.js  PROVIDER_META, DEFAULT_CONFIG, URL/provider normalization helpers
│  │  ├─ settings-store.js  storage key, localStorage read/write/clear, desktop keyring queue, getActiveSettings
│  │  ├─ settings.js   API settings panel DOM wiring (PA.initApiSettings)
│  │  ├─ transitions.js  directional cross-document View Transition types (loaded in <head>)
│  │  ├─ ui.js         initIcons, showStatus, hideStatus, copyText, desktop external-link handler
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
│  │  ├─ agents_test.js    Validates AGENTS.md, .agents/rules/*.md, and committed .agents/skills/*/SKILL.md
│  │  ├─ contrast_test.js  WCAG AA contrast ratios on index.html and all 3 editor pages
│  │  ├─ copy_test.js      Copy label timer and clipboard fallback
│  │  ├─ design_md_test.js   DESIGN.md front matter and CSS token parity
│  │  ├─ desktop_test.js   Tauri external-link handler, staging script, keyring, and config
│  │  ├─ fetch_test.js     Rate limits, non-JSON, Base URL & provider casing
│  │  ├─ history_test.js   Per-page prompt history, XSS safety, and storage errors
│  │  ├─ icons_test.js     Lucide icon subset parity, coverage, and generator hash check
│  │  ├─ page_test.js      Page controller, golden compiled output, and toggles
│  │  ├─ parse_test.js     Shared response parsing & validation
│  │  ├─ repo_check_test.js  Git-free repo checks: keys, CDNs, innerHTML, inline code, .gitignore, vendor hashes
│  │  ├─ screenshots_test.js  Headless screenshot tool args, browser lookup, and clean staging
│  │  ├─ serve_test.js     Dev server never serves config.js or its Windows name aliases
│  │  ├─ settings_test.js  Settings priority, Remember/Forget & localhost errors
│  │  ├─ terrain_test.js   Deterministic terrain SVG, slope, and center-band clearance
│  │  ├─ transitions_test.js  Directional View Transition type mapping and pageswap/pagereveal
│  │  └─ ui_contract_test.js  Attribute-driven UI-state contract & no utility classes in js/
│  └─ run_all.js           Test runner executing all tests/unit/*_test.js files
├─ tools/
│  ├─ assets.js            Shared strict asset allowlist for stage_desktop.js and serve.js
│  ├─ capture_screenshots.js  Headless Edge/Chrome screenshot generator for docs/screenshots/
│  ├─ gen_icons.js         Generates vendor/lucide-icons-1.79.0.js from SHA-384-verified Lucide UMD
│  ├─ gen_terrain.js       Deterministic SVG terrain generator for assets/hero-terrain.svg
│  ├─ serve.js             Dev-only static server on 127.0.0.1:8765 (never serves config.js)
│  ├─ stage_desktop.js     Stages allowlisted HTML/CSS/JS/vendor assets into gitignored src-tauri/dist/
│  ├─ ui-preview.css       Styles for tools/ui-preview.html
│  └─ ui-preview.html      Static 3-theme component gallery (not staged, not served)
├─ src-tauri/              Tauri v2 Windows desktop wrapper (cargo tauri dev / cargo tauri build)
│  ├─ capabilities/default.json
│  ├─ icons/
│  ├─ src/{http.rs, main.rs, secrets.rs}
│  ├─ about.hbs, about.toml, audit.toml, build.rs, Cargo.lock, Cargo.toml, tauri.conf.json
├─ vendor/
│  ├─ fonts/newsreader-latin-opsz-normal.woff2
│  ├─ lucide-icons-1.79.0.js
│  └─ README.md
├─ config.example.js
├─ config.js               git-ignored, holds owner's real key (never read/print/commit)
├─ .gitattributes, .gitignore, AUDIT.md (git-ignored), DESIGN.md, LICENSE, README.md, THIRD-PARTY-LICENSES.txt, AGENTS.md
```

Script load order in all editor HTML files: `js/core/transitions.js` (in `<head>`) → `config.js` → `js/core/providers-meta.js` → `js/core/settings-store.js` → `js/core/settings.js` → `js/core/ui.js` → `js/core/net.js` → `js/core/parse.js` → `js/core/providers.js` → `js/core/history.js` → `js/core/page.js` → `js/pages/<page>.js`.
