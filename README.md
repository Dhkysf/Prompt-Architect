<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Prompt Architect icon" width="96">
</p>

<h1 align="center">Prompt Architect</h1>

<p align="center">
  Turn a one-line idea into a structured prompt for Claude, Gemini, or GPT-5.1. Bring any AI API key. Windows app + zero-build web version.
</p>

<p align="center">
  <a href="https://github.com/Dhkysf/Prompt-Architect/releases/latest"><img src="https://img.shields.io/github/v/release/Dhkysf/Prompt-Architect?style=flat-square&label=release&color=6366f1" alt="Latest release"></a>
  <a href="https://github.com/Dhkysf/Prompt-Architect/releases"><img src="https://img.shields.io/github/downloads/Dhkysf/Prompt-Architect/total?style=flat-square&color=10b981" alt="Downloads"></a>
  <a href="#-quick-start"><img src="https://img.shields.io/badge/platform-Windows%20x64-0078D6?style=flat-square" alt="Platform Windows x64"></a>
  <a href="#developer-docs"><img src="https://img.shields.io/badge/built%20with-Tauri%20v2-FFC131?style=flat-square" alt="Built with Tauri v2"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Dhkysf/Prompt-Architect?style=flat-square&color=94a3b8" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://github.com/Dhkysf/Prompt-Architect/releases/latest"><img src="https://img.shields.io/badge/Download_for_Windows-2563eb?style=for-the-badge" alt="Download for Windows"></a>
  <br>
  <a href="#quick-start-web">Use it in the browser</a>
</p>

<p align="center">
  <a href="#-features">Features</a> ·
  <a href="#-three-anatomies">Anatomies</a> ·
  <a href="#-quick-start">Quick start</a> ·
  <a href="#-supported-providers">Providers</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#security">Security</a> ·
  <a href="#developer-docs">Developer docs</a>
</p>

![Prompt Architect landing page showing the three prompt anatomies for Claude, Gemini, and GPT-5.1](docs/screenshots/index.png)

## ✨ Features

- **Three anatomies with editable parts:** Build structured prompts for Claude (6 parts), Gemini (3 zones), or GPT-5.1 (8 layers), edit any section directly, and toggle between Clean Text, XML Tags, or Markdown output.
- **Bring any AI API key:** Works with Google Gemini, OpenAI, Anthropic (Claude), OpenRouter, Groq, DeepSeek, Mistral, Together AI, Cerebras, or any OpenAI-compatible `/v1` gateway (such as 9router).
- **Keys stay on your device:** The Windows app stores keys in **Windows Credential Manager**; the web version keeps keys in memory for the current tab or in `localStorage` only if you tick **Remember on this browser**.
- **Zero-build web app or ~2 MB Windows installer:** Double-click `index.html` directly from disk (`file://`) with no Node.js, npm, or build step, or install the standalone Tauri v2 Windows app.
- **Built for daily prompt work:** One-click **Copy**, `.md` file **Download**, automatic last-10 prompt history per page, and a seamless dark UI with cross-page View Transitions.

## 🧠 Three anatomies

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/screenshots/claude.png"><img src="docs/screenshots/claude.png" alt="Claude prompt anatomy editor" width="100%"></a><br>
      <strong>Claude · 6 parts</strong><br>
      <code>claude.html</code> — <code>Role</code>, <code>Task</code>, <code>Context</code>, <code>Reasoning</code>, <code>Stop Conditions</code>, <code>Output</code>. Compiled as Clean Text or XML Tags.
    </td>
    <td width="33%" valign="top">
      <a href="docs/screenshots/gemini.png"><img src="docs/screenshots/gemini.png" alt="Gemini prompt anatomy editor" width="100%"></a><br>
      <strong>Gemini · 3 zones</strong><br>
      <code>gemini.html</code> — <code>Role</code>, <code>Constraints</code>, <code>Output Format</code>, <code>Context</code>, <code>Task</code>, <code>Final Instruction</code>. Compiled as XML Tags or Markdown.
    </td>
    <td width="33%" valign="top">
      <a href="docs/screenshots/gpt.png"><img src="docs/screenshots/gpt.png" alt="GPT-5.1 prompt anatomy editor" width="100%"></a><br>
      <strong>GPT-5.1 · 8 layers</strong><br>
      <code>gpt.html</code> — <code>Role</code>, <code>Primary Objective</code>, <code>Scope</code>, <code>Tone</code>, <code>Structure</code>, <code>Tool Usage</code>, <code>Verbosity &amp; Details</code>, <code>Interaction &amp; Closing</code>. Compiled as Clean Text or Markdown.
    </td>
  </tr>
</table>

## 🚀 Quick start

### Desktop app (Windows)

1. Download `Prompt-Architect_0.3.0_x64-setup.exe` from [GitHub Releases](https://github.com/Dhkysf/Prompt-Architect/releases/latest) and run the installer.
2. Open **API settings**, pick a provider, and paste your API key (tick **Remember** to save in Windows Credential Manager).
3. Pick an anatomy, type your idea, and click **Architect**.

- **Unsigned installer (SmartScreen):** The installer is not code-signed, so Windows Defender SmartScreen will show *"Windows protected your PC"*. Verify the SHA-256 checksum first, then click **More info → Run anyway**.
- **Verify SHA-256:**

  ```powershell
  Get-FileHash .\"Prompt-Architect_0.3.0_x64-setup.exe" -Algorithm SHA256
  ```

  Expected result: compare the printed `Hash` value with the SHA-256 checksum in the GitHub release notes.
- **WebView2:** Preinstalled on Windows 11 and most Windows 10 PCs. If missing, the installer downloads it automatically and needs an internet connection once.
- **Per-user install:** Installs into `%LOCALAPPDATA%\Prompt Architect\` with no administrator rights needed, placing [LICENSE](LICENSE) and [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt) next to `prompt-architect.exe`.

### Quick start (web)

1. Download or clone this repository.
2. Open PowerShell in the project folder and copy `config.example.js` to `config.js`:

   ```powershell
   Copy-Item config.example.js config.js
   ```

   Expected result: a new `config.js` file appears next to `config.example.js` (it is listed in `.gitignore` so git will not track it).

3. Open `config.js` in a text editor and paste your API key (for example, `geminiApiKey: "AIza...your-key..."`), then save.
4. Double-click `index.html` to open it in your browser, then choose Claude, Gemini, or GPT-5.1.

#### Alternative: API settings panel

You can skip `config.js` and enter your key directly in the collapsible **API settings** panel at the top of any page:

- Choose any supported provider (or **OpenAI-compatible (custom)**), paste your API key (use the **Get a key** link under the input), and set the model name.
- Check **Remember on this browser** to save settings in `localStorage` (when unchecked, the key stays in memory only for the current tab).
- Click **Forget key** to clear all saved settings from this browser (provider, models, base URL, keys), clear the keys typed in this tab, and untick **Remember on this browser**. A key in `config.js` still works after that.
- Priority order: **UI input > `localStorage` > `config.js`**.

## 🔌 Supported providers

| Provider | Where to get a key | JSON mode | Notes |
| --- | --- | --- | --- |
| **Google Gemini** | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Native `responseSchema` | Default model `gemini-3-flash-preview` (free tier available with rate limits) |
| **OpenAI** | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | `json_schema` | Strict structured outputs (e.g. `gpt-4o-mini`) |
| **Anthropic (Claude)** | [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) | Tool use (`tool_choice`) | Sends `anthropic-dangerous-direct-browser-access: true` for browser calls |
| **OpenRouter** | [openrouter.ai/keys](https://openrouter.ai/keys) | `json_schema` | Choose a model that supports structured JSON outputs |
| **Groq** | [console.groq.com/keys](https://console.groq.com/keys) | `json_schema` | Fast inference (e.g. `openai/gpt-oss-120b`) |
| **DeepSeek** | [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys) | `json_object` | Appends required keys to system prompt (e.g. `deepseek-chat`) |
| **Mistral** | [console.mistral.ai/api-keys](https://console.mistral.ai/api-keys) | `json_schema` | Strict structured outputs (e.g. `mistral-small-latest`) |
| **Together AI** | [api.together.ai/settings/api-keys](https://api.together.ai/settings/api-keys) | `json_schema` | Strict structured outputs (e.g. `meta-llama/Llama-3.3-70B-Instruct-Turbo`) |
| **Cerebras** | [cloud.cerebras.ai](https://cloud.cerebras.ai) | `json_schema` | Strict structured outputs (e.g. `gpt-oss-120b`) |
| **xAI (Grok)** | [console.x.ai](https://console.x.ai) | `json_schema` | **Desktop app only** (e.g. `grok-4.7`) |
| **Fireworks AI** | [app.fireworks.ai/settings/users/api-keys](https://app.fireworks.ai/settings/users/api-keys) | `json_schema` | **Desktop app only** (e.g. `accounts/fireworks/models/kimi-k2p5`) |
| **OpenAI-compatible (custom)** | Your gateway | `json_schema` | Any `/v1` endpoint such as 9router (`http://localhost:20128/v1`) |

xAI and Fireworks are available as presets in the desktop app only because their APIs do not support browser CORS from `file://`. Web users can still use any CORS-enabled `/v1` gateway via **OpenAI-compatible (custom)**.

## Troubleshooting

- **"Rate limited"**: You hit the provider's request or daily quota limit—wait the suggested seconds (or until the next day on a free tier) before clicking Architect again.
- **"did not return JSON"**: The server returned a web page or error page instead of API JSON—check **Base URL** in **API settings** (OpenAI-compatible gateways usually end with `/v1`).
- **"Cannot reach"**: Check `http://localhost:20128/v1/models` in your browser, verify the port in **Base URL**, and press `F12` → **Console** for the exact browser error.

## Security

- `config.js` is listed in `.gitignore` so your local key is not committed.
- Third-party assets (Lucide icons and Newsreader font) are vendored and pinned in `vendor/`, so no external server can change code running alongside your API keys, and all pages work offline.
- Any key placed in browser-side JavaScript is visible to anyone who can open that page—never deploy a page with your key baked in.
- If you host this on GitHub Pages, each visitor must enter their own key in the **API settings** panel.
- **GitHub Pages caveat:** all project sites under `<user>.github.io` share one browser origin, so an API key saved with **Remember on this browser** (`localStorage`, stored in plain text) can be read by any other page published on that same domain. Only tick **Remember on this browser** on your own PC, or click **Forget key** after use.
- **Prompt history:** the last 10 prompts per page are stored in `localStorage` in this browser only and never include API keys, models, or base URLs (the same GitHub Pages shared-origin caveat applies to saved prompts).
- If you ever commit a key by mistake, revoke/rotate it immediately in your provider dashboard (deleting the commit is not enough).

## Developer docs

<details>
<summary><strong><code>config.js</code> fields</strong></summary>

| Field | Default | Meaning |
| --- | --- | --- |
| `provider` | `"gemini"` | Provider id: `"gemini"`, `"openai"`, `"anthropic"`, `"openrouter"`, `"groq"`, `"deepseek"`, `"mistral"`, `"together"`, `"cerebras"`, `"xai"` (desktop only), `"fireworks"` (desktop only), or `"custom"` |
| `<id>ApiKey` | `""` | API key for that provider (e.g. `geminiApiKey`, `openaiApiKey`, `anthropicApiKey`, ...) |
| `<id>Model` | `""` (`"gemini-3-flash-preview"` for Gemini) | Model ID for that provider (e.g. `openaiModel`, `anthropicModel`, `deepseekModel`, ...) |
| `customBaseUrl` | `"http://localhost:20128/v1"` | OpenAI-compatible base URL ending in `/v1` |
| `customKeyHeader` | `"x-api-key"` | Header for custom gateway key: `"x-api-key"` (9router) or `"authorization"` (`Bearer`) |

</details>

<details>
<summary><strong>Using 9router (local) &amp; opening over HTTP</strong></summary>

1. Start 9router on your PC.
2. Open its dashboard (`http://localhost:20128/dashboard`) and copy the API key (if configured) and a model name.
3. In **API settings**, choose **OpenAI-compatible (custom)**, keep the default Base URL (`http://localhost:20128/v1`), and enter your key and model name. The key is sent as `x-api-key` by default because browsers block `Authorization` against 9router's CORS settings; switch **Send key as** to **Authorization: Bearer** only for gateways that need it.

Note: A hosted page (such as GitHub Pages) may trigger the browser's local-network permission prompt, and other devices (such as a phone) cannot reach `localhost`.

### Open the app over http

9router blocks pages opened by double-clicking (`file://` sends `Origin: null`). Open the app over `http://localhost:8765/index.html` instead:

```powershell
node tools/serve.js
```

Expected output:

```text
Serving http://127.0.0.1:8765/ (allowlisted assets only)
Open http://localhost:8765/index.html
```

Then open `http://localhost:8765/index.html` in your browser.

- `config.js` is intentionally not served over `http` (any website open in the same browser could load `http://localhost:8765/config.js` as a script and read the key).
- Type your keys in **API settings** and tick **Remember on this browser**. Keys are saved per address, so always use the same one (`localhost:8765`, not sometimes `127.0.0.1:8765`).
- All preset cloud providers work when opened directly as `file://`.

</details>

<details>
<summary><strong>Project layout</strong></summary>

```text
/
├─ assets/
│  ├─ app-icon.svg
│  └─ hero-terrain.svg
├─ docs/
│  ├─ screenshots/
│  │  ├─ claude.png
│  │  ├─ gemini.png
│  │  ├─ gpt.png
│  │  └─ index.png
│  ├─ DECISIONS.md
│  └─ PROGRESS.md
├─ index.html
├─ claude.html
├─ gemini.html
├─ gpt.html
├─ css/
│  ├─ themes/
│  │  ├─ claude.css
│  │  ├─ gemini.css
│  │  └─ gpt.css
│  ├─ index.css
│  ├─ transitions.css
│  └─ ui.css
├─ js/
│  ├─ core/
│  │  ├─ history.js
│  │  ├─ net.js
│  │  ├─ page.js
│  │  ├─ parse.js
│  │  ├─ providers.js
│  │  ├─ providers-meta.js
│  │  ├─ settings.js
│  │  ├─ settings-store.js
│  │  ├─ transitions.js
│  │  └─ ui.js
│  └─ pages/
├─ tests/
│  ├─ helpers/
│  │  ├─ desktop_crates.json
│  │  └─ harness.js
│  ├─ unit/
│  │  ├─ agents_test.js
│  │  ├─ contrast_test.js
│  │  ├─ copy_test.js
│  │  ├─ design_md_test.js
│  │  ├─ desktop_test.js
│  │  ├─ fetch_test.js
│  │  ├─ history_test.js
│  │  ├─ icons_test.js
│  │  ├─ page_test.js
│  │  ├─ parse_test.js
│  │  ├─ repo_check_test.js
│  │  ├─ screenshots_test.js
│  │  ├─ serve_test.js
│  │  ├─ settings_test.js
│  │  ├─ terrain_test.js
│  │  ├─ transitions_test.js
│  │  └─ ui_contract_test.js
│  └─ run_all.js
├─ tools/
│  ├─ assets.js
│  ├─ capture_screenshots.js
│  ├─ gen_icons.js
│  ├─ gen_terrain.js
│  ├─ serve.js
│  ├─ stage_desktop.js
│  ├─ ui-preview.css
│  └─ ui-preview.html
├─ src-tauri/
│  ├─ capabilities/
│  │  └─ default.json
│  ├─ icons/
│  ├─ src/
│  │  ├─ http.rs
│  │  ├─ main.rs
│  │  └─ secrets.rs
│  ├─ about.hbs
│  ├─ about.toml
│  ├─ audit.toml
│  ├─ build.rs
│  ├─ Cargo.lock
│  ├─ Cargo.toml
│  └─ tauri.conf.json
├─ vendor/
│  ├─ fonts/
│  │  └─ newsreader-latin-opsz-normal.woff2
│  ├─ lucide-icons-1.79.0.js
│  └─ README.md
├─ config.example.js
├─ .gitattributes
├─ .gitignore
├─ AGENTS.md
├─ DESIGN.md
├─ LICENSE
├─ README.md
└─ THIRD-PARTY-LICENSES.txt
```

</details>

<details>
<summary><strong>Run the tests</strong></summary>

```powershell
node tests/run_all.js
```

Expected result: `17 files, 0 failed`.

</details>

<details>
<summary><strong>Desktop app build (Windows, Tauri v2)</strong></summary>

1. Install [Rust](https://rustup.rs/) and the Tauri CLI:

   ```powershell
   cargo install tauri-cli --version "^2" --locked
   ```

2. Run the desktop app in development mode:

   ```powershell
   cargo tauri dev
   ```

3. Build the Windows NSIS installer:

   ```powershell
   cargo tauri build
   ```

   Expected result: the installer `.exe` is written to `src-tauri\target\release\bundle\nsis\`. `config.js` is never bundled into the desktop app, so enter your API keys in **API settings**.

- **9router without `serve.js`:** In the desktop app, AI requests are sent from Rust (`reqwest`) with no browser `Origin` header, so 9router works out of the box without running `node tools/serve.js`. (The plain web version opened by double-clicking `file://` still needs `node tools/serve.js` for 9router.)
- **Windows Credential Manager:** Ticking **Remember** in the desktop app stores API keys in **Windows Credential Manager** instead of `localStorage`, one entry per provider named `<provider>.com.promptarchitect.desktop` (for example `gemini.com.promptarchitect.desktop`). Any key previously saved in `localStorage` is migrated to Credential Manager on startup and removed from `localStorage`.
- **Removing saved keys:** Click **Forget key** in the app, or open **Credential Manager → Windows Credentials → Generic Credentials** and delete the `*.com.promptarchitect.desktop` entries. To list them: `cmdkey /list | Select-String promptarchitect`.
- **Regenerate third-party licenses:** Install `cargo install cargo-about --locked --features cli` and run `cargo about generate --config src-tauri/about.toml --manifest-path src-tauri/Cargo.toml --output-file THIRD-PARTY-LICENSES.txt src-tauri/about.hbs`.

For browser testing over http (when `file://` is blocked), run `node tools/serve.js` and open `http://127.0.0.1:8765/claude.html`. It never serves `config.js`. In Antigravity, allow `127.0.0.1:8765` under Settings → Browser → Browser Actuation Rules → Execute URLs.

</details>

<details>
<summary><strong>Development</strong></summary>

Contributor and AI agent instructions live in [AGENTS.md](AGENTS.md), with the design system in [DESIGN.md](DESIGN.md), scoped rules in `.agents/rules/`, step-by-step procedures in `.agents/skills/`, and project logs in [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/PROGRESS.md](docs/PROGRESS.md).

</details>

## License

MIT, see [LICENSE](LICENSE). Third-party notices for bundled Rust crates and vendored assets (Lucide: ISC, Newsreader font: SIL OFL 1.1) are in [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).
