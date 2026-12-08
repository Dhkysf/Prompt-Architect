---
trigger: glob
globs: "tests/**"
description: Unit testing rules: VM harness, golden snapshots, prove-test-fails-first discipline, no throwaway scripts, and coverage map of every test file.
---

# Testing Rules

## Core discipline
- Run all unit tests with `node tests/run_all.js` (zero external dependencies; all cases must pass).
- **Prove the new test fails first:** When adding a feature or fixing a bug, write the test case first and confirm it fails before implementing the fix.
- New logic in `js/core/` gets a case in the matching `tests/unit/*_test.js` file in the same commit.
- Never create throwaway test scripts inside the repo (use a temp folder or delete them before committing).
- Never put real API keys in test files.

## Harness and golden snapshots
- `tests/helpers/harness.js` provides `ROOT`, `PAGES`, `sharedScripts`, `pageScripts`, `loadScripts`, `makeElement`, `createHarness`, and mock response helpers.
- `tests/unit/page_test.js` holds golden compiled-output snapshots for all 6 page×format combinations (Claude Clean/XML, Gemini XML/Markdown, GPT Clean/Markdown). When adding a page, capture its golden snapshots from the prototype's own compile function before refactoring.

## Test files (`tests/unit/`)
- `agents_test.js`: `AGENTS.md` size/headings/index, `.agents/rules/*.md` frontmatter/size, committed `.agents/skills/*/SKILL.md`.
- `contrast_test.js`: WCAG AA contrast ratios on `index.html` and all 3 editor pages.
- `copy_test.js`: Copy label timer and clipboard fallback.
- `desktop_test.js`: Tauri external-link handler, `stage_desktop.js`, `tauri.conf.json`, capabilities/opener origins, keyring races, desktop copy, and license bundle/version checks.
- `fetch_test.js`: Rate limits, non-JSON, Base URL, provider casing, and header/JSON-mode rules.
- `history_test.js`: Per-page prompt history, XSS safety, and storage errors.
- `icons_test.js`: Lucide icon subset rendering, swap, coverage, and `gen_icons.js` SHA-384 check.
- `page_test.js`: Page controller, golden compiled output, and format toggles.
- `parse_test.js`: Shared response parsing and validation.
- `repo_check_test.js`: Git-free checks for API keys, CDN URLs, `innerHTML`, inline CSS/JS/`on*=`, `<button type=`, `"Master Prompt"`, local refs, `.gitignore`, vendor SHA-384 hashes, and `README.md` relative images/links (`img.shields.io` allowed for badges).
- `screenshots_test.js`: Headless screenshot tool (`tools/capture_screenshots.js`) args, browser lookup, and clean allowlisted staging.
- `serve_test.js`: Dev server (`tools/serve.js`) never serves `config.js` or its Windows name aliases.
- `settings_test.js`: Settings priority, Remember/Forget, malformed `localStorage`, and localhost errors.
- `terrain_test.js`: Deterministic terrain SVG, slope, and center-band clearance.
- `transitions_test.js`: Directional View Transition type mapping and `pageswap`/`pagereveal`.
- `ui_contract_test.js`: Attribute-driven UI-state contract, View Transitions CSS/HTML checks, and shared editor chrome drift guard.
