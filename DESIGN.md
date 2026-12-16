---
version: "alpha"
name: "Prompt Architect"
description: "Dark cinematic design system with a shared obsidian shell and per-page model accent identities (Claude terracotta, Gemini blue, GPT-5.1 green)."

colors:
  primary: "#a79cf8"
  bg: "#060608"
  surface: "#111116"
  surface-2: "#181820"
  text: "#f5f5f7"
  muted: "#9293a0"
  headline-muted: "#9e9a95"
  border: "rgba(255, 255, 255, 0.08)"
  border-strong: "rgba(255, 255, 255, 0.14)"
  glass-nav: "rgba(14, 14, 19, 0.72)"
  glass-card: "rgba(17, 17, 22, 0.78)"
  glass-card-focus: "rgba(24, 24, 32, 0.90)"
  glass-inset: "rgba(9, 9, 13, 0.78)"
  glass-panel: "rgba(17, 17, 22, 0.98)"
  tone-success-bg: "rgba(6, 44, 31, 0.78)"
  tone-success-border: "rgba(16, 185, 129, 0.45)"
  tone-success-text: "#a7f3d0"
  tone-warning-bg: "rgba(54, 35, 8, 0.78)"
  tone-warning-border: "rgba(245, 158, 11, 0.45)"
  tone-warning-text: "#fde68a"
  tone-error-bg: "rgba(58, 14, 18, 0.78)"
  tone-error-border: "rgba(239, 68, 68, 0.45)"
  tone-error-text: "#fecaca"

  claude-accent: "#d97757"
  claude-accent-text: "#e59073"
  claude-orb-hi: "#fde4d8"
  claude-orb-mid: "#e68666"
  claude-orb-lo: "#9c4023"
  claude-sec-role: "#3b82f6"
  claude-sec-role-text: "#60a5fa"
  claude-sec-task: "#d97757"
  claude-sec-task-text: "#e59073"
  claude-sec-context: "#14b8a6"
  claude-sec-context-text: "#14b8a6"
  claude-sec-reasoning: "#ea580c"
  claude-sec-reasoning-text: "#f97316"
  claude-sec-stop: "#db2777"
  claude-sec-stop-text: "#f472b6"
  claude-sec-output: "#9333ea"
  claude-sec-output-text: "#c084fc"

  gemini-accent: "#4285f4"
  gemini-accent-text: "#669df6"
  gemini-orb-hi: "#dbeafe"
  gemini-orb-mid: "#5b96f7"
  gemini-orb-lo: "#1d4ed8"
  gemini-sec-role: "#4285f4"
  gemini-sec-role-text: "#669df6"
  gemini-sec-constraints: "#9b72cb"
  gemini-sec-constraints-text: "#a982d6"
  gemini-sec-output: "#d96570"
  gemini-sec-output-text: "#e07781"
  gemini-sec-context: "#34a853"
  gemini-sec-context-text: "#34a853"
  gemini-sec-task: "#fbbc04"
  gemini-sec-task-text: "#fbbc04"
  gemini-sec-final: "#4fd1c5"
  gemini-sec-final-text: "#4fd1c5"

  gpt-accent: "#10a37f"
  gpt-accent-text: "#2dd4a8"
  gpt-orb-hi: "#ccfbf1"
  gpt-orb-mid: "#2dd4a8"
  gpt-orb-lo: "#0a6b53"
  gpt-sec-role: "#5b8def"
  gpt-sec-role-text: "#5b8def"
  gpt-sec-objective: "#e04f3e"
  gpt-sec-objective-text: "#f26c5c"
  gpt-sec-scope: "#16a34a"
  gpt-sec-scope-text: "#16a34a"
  gpt-sec-tone: "#f97316"
  gpt-sec-tone-text: "#f97316"
  gpt-sec-structure: "#7c3aed"
  gpt-sec-structure-text: "#a78bfa"
  gpt-sec-tools: "#f472b6"
  gpt-sec-tools-text: "#f472b6"
  gpt-sec-verbosity: "#eab308"
  gpt-sec-verbosity-text: "#eab308"
  gpt-sec-closing: "#22c55e"
  gpt-sec-closing-text: "#22c55e"

typography:
  display:
    fontFamily: "'Newsreader', Georgia, 'Times New Roman', serif"
    fontSize: "84px"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  h1:
    fontFamily: "'Newsreader', Georgia, 'Times New Roman', serif"
    fontSize: "3.3rem"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  h2:
    fontFamily: "'Newsreader', Georgia, 'Times New Roman', serif"
    fontSize: "1.3rem"
    fontWeight: 500
    lineHeight: 1.25
  body:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.88rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.06em"
  label-sm:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 500
  mono:
    fontFamily: "Consolas, 'Cascadia Mono', ui-monospace, monospace"
    fontSize: "0.8rem"
    fontWeight: 400
    lineHeight: 1.6
  mono-sm:
    fontFamily: "Consolas, 'Cascadia Mono', ui-monospace, monospace"
    fontSize: "0.7rem"
    fontWeight: 600
    letterSpacing: "0.06em"

rounded:
  xs: "6px"
  sm: "10px"
  md: "12px"
  lg: "14px"
  xl: "16px"
  2xl: "18px"
  3xl: "20px"
  full: "999px"

spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "14px"
  xl: "16px"
  2xl: "24px"

components:
  nav-pill:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.full}"
  tab:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.full}"
  tab-active:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text}"
    rounded: "{rounded.full}"
  eyebrow:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    rounded: "{rounded.full}"
  idea-card:
    backgroundColor: "{colors.glass-card}"
    textColor: "{colors.text}"
    rounded: "{rounded.3xl}"
  btn-orb:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.full}"
  chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.muted}"
    rounded: "{rounded.full}"
  section-card:
    backgroundColor: "{colors.glass-card}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
  zone:
    backgroundColor: "{colors.glass-inset}"
    textColor: "{colors.muted}"
    rounded: "{rounded.xl}"
  zone-num:
    backgroundColor: "transparent"
    textColor: "{colors.gemini-accent-text}"
    rounded: "{rounded.full}"
  output-panel:
    backgroundColor: "{colors.glass-card}"
    textColor: "{colors.text}"
    rounded: "{rounded.2xl}"
  segmented:
    backgroundColor: "{colors.glass-inset}"
    rounded: "{rounded.full}"
  segment-btn:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.full}"
  segment-btn-active:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text}"
    rounded: "{rounded.full}"
  banner-info:
    backgroundColor: "{colors.glass-card}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
  banner-success:
    backgroundColor: "{colors.tone-success-bg}"
    textColor: "{colors.tone-success-text}"
    rounded: "{rounded.lg}"
  banner-warning:
    backgroundColor: "{colors.tone-warning-bg}"
    textColor: "{colors.tone-warning-text}"
    rounded: "{rounded.lg}"
  banner-error:
    backgroundColor: "{colors.tone-error-bg}"
    textColor: "{colors.tone-error-text}"
    rounded: "{rounded.lg}"
  dropdown-panel:
    backgroundColor: "{colors.glass-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.2xl}"
---

## Overview

Prompt Architect is a zero-build, dark cinematic web and Windows desktop (Tauri v2) application that turns a rough idea into a structured prompt for **Claude**, **Gemini**, or **GPT-5.1**.

- **Single source of truth:** `css/ui.css` defines the shared dark shell and components; `css/themes/{claude,gemini,gpt}.css` define each editor's accent, orb, and section tokens; `css/index.css` styles the landing page; `css/transitions.css` handles cross-document View Transitions.
- **Offline & strict CSP:** Every asset is local (vendored Newsreader variable font and a 11-icon Lucide subset). No build step, no bundler, no external CDNs, and no inline styles.
- **Brand & app icon:** App icon = navbar brand mark (`assets/app-icon.svg` — double diamond in lavender→violet gradient on a dark rounded square; used as the Tauri desktop icon set in `src-tauri/icons/` and the web favicon on all 4 pages).

## Colors

Prompt Architect uses a **two-layer color model**:

1. **One shared obsidian shell:** Deep `#060608` canvas (`--bg`), `#111116` elevated surface (`--surface`), `#181820` secondary surface (`--surface-2`), `#f5f5f7` primary text (`--text`), `#9293a0` muted text (`--muted`), and `#9e9a95` large-headline muted text (`--text-headline-muted`).
2. **Per-page accent identity:** Each page sets `--accent`, `--accent-text`, `--accent-rgb`, and `--orb-{hi,mid,lo}`:
   - **Landing (`index.html`):** Violet `#a79cf8` (`--focus`)
   - **Claude (`claude.html`):** Terracotta `#d97757` (AA text `#e59073`)
   - **Gemini (`gemini.html`):** Blue `#4285f4` (AA text `#669df6`)
   - **GPT-5.1 (`gpt.html`):** Green `#10a37f` (AA text `#2dd4a8`)

### Semantic section colors & `-text` AA variants

Every prompt part has a dedicated color (`--sec-<key>`) used for its glowing 3px left bar (`.pa-section-bar`), focus border, and output legend dot (`.pa-legend-dot`). These per-page section colours are applied per section card via `--sec-<key>` and are intentionally not component-bound (so `orphaned-tokens` linter warnings are expected). Because saturated bar colors (such as Claude's `#3b82f6` or GPT's `#7c3aed`) can fail WCAG AA `4.5:1` contrast when used as small uppercase text on `--glass-card-focus` (`#181820`) or `--surface-2` (`#181820`), every section defines a paired `--sec-<key>-text` token. Always use `--sec-<key>-text` for text and `--sec-<key>` for bars, borders, and dots.

| Page | Accent / Text | Sections (`bar` / `text`) |
| --- | --- | --- |
| **Claude** | `#d97757` / `#e59073` | Role (`#3b82f6`/`#60a5fa`), Task (`#d97757`/`#e59073`), Context (`#14b8a6`), Reasoning (`#ea580c`/`#f97316`), Stop (`#db2777`/`#f472b6`), Output (`#9333ea`/`#c084fc`) |
| **Gemini** | `#4285f4` / `#669df6` | Role (`#4285f4`/`#669df6`), Constraints (`#9b72cb`/`#a982d6`), Output (`#d96570`/`#e07781`), Context (`#34a853`), Task (`#fbbc04`), Final (`#4fd1c5`) |
| **GPT-5.1** | `#10a37f` / `#2dd4a8` | Role (`#5b8def`), Objective (`#e04f3e`/`#f26c5c`), Scope (`#16a34a`), Tone (`#f97316`), Structure (`#7c3aed`/`#a78bfa`), Tools (`#f472b6`), Verbosity (`#eab308`), Closing (`#22c55e`) |

## Typography

- **Display & Headings (`--font-serif`):** Vendored `'Newsreader'` variable font (`vendor/fonts/newsreader-latin-opsz-normal.woff2`, weights `200–800`, `font-display: swap`), falling back to `Georgia, 'Times New Roman', serif`.
  - **Two-tone hero titles:** Editor pages render `.pa-hero-title__muted` (`#9e9a95`) followed by `.pa-hero-title__bright` (`#f5f5f7`) using `h1.fontSize` `3.3rem` (fluid: `clamp(2rem, 4.2vw, 3.3rem)` in `css/ui.css`). `index.html` reverses the emphasis (`#f5f5f7` top line, `#9e9a95` second line) using `display.fontSize` `84px` (fluid: `clamp(38px, 6.2vw, 84px)` in `css/index.css`).
  - **Column headings:** `.pa-col-title` uses Newsreader `1.3rem` (`500`).
- **UI & Body (`--font-sans`):** `'Segoe UI', system-ui, sans-serif` at `0.95rem` (`.pa-idea-textarea`), `0.88rem` (`.pa-section-textarea`), `0.75rem` uppercase `700` tracking `0.06em` (`.pa-section-label`), and `0.72rem` (`.pa-section-hint`, `.pa-badge`, `.pa-legend`).
- **Code & Output (`--font-mono`):** `Consolas, 'Cascadia Mono', ui-monospace, monospace` at `0.8rem` (`line-height: 1.6`) for `.pa-output-pre`, `0.74rem` for `.pa-char-count`, `0.72rem` for `.pa-section-tag` (`<role>`, `<constraints>`, etc.) and `.history-item__time`, and `0.7rem` uppercase for `.pa-zone-title`.

## Layout

- **Max widths:** `.pa-nav` `1200px`, `.pa-main` `1180px`, `.pa-idea-card` `820px`.
- **Two-column editor workspace (`.pa-workspace`):** CSS Grid `minmax(0, 7fr) minmax(0, 5fr)` with `24px` gap and `align-items: start`.
  - **Left column (`.pa-sections-stack`):** `12px` vertical gap between section cards (or `.pa-zone` containers on Gemini).
  - **Right column (`.pa-output-col`):** Sticky (`position: sticky; top: 84px`), `12px` gap between `.pa-output-panel` and `.pa-tip-card`.
- **Viewport targets:**
  - `1366×900`: Primary desktop layout (7/5 two-column).
  - `800×600`: Minimum desktop window (`src-tauri/tauri.conf.json` `minWidth: 800, minHeight: 600`); stacks to 1 column below `1024px`.
  - `390px`: Mobile portrait target; navbar wraps tabs to row 2, hides `.pa-section-hint`, and collapses `.pa-form-grid` to 1 column.

## Elevation & Depth

- **Ambient canvas:** `.pa-page::before` casts a centered top radial glow (`rgba(var(--accent-rgb), 0.16)`), and `.pa-page::after` overlays a radial-masked `36px` subtle grid (`rgba(255, 255, 255, 0.03)`).
- **Translucent glass:**
  - `.pa-nav`: `--glass-nav` (`rgba(14, 14, 19, 0.72)`) + `blur(16px)` + `0 12px 40px rgba(0,0,0,0.55)` + bottom accent hairline (`::before`) and bloom (`::after`).
  - `.pa-idea-card` & `.pa-output-panel`: `--glass-card` (`rgba(17, 17, 22, 0.78)`) + `blur(14px)`.
  - `.pa-idea-textarea`, `.pa-output-scroll`, `.pa-segmented`, `.pa-input`, `.pa-select`: `--glass-inset` (`rgba(9, 9, 13, 0.78)`).
- **Focus elevation:** `.pa-section-card:focus-within` shifts to `--glass-card-focus` (`rgba(24, 24, 32, 0.90)`); `:has(textarea:focus-visible)` adds a `1px` inset `--sec-color` ring.
- **Opaque dropdown overlays:** `.pa-dropdown-panel` uses `--glass-panel` (`rgba(17, 17, 22, 0.98)`) + `blur(20px)` + deep shadow (`0 28px 70px rgba(0, 0, 0, 0.88)`) so API settings and History stay legible over cards.
- **Glowing orb:** `.pa-orb` layers a radial highlight (`--orb-hi` → `--orb-mid` → `--orb-lo` → `#09090d`) with an outer `rgba(var(--accent-rgb), 0.65)` glow and gentle `4.5s` breathing animation.

## Shapes

- **Full pills (`999px`):** `.pa-tab`, `.pa-nav-pill`, `.pa-eyebrow`, `.pa-chip`, `.pa-btn-orb`, `.pa-btn-pill`, `.pa-btn-ghost`, `.pa-badge`, `.pa-segmented`, `.pa-segment-btn`, `.pa-section-bar`.
- **Circles (`50%`):** `.pa-orb` (`30px`, `.pa-orb--sm` `24px`), `.pa-zone-num` (`18px`), `.pa-key-dot` (`7px`), `.pa-eyebrow-dot` (`7px`), `.pa-legend-dot` (`7px`).
- **Containers:** `20px` (`.pa-nav`, `.pa-idea-card`), `18px` (`.pa-output-panel`, `.pa-dropdown-panel`), `16px` (`.pa-zone`), `14px` (`.pa-section-card`, `.pa-status`, `.pa-tip-card`), `12px` (`.pa-idea-textarea`), `10px` (`.pa-input`, `.pa-select`), `8px` (`.history-item__btn`), `6px` (`.pa-status__close`).

## Components

- **Floating navbar (`.pa-header`, `.pa-nav`):** Sticky top pill with `.pa-brand` + `.pa-brand-mark`, centered `.pa-tabs` (`.pa-tab`, inactive border: transparent; active `[aria-current="page"]` with `::before` accent border/glow and border: {colors.border-strong}), and `.pa-nav-actions` containing `<details>` `.pa-nav-pill` triggers (border: {colors.border-strong}) with `.pa-key-dot` (`[data-has-key="true"]` turns `#22c55e`).
- **Dropdown panels (`.pa-dropdown-panel`):** Border: {colors.border-strong}; `.pa-dropdown-head` + `.pa-dropdown-meta`, `.pa-form-grid` (3-column API form with `.pa-field--span2`, `.pa-label`, `.pa-input`, `.pa-select`, `.pa-input-wrap`, `.pa-input--with-eye`, `.pa-eye-btn`, `.pa-panel-footer`, `.pa-panel-actions`, `.pa-checkbox-label`), and History list (`.history-list`, `.history-item`, `.history-item__time`, `.history-item__title`, `.history-item__btn`).
- **Hero & eyebrow (`.pa-hero`):** Centered `.pa-eyebrow` (border: {colors.border-strong}) with `.pa-eyebrow-dot`, followed by `.pa-hero-title` (`.pa-hero-title__muted` + `.pa-hero-title__bright`).
- **Idea card & chips (`.pa-idea-card`):** Border: {colors.border}; `.pa-idea-label`, `.pa-idea-textarea`, `.pa-idea-footer` two-column grid (`minmax(0, 1fr) auto`) with `.pa-chips` (`.pa-chips-label`, `.pa-chip` with border: {colors.border}) wrapping on the left and `.pa-btn-orb` bottom-aligned (`align-self: end`) on the right.
- **Buttons:** Primary `.pa-btn-orb` (pill with `.pa-orb` or `.pa-orb--sm`, border: {colors.border-strong}), secondary `.pa-btn-pill`, subtle `.pa-btn-ghost`.
- **Section cards & Gemini zones:** `.pa-sections-stack` holds `.pa-section-card[data-section="..."]` (border: {colors.border}; `.pa-section-bar`, `.pa-section-body`, `.pa-section-head`, `.pa-section-label`, optional `.pa-section-tag`, `.pa-section-hint`, `.pa-section-textarea`). Gemini groups cards inside 3 dashed `.pa-zone` containers (border: {colors.border-strong}), each with `.pa-zone-title` and an `18px` circular `.pa-zone-num` badge (border: {colors.gemini-accent}).
- **Output panel (`.pa-output-col`, `.pa-output-panel`):** Border: {colors.border}; `.pa-output-bar` with `.pa-segmented` (border: {colors.border}, `.pa-segment-btn[aria-pressed="true|false"]`) and `.pa-char-count`; `.pa-output-scroll` (`max-height: 520px`) wrapping `.pa-output-pre[data-empty="true|false"]`; `.pa-output-actions` (Copy `.pa-btn-orb` + Download `.pa-btn-pill`); `.pa-legend` (`.pa-legend-item`, `.pa-legend-dot`); plus optional `.pa-tip-card` below.
- **Status banners (`.pa-status`):** `.pa-status__body` + `.pa-status__close`, styled by `data-tone="info|success|warning|error"` (borders — info: {colors.border-strong}, success: {colors.tone-success-border}, warning: {colors.tone-warning-border}, error: {colors.tone-error-border}).
- **Landing page (`css/index.css`):** `.nav-shell`, `.pill-cta`, `.orb`, `.anatomy-grid`, `.anatomy-card`, `.fp-bar`, and `.hero-terrain`.

## Do's and Don'ts

- **Do not** use inline `<style>`, `style=` attributes, `element.style`, `on*=` handlers, or `innerHTML`/`outerHTML`/`insertAdjacentHTML` (enforced by `tests/unit/repo_check_test.js` and Tauri CSP `style-src 'self'`).
- **Do not** add CDN scripts/CSS or Google Fonts; use vendored Newsreader and `vendor/lucide-icons-1.79.0.js` only.
- **Do not** use official third-party brand logos; use Lucide icons only.
- **Do not** use circled-digit Unicode glyphs (`U+2460`–`U+2473`); use `.pa-zone-num` with a `.visually-hidden` `Zone N:` prefix.
- **Do** drive all dynamic UI state via attributes (`data-tone`, `data-empty`, `data-loading`, `aria-pressed`, `aria-current="page"`, `data-has-key`, `hidden`) and `data-action` delegation.
- **Do** keep all text, labels, badges, and placeholders `>= 4.5:1` on surface, card, and focus backgrounds (`>= 3:1` for large muted headline), verified by `tests/unit/contrast_test.js`.
- **Do** respect `@media (prefers-reduced-motion: reduce)` (disables `.pa-orb` breathe, `[data-loading="true"]` pulse, `.fp-bar` delays, and View Transitions).
- **View Transitions (`css/transitions.css`):** Keep shared `view-transition-name`s unique per page (`pa-brand`, `pa-nav`, `pa-tab-indicator`, `pa-hero-title`, `pa-link-claude`, `pa-link-gemini`, `pa-link-gpt`) and directional types (`enter`, `home`, `forward`, `backward`).

## Responsive Behavior

| Breakpoint | Behavior |
| --- | --- |
| `1366×900` | Full 7fr/5fr two-column workspace, sticky right output panel, single-row navbar. |
| `<= 1024px` | `.pa-workspace` collapses to 1 column; `.pa-output-col` becomes `position: static`. |
| `800×600` | Minimum Tauri desktop window (`src-tauri/tauri.conf.json`); 1-column workspace, full navbar. |
| `<= 720px` | `.pa-tabs` wraps to row 2 with top border; `.pa-section-hint` hidden; compact nav pills. |
| `<= 640px` | `.pa-idea-footer` stacks to 1 column with full-width `.pa-btn-orb` on its own row; `.pa-form-grid` collapses to 1 column (`.pa-field--span2` resets to `span 1`). |
| `390px` | Mobile portrait target; full-width stacked cards, `flex-wrap` chips and output actions. |

## Agent Prompt Guide

- **Quick color reference:**
  - **Claude:** `#d97757` accent / `#e59073` text (`css/themes/claude.css`)
  - **Gemini:** `#4285f4` accent / `#669df6` text (`css/themes/gemini.css`)
  - **GPT-5.1:** `#10a37f` accent / `#2dd4a8` text (`css/themes/gpt.css`)
  - **Landing:** `#a79cf8` focus/accent (`css/index.css`)
- **Example prompts:**
  1. *"Add a new `.pa-tip-card` below `.pa-output-panel` in `gemini.html` using `css/ui.css` tokens, no inline styles, and explicit `type="button"` on any buttons."*
  2. *"Add a 4th anatomy page following `.agents/skills/add-anatomy-page/SKILL.md`: create `<page>.html`, `css/themes/<page>.css`, `js/pages/<page>.js`, update `DESIGN.md` with its accent/orb/section tokens, and run `node tests/run_all.js`."*
  3. *"Add a new field to `.pa-form-grid` in the API settings `.pa-dropdown-panel` across all 3 editor HTML files, using `.pa-label` and `.pa-input` with `>= 4.5:1` contrast."*
