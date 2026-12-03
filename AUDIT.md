# Repository Audit

## What this repo does

**Prompt Architect** is a static, zero-build web app with two HTML pages ([claude_master_prompt_architect.html](claude_master_prompt_architect.html) and [gemini_master_prompt_architect.html](gemini_master_prompt_architect.html)) sharing one JS engine ([js/common.js](js/common.js)). You enter a short prompt idea, it calls Gemini, OpenRouter, or a custom OpenAI-compatible gateway (such as local 9router) to generate a 6-part structured prompt, and lets you edit, format, and copy the result.

**Assumed load:** One person, personal use, opened locally via `file://` on Windows (and possibly hosted on GitHub Pages later). Everything below is judged against that single-user, zero-build setup.

### Main flow map

CodeGraph is not initialized in this repo (no `.codegraph/` directory exists), so this map and all caller checks come from reading every tracked file and running symbol greps:

`config.js` (`window.PA_CONFIG`) → [js/common.js](js/common.js) (`window.PA`) → [js/claude.js](js/claude.js) / [js/gemini.js](js/gemini.js) (`initIcons`, `DOMContentLoaded` → `PA.initApiSettings` + `loadExampleData`) → **API settings panel** (`uiState` + `localStorage` key `pa_api_settings_v1` + `getConfig`) → **Architect click / `Ctrl+Enter`** (`architectPrompt` → `PA.generateStructuredPrompt` → `getActiveSettings`) → **Provider call** (`callGemini` or `callOpenAICompat` → `fetchWithRetry`) → **JSON parse** (`JSON.parse` in Gemini, `parseJsonResponse` in OpenAI-compat) → **Fields** (`fields.*.value`) → **Compiled prompt** (`updateCombinedPrompt` → `#compiledOutput`) → **Copy** (`copyMasterPrompt` → `PA.copyText` → Clipboard API or `#clipboardFallback`).

### Checked and fine (skipped as findings)

- **No XSS / `innerHTML`:** Zero uses of `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` in any tracked file. All model output and user input go into `.value` or `.textContent`.
- **Key transport & repo hygiene:** Gemini sends keys in `x-goog-api-key` and OpenRouter/custom uses `Authorization: Bearer` (never in a URL). Secret scan on tracked files found 0 keys. `config.js` is ignored by [.gitignore](.gitignore#L1) and absent from `git ls-files`.
- **Missing or old `config.js`:** Verified in Node `vm` — when `window.PA_CONFIG` is undefined or omits newer `custom*` fields, `getConfig()` merges cleanly with `DEFAULT_CONFIG`.

---

## Must fix

### 1. Model JSON parsing breaks on Gemini thinking/fenced output and silently wipes fields on bad JSON
- **Where:** [js/common.js:L304-324](js/common.js#L304-L324), [js/common.js:L360-365](js/common.js#L360-L365), [js/claude.js:L171-182](js/claude.js#L171-L182), [js/gemini.js:L184-195](js/gemini.js#L184-L195) | **Effort:** S
- **What this is:** Turns raw model text into a 6-field JS object and writes it into the editor textareas.
- **Problem:** Verified in Node `vm`:
  1. `callGemini()` only reads `parts?.[0]?.text` and calls raw `JSON.parse()` instead of `parseJsonResponse()`. If a Gemini 2.5/3 thinking model puts a thought block (`thought: true`) at `parts[0]` or wraps output in ```` ```json ````, it crashes with a raw `SyntaxError`.
  2. `parseJsonResponse()` accepts any valid JSON value, including `null`, `[]`, or `{}`. On `null`, `if (!structured) return;` silently stops with no error message. On `[]` or `{}`, both pages overwrite all 6 edited fields with `""` and show a green `"Master prompt architected..."` success banner.
- **Fix:** In `callGemini()`, collect non-thought text parts (`parts.filter(p => !p.thought && p.text).map(p => p.text).join("")`) and pass them to `parseJsonResponse()`. In `parseJsonResponse()`, verify the parsed value is a plain object (`parsed && typeof parsed === 'object' && !Array.isArray(parsed)`) and verify at least one expected field is a non-empty string before returning; coerce non-string field values safely or throw a clear error before touching the textareas.
- **If we skip it:** One malformed or thinking-prefixed response either crashes cryptically or erases the prompt you were editing while claiming success.

```text
/ponytail
Task: Make Gemini and OpenAI-compatible JSON parsing consistent and reject non-object or empty structured responses before overwriting editor fields.
Scope: js/common.js (callGemini non-thought parts extraction + route through parseJsonResponse; validate plain object with expected fields), js/claude.js, js/gemini.js (handle non-string values safely).
Verify: Run node --check on all js/ files and test parseJsonResponse/callGemini with fenced JSON, thought:true parts[0], "null", "[]", and "{}" in Node vm.
```

---

### 2. Pressing `Ctrl+Enter` / `Cmd+Enter` twice fires duplicate parallel API requests
- **Where:** [js/claude.js:L137-192](js/claude.js#L137-L192), [js/claude.js:L195-200](js/claude.js#L195-L200), [js/gemini.js:L145-205](js/gemini.js#L145-L205), [js/gemini.js:L208-213](js/gemini.js#L208-L213) | **Effort:** S
- **What this is:** Keyboard shortcut to trigger `architectPrompt()` from the idea textarea.
- **Problem:** `architectPrompt()` sets `generateBtn.disabled = true`, which blocks extra mouse clicks, but never checks `if (generateBtn.disabled) return;` at the top. Hitting `Ctrl+Enter` twice while a request is in flight sends two parallel paid/rate-limited API requests; the first `finally` block re-enables the button while the second request is still running, and whichever response finishes last silently overwrites the fields.
- **Fix:** Add `if (generateBtn.disabled) return;` as the first line of `architectPrompt()` in both scripts (or in the shared handler if merged).
- **If we skip it:** Accidental double `Ctrl+Enter` burns double quota (and triggers 429 rate limits on Gemini's free tier) and causes flickering/overwritten results.

```text
/ponytail
Task: Prevent duplicate in-flight generation requests when pressing Ctrl+Enter / Cmd+Enter repeatedly.
Scope: js/claude.js and js/gemini.js (guard architectPrompt when generateBtn.disabled is true).
Verify: Run node --check js/common.js js/claude.js js/gemini.js and confirm calling architectPrompt() twice concurrently only invokes PA.generateStructuredPrompt once.
```

---

### 3. Unpinned Tailwind CDN and missing SRI hashes expose API keys in `window.PA_CONFIG` and `localStorage`
- **Where:** [claude_master_prompt_architect.html:L8, L14](claude_master_prompt_architect.html#L8-L14), [gemini_master_prompt_architect.html:L8, L14](gemini_master_prompt_architect.html#L8-L14), [js/common.js:L48-54](js/common.js#L48-L54) | **Effort:** S (pin + SRI + docs note) / M (local CSS)
- **What this is:** Third-party scripts loaded from external CDNs on every page load, plus browser storage of API keys.
- **Problem:** Both pages load `https://cdn.tailwindcss.com` with **no version pin** and **no SRI** (*Subresource Integrity* — a cryptographic hash that makes the browser refuse a script if the CDN file was tampered with). `lucide@1.79.0` is pinned, but also lacks `integrity` and `crossorigin="anonymous"`. Both scripts execute with full access to `window.PA_CONFIG`, the password input, and plaintext keys in `localStorage` (`pa_api_settings_v1`). Also, if you host this on GitHub Pages (`<user>.github.io/Prompt-Architect`), every other repo on `<user>.github.io` shares the same `localStorage` origin and can read `pa_api_settings_v1`.
- **Fix:** Pin Tailwind Play CDN to a fixed version (or replace with a small committed CSS file — see Finding #9), add `integrity="sha384-..."` and `crossorigin="anonymous"` to the pinned `lucide@1.79.0` script tag in both HTML files, and note the GitHub Pages shared-origin `localStorage` caveat in [README.md](README.md).
- **If we skip it:** A compromised CDN package can silently exfiltrate your Gemini/OpenRouter API keys, and any other script on your `<user>.github.io` domain can read saved keys.

```text
/ponytail
Task: Pin the Tailwind CDN version, add Subresource Integrity (integrity + crossorigin="anonymous") to external scripts where supported, and document GitHub Pages localStorage sharing.
Scope: claude_master_prompt_architect.html, gemini_master_prompt_architect.html, README.md, AGENTS.md.
Verify: Confirm both HTML files have versioned script URLs, SRI hash on lucide@1.79.0 matching the downloaded UMD file, and load both pages via file:// with zero console or integrity errors.
```

---

### 4. Missing form labels, silent status banner, unlabeled close button, and hidden keyboard focus trap
- **Where:** [claude_master_prompt_architect.html:L208-216, L240-361, L430](claude_master_prompt_architect.html#L208-L216), [gemini_master_prompt_architect.html:L219-227, L259-398, L474](gemini_master_prompt_architect.html#L219-L227) | **Effort:** S
- **What this is:** Form markup, status toast banner, and hidden clipboard helper on both pages.
- **Problem:**
  1. All 6 prompt section headings on each page (`1. Role` ... `6. Output` and `Role` ... `Final Instruction`) are plain `<span>` elements instead of `<label for="field-...">`, so screen readers announce 6 unlabeled text boxes and clicking a heading does not focus its textarea.
  2. `#statusBanner` has no `role="status" aria-live="polite"` (*ARIA live region* — tells screen readers to announce text changes automatically), so errors and copy confirmations are never spoken.
  3. The status dismiss button (`<button onclick="hideStatus()">`) only contains an icon with no `aria-label` or `type="button"`.
  4. `<textarea id="clipboardFallback" class="sr-only" aria-hidden="true">` lacks `tabindex="-1"`, so pressing `Tab` past the last visible control puts keyboard focus into an invisible off-screen box.
- **Fix:** Swap the 6 section heading `<span>` tags to `<label for="field-...">`, add `role="status" aria-live="polite"` to `#statusBanner`, add `type="button" aria-label="Dismiss status message"` to the close button, and add `tabindex="-1"` to `#clipboardFallback` in both HTML files.
- **If we skip it:** Keyboard navigation gets lost at the bottom of the page, clicking section titles does not focus inputs, and assistive tech cannot use the editor or hear API errors.

```text
/ponytail
Task: Fix missing textarea labels, status banner live announcements, dismiss button accessible name, and hidden clipboardFallback keyboard focus trap on both pages.
Scope: claude_master_prompt_architect.html and gemini_master_prompt_architect.html (visual appearance unchanged).
Verify: Inspect both HTML files to confirm every textarea has a matching <label for>, #statusBanner has role="status" aria-live="polite", dismiss button has type="button" and aria-label, and #clipboardFallback has tabindex="-1".
```

---

## Should fix

### 5. `fetchWithRetry` mishandles 429 rate limits, retries 200 OK HTML errors, and does not validate `provider` or `customBaseUrl`
- **Where:** [js/common.js:L67](js/common.js#L67), [js/common.js:L98-112](js/common.js#L98-L112), [js/common.js:L274-302](js/common.js#L274-L302), [js/common.js:L368-413](js/common.js#L368-L413) | **Effort:** S
- **What this is:** Network request/retry loop and provider/URL config handling.
- **Problem:** Verified in Node `vm`:
  1. On `HTTP 429` (common on Gemini free tier), `fetchWithRetry` ignores the `Retry-After` response header and fires 3 retries in 1s + 2s + 4s = 7s, burning quota before a per-minute window resets.
  2. If a wrong Base URL returns `200 OK` HTML (e.g. `http://localhost:20128/dashboard`), `response.json()` throws a `SyntaxError` whose `err.retryable` is `undefined`, so it retries 4 total times (wasting 7s) before failing.
  3. Typing a `customBaseUrl` without `http://` (e.g. `localhost:20128/v1`) resolves relative to `file://`, bypasses `isLocalhostUrl()`, and retries 4 times before failing with `"Failed to fetch"`.
  4. A capitalization typo in `config.js` like `provider: "OpenRouter"` renders a blank Provider `<select>` and silently sends the request to **Gemini** instead of OpenRouter.
- **Fix:** Normalize `provider` to lowercase and fall back to `"gemini"` if not in `PROVIDER_META`; validate `^https?://` on `customBaseUrl` before fetching; wrap `response.json()` errors with `err.retryable = false`; and read `Retry-After` (capped, e.g. ≤ 15s, or fail fast with a clear "rate limited, wait X seconds" message) on 429.
- **If we skip it:** Free-tier 429s waste quota, wrong URLs hang for 7 seconds with cryptic errors, and a one-letter case typo in `config.js` silently hits the wrong provider.

---

### 6. Double-clicking Copy sticks the button on `"Copied!"`, and `file://` fallback truncates prompts over 99,999 chars
- **Where:** [js/common.js:L245-267](js/common.js#L245-L267) | **Effort:** S
- **What this is:** Clipboard copy helper and its 2-second button label confirmation.
- **Problem:** Verified in Node `vm`: clicking **Copy Master Prompt** twice within 2 seconds captures `originalText = "Copied!"` on the second click, so after the timer fires the button stays stuck on `"Copied!"` until reload. Also, on `file://` where `navigator.clipboard` is often blocked, line 250 uses `fallback.setSelectionRange(0, 99999)`, silently cutting off long-context Gemini prompts exceeding 99,999 characters, and leaves the copied text sitting in `#clipboardFallback`.
- **Fix:** Track one module-level `copyTimer` + `copyBtnText.dataset.originalText` so repeated clicks reset the timer cleanly; change `99999` to `text.length` and clear `fallback.value = ""` after `execCommand('copy')`.
- **If we skip it:** Rapid copy clicks freeze the button label, and long context prompts pasted into the Gemini page silently copy truncated text.

---

### 7. Zero automated tests for risky parsing, settings precedence, and retry logic
- **Where:** [js/common.js](js/common.js) | **Effort:** S
- **What this is:** Core logic with branches, regexes, and error paths (`parseJsonResponse`, `getActiveSettings`, `isLocalhostUrl`, `fetchWithRetry`).
- **Problem:** Only `node --check` (syntax) runs today. None of the bugs in Findings #1, #5, or #6 would be caught by any check if reintroduced.
- **Fix:** Add one small ~60-line test file (e.g. `test.js`) run with plain `node test.js` using Node's built-in `assert` and `vm` (zero npm packages, zero build step, keeps classic `<script src>` untouched). Have it load `js/common.js` in a tiny `vm` context with mocked `localStorage`/`fetch` and assert: (1) `parseJsonResponse` on plain, fenced, prose-wrapped, malformed, `null`, and `[]` inputs; (2) settings precedence `UI > localStorage > config.js > defaults` including missing/old `config.js`; (3) `isLocalhostUrl` edge cases; and (4) `fetchWithRetry` retrying 500/429 while failing fast on 400 and localhost `TypeError`.
- **If we skip it:** Every future edit to `js/common.js` risks silently breaking one of the 3 providers or settings priority.

---

### 8. ~140 lines of duplicated controller code across `js/claude.js` and `js/gemini.js`
- **Where:** [js/claude.js:L1-200](js/claude.js#L1-L200), [js/gemini.js:L1-213](js/gemini.js#L1-L213) | **Effort:** M
- **What this is:** Both page scripts duplicate DOM lookups, `DOMContentLoaded` setup, `loadExampleData`, `setQuickIdea`, `clearAllFields`, `setFormatMode`, `updateCombinedPrompt`, `copyMasterPrompt`, `architectPrompt`, and `Ctrl+Enter` binding.
- **Problem:** Roughly 70% of each file is a near-exact copy. Every bug fix (like Finding #1, #2, or #13) has to be applied twice, and drift has already crept in (for example, `cursor-pointer` exists in `gemini.js:L80-84` but not `claude.js:L80-84`).
- **Fix:** Add a single `PA.initPage(pageConfig)` helper in [js/common.js](js/common.js) and reduce [js/claude.js](js/claude.js) and [js/gemini.js](js/gemini.js) to ~60-line data configs (theme, fields, example, formatters, system prompt). Net reduction: ~130 lines deleted.
- **If we skip it:** The two pages will keep drifting apart whenever a bug is fixed or a feature is added.

---

### 9. Runtime Tailwind Play CDN breaks offline use (including local 9router) and slows every page load
- **Where:** [claude_master_prompt_architect.html:L8, L15-44](claude_master_prompt_architect.html#L8-L44), [gemini_master_prompt_architect.html:L8, L15-43](gemini_master_prompt_architect.html#L8-L43) | **Effort:** M
- **What this is:** Both pages download Tailwind's full JIT (*Just-In-Time* — compiles CSS inside the browser) runtime script on every load and configure it inline via `tailwind.config = ...`.
- **Problem:** When offline (or if `cdn.tailwindcss.com` is blocked), `tailwind.config = ...` throws an uncaught `ReferenceError: tailwind is not defined`, and every Tailwind utility class stops working—including `.hidden` and `.sr-only`. As a result, `#statusBanner`, `#pa-base-url-wrap`, and `#clipboardFallback` all appear visibly broken on screen, and all Lucide `<i data-lucide>` icons disappear—so even local 9router (`http://localhost:20128/v1`) cannot be used cleanly without internet. Online, it also causes a brief unstyled flash while Tailwind compiles CSS in JS on every page open.
- **Fix:** At minimum, guard `if (window.tailwind) { tailwind.config = ... }` and add `.hidden { display: none; }` + `.sr-only { ... }` inside the inline `<style>` block (effort S). Better (effort M): replace Tailwind Play CDN with one small committed `styles.css` (plus inline SVGs for the ~8 icons used), making the app instant, 100% offline-capable for local 9router, and removing the CDN supply-chain risk from Finding #3.
- **If we skip it:** Opening the local `file://` app without internet produces a broken layout with hidden textareas exposed, even when targeting a local model gateway.

---

### 10. Documentation and `.gitignore` drift from the actual code
- **Where:** [AGENTS.md:L14, L48, L75](AGENTS.md#L14-L75), [README.md:L25, L33, L51-64](README.md#L25-L64), [.gitignore:L1-10](.gitignore#L1-L10) | **Effort:** S
- **What this is:** Project docs and git ignore rules that guide both the owner and AI agents.
- **Problem:** Five concrete mismatches:
  1. [AGENTS.md:L14](AGENTS.md#L14) lists only Gemini and OpenRouter, omitting the `custom` (OpenAI-compatible / 9router) provider already in code.
  2. [AGENTS.md:L48](AGENTS.md#L48) claims CDN versions are pinned, while `https://cdn.tailwindcss.com` is unpinned.
  3. [README.md](README.md) never lists the `customBaseUrl`, `customApiKey`, and `customModel` `config.js` fields (violating [AGENTS.md:L139](AGENTS.md#L139)), and its layout tree ([README.md:L53-64](README.md#L53-L64)) omits `AGENTS.md`.
  4. [README.md:L33](README.md#L33) says **Forget key** clears saved keys from `localStorage`, whereas [js/common.js:L180-189](js/common.js#L180-L189) clears **all** saved settings (provider, model, base URL, keys) plus in-memory keys.
  5. [.gitignore](.gitignore) does not include `.codegraph/` despite [AGENTS.md:L75](AGENTS.md#L75) warning never to commit it if created.
- **Fix:** Update those lines in `AGENTS.md`, `README.md`, and add `.codegraph/` to `.gitignore`.
- **If we skip it:** Future AI sessions and the owner will follow outdated rules or accidentally commit `.codegraph/` if indexing is enabled later.

---

## Could fix

### 11. Low color contrast on Claude labels/buttons and missing `aria-pressed` / `cursor-pointer` parity
- **Where:** [claude_master_prompt_architect.html:L198, L240-355, L372-377](claude_master_prompt_architect.html#L198), [gemini_master_prompt_architect.html:L209, L416-421](gemini_master_prompt_architect.html#L209), [js/claude.js:L74-87](js/claude.js#L74-L87), [js/gemini.js:L74-87](js/gemini.js#L74-L87) | **Effort:** S
- **What this is:** Visual readability of small colored labels/buttons and toggle state semantics.
- **Problem:** Calculated exact WCAG 2.1 contrast ratios (AA requires `4.5:1` for normal/small text): Claude's `6. Output` (`#9333ea` on `#262521`) is `2.85:1`, `5. Stop Conditions` (`#db2777`) is `3.34:1`, and white text on the Claude CTA button (`#d97757`) is `3.12:1` (Gemini gradient button is `3.47–3.56:1`). Also, the format toggle buttons lack `aria-pressed="true"/"false"`, and Claude's header/chip/format/dismiss buttons omit `cursor-pointer` while Gemini's include it.
- **Fix:** Lighten the purple/pink label text hues slightly (e.g. `#c084fc` / `#f472b6`) while keeping the dark surface, use dark text or slightly deeper fill on the primary buttons if acceptable, set `aria-pressed` in `setFormatMode()`, and add `cursor-pointer` to Claude's buttons.
- **If we skip it:** Section labels 5 and 6 remain dim on lower-brightness screens, and screen readers cannot tell which output format is selected.

---

### 12. Silent `localStorage` write failures and stale cross-tab key fallback
- **Where:** [js/common.js:L48-54, L70-79](js/common.js#L48-L54) | **Effort:** S
- **What this is:** Saving settings when "Remember on this browser" is toggled and resolving the active key.
- **Problem:** `writeSavedSettings()` swallows storage exceptions silently, so in private windows or strict `file://` browser profiles the checkbox stays checked while nothing is saved. Also, if Tab A saves a key in `localStorage` and Tab B (with "Remember" unchecked) types a key and then clears the input box, `getActiveSettings()` silently falls back to `localStorage` instead of respecting the cleared input.
- **Fix:** Return a boolean from `writeSavedSettings()`; if `false`, uncheck `rememberEl` and show a one-line status warning.
- **If we skip it:** A user in private mode thinks their key was saved until they reopen the tab.

---

### 13. Unused `window.PA` exports and fragile placeholder `startsWith` check in `copyMasterPrompt`
- **Where:** [js/common.js:L451-452](js/common.js#L451-L452), [js/claude.js:L128-133](js/claude.js#L128-L133), [js/gemini.js:L136-141](js/gemini.js#L136-L141) | **Effort:** S
- **What this is:** Public API surface of `window.PA` and empty-state check before copying.
- **Problem:** `window.PA.DEFAULT_CONFIG` and `window.PA.getConfig` have zero external callers across the whole repo (verified by grep). Separately, `copyMasterPrompt()` detects an empty prompt by checking `textToCopy.startsWith("Your architected...")` instead of checking whether any field has text (and [gemini_master_prompt_architect.html:L446](gemini_master_prompt_architect.html#L446) uses a shorter initial placeholder string than [js/gemini.js:L98](js/gemini.js#L98)).
- **Fix:** Check `Object.values(fields).every(el => !el.value.trim())` in `copyMasterPrompt()` (or track `hasPrompt`), and remove unused exports from `window.PA` unless kept intentionally for `test.js` (Finding #7).
- **If we skip it:** Minor dead API surface and a brittle string check if placeholder copy is ever edited.

---

## Improvement ideas

Separate from audit findings. All work offline/on `file://` and GitHub Pages with zero backend, framework, or build step:

1. **Add `index.html` landing page + top-bar page switcher**
   - **Value:** High | **Effort:** S
   - **Why it's worth it:** GitHub Pages currently returns 404 at the repo root (`/`), and locally you have to go back to Windows Explorer to switch between Claude and Gemini. A tiny `index.html` chooser plus a one-link switcher in each header solves both in ~40 lines.
2. **Recent prompt history (last 10 prompts in `localStorage`)**
   - **Value:** High | **Effort:** M
   - **Why it's worth it:** Right now, clicking **Architect** or **Clear** permanently erases your previous edited prompt with no undo. Storing the last 10 prompts (idea + 6 fields, never API keys) in a separate `localStorage` key lets you restore earlier drafts in one click.
3. **Export compiled prompt as `.md` / `.txt` file**
   - **Value:** Medium | **Effort:** S
   - **Why it's worth it:** A 10-line `Blob` + `<a download>` button next to **Copy** lets you save reusable master prompts directly into project folders instead of pasting into Notepad.
4. **Approximate token counter next to character count**
   - **Value:** Medium | **Effort:** S
   - **Why it's worth it:** Showing `~N tokens` (`Math.ceil(chars / 4)`) beside `charCountLabel` gives an instant rough budget check before pasting into Claude or Gemini, in 1 line of JS with no tokenizer library.
5. **Key visibility toggle (eye icon) + "Test connection" button in API settings**
   - **Value:** Medium | **Effort:** S
   - **Why it's worth it:** Helps a beginner spot an accidental leading/trailing space when pasting a key and confirm 9router / OpenRouter / Gemini is reachable before writing a prompt.

---

## Do these first

1. **Finding #1** (JSON parsing + Gemini thought-part handling + reject `null`/`[]`/`{}` before wiping fields) — prevents data loss and silent failures on the default Gemini 3 Flash model.
2. **Finding #3** (Pin Tailwind CDN + add SRI to Lucide + document GitHub Pages `localStorage` risk) — closes the biggest real security exposure for your API keys.
3. **Finding #7 + #2** (Add plain-Node `test.js` + guard `Ctrl+Enter` double-submit) — eliminates duplicate quota burn and puts a permanent safety net under `js/common.js` before any refactor like Finding #8.

---

**Verdict:** Mostly clean, readable, and safe on secrets/XSS—fix JSON parsing (#1), CDN integrity (#3), duplicate `Ctrl+Enter` (#2), and form accessibility (#4) first, then add a tiny Node test file (#7).

**Lean:** ~`-130` lines possible by merging duplicated page controller logic in `js/claude.js` and `js/gemini.js` (Finding #8); `-2` CDN dependencies possible if replacing Tailwind Play CDN + Lucide with local CSS + inline SVGs (Finding #9).

### Verification & repo state

- `node --check js/common.js js/claude.js js/gemini.js`: passed (exit 0).
- Secret scan across all tracked files (`git ls-files`): 0 matches. `git check-ignore -v config.js`: `.gitignore:1:config.js`.
- Local `<script src>` check: `js/common.js`, `js/claude.js`, `js/gemini.js` all exist.
- Runtime edge cases (#1, #5, #6) verified in-memory via Node `vm`; contrast ratios (#11) verified via Node WCAG luminance calculation.

### Not checked / Not read

- **Not read:** `config.js` (intentionally never opened, per secret rules in [AGENTS.md:L30, L54](AGENTS.md#L30)).
- **Not checked:** Live browser rendering on `file://` (so visual layout, real Lucide icon re-rendering in `showStatus()`, and live provider API calls against Gemini/OpenRouter/9router were not executed); CodeGraph queries could not run because `.codegraph/` is not initialized in this repo.
- **Risk to note:** The unpinned `cdn.tailwindcss.com` script currently runs with access to `window.PA_CONFIG` and `localStorage` whenever you open either HTML file.
