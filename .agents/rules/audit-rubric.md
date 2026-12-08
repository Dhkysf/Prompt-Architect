---
trigger: manual
description: Manual read-only security, correctness, accessibility, and release-readiness audit rubric and AUDIT.md report format.
---

# Audit Rubric

## Rules
- **Read-only:** Do not edit application code during an audit.
- **Output:** Write findings to `AUDIT.md` at the repo root (`AUDIT.md` is git-ignored; never commit it).
- **Evidence:** Label every finding `Verified` (reproduced or directly observed in code/command output) or `Suspected` (needs live/runtime confirmation).
- **Model IDs:** Verify model IDs against official provider docs, never from memory.

## Audit areas
1. **Secrets & key handling:** `config.js` git-ignored, no keys in tracked files or git history, header rules, `net.js` redaction, `tools/serve.js` blocking `config.js` and Windows aliases.
2. **Desktop (Tauri v2):** `http.rs` URL/proxy/redirect/size/header/error hygiene, `secrets.rs` validation and keyring races, `capabilities/default.json` opener scope, `tauri.conf.json` CSP, `stage_desktop.js` strict allowlist, `THIRD-PARTY-LICENSES.txt`.
3. **Web frontend:** `data-action` allowlist, zero `innerHTML`, `parse.js` edge cases, `providers.js` error/refusal/length handling, `copyText` fallback, `history.js` XSS safety.
4. **Accessibility & contrast:** WCAG AA (`contrast_test.js`), `<button type=...>`, labels, keyboard scroll on preview, `aria-hidden` on decorative SVGs.
5. **Docs & tests:** `vendor/README.md` SHA-384 hashes, `AGENTS.md` / `README.md` drift, test gaps.

## `AUDIT.md` format
1. `## 1. What this repo does`
2. `## 2. Assumed load`
3. `## 3. Main flow map (web and desktop)`
4. `## 4. Release blockers` (if any)
5. `## 5. Findings` grouped into `### Must fix`, `### Should fix`, `### Nice to have` — each with `Where`, `Effort` (`S`/`M`/`L`), `Status` (`Verified`/`Suspected`), `What this is`, `Problem`, `Fix`.
6. `## 6. Checked and fine`
7. `## 7. Commands run and their results` (table)
