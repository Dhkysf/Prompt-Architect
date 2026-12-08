# Prompt Architect

A static, zero-build web app that turns a rough prompt idea into a structured prompt for Claude, Gemini, or GPT-5.1 anatomies using any AI API key you bring: OpenAI, Anthropic (Claude), Google Gemini, Groq, DeepSeek, Mistral, Together AI, Cerebras, OpenRouter, or any OpenAI-compatible endpoint (such as 9router). It works directly from your disk (`file://`) with no Node.js, npm, or local server required:

- **`claude.html`** — 6-part Claude prompt anatomy (`Role`, `Task`, `Context`, `Reasoning`, `Stop Conditions`, `Output`), compiled as Clean Text or XML Tags.
- **`gemini.html`** — 3-zone / 6-part Gemini prompt anatomy (`Role`, `Constraints`, `Output Format`, `Context`, `Task`, `Final Instruction`), compiled as XML Tags or Markdown.
- **`gpt.html`** — 8-layer GPT-5.1 prompt anatomy (`Role`, `Primary Objective`, `Scope`, `Tone`, `Structure`, `Tool Usage`, `Verbosity & Details`, `Interaction & Closing`), compiled as Clean Text or Markdown.

## Download (Windows)

Download `Prompt-Architect_0.1.0_x64-setup.exe` from [GitHub Releases](https://github.com/Dhkysf/Prompt-Architect/releases/latest).

- **Unsigned installer (SmartScreen):** The installer is not code-signed, so Windows Defender SmartScreen will show *"Windows protected your PC"*. Verify the SHA-256 checksum first, then click **More info → Run anyway**.
- **Verify SHA-256:**

  ```powershell
  Get-FileHash .\"Prompt-Architect_0.1.0_x64-setup.exe" -Algorithm SHA256
  ```

  Expected result: compare the printed `Hash` value with the SHA-256 checksum in the GitHub release notes.
- **WebView2:** Preinstalled on Windows 11 and most Windows 10 PCs. If missing, the installer downloads it automatically and needs an internet connection once.
- **Per-user install:** Installs into `%LOCALAPPDATA%\Prompt Architect\` with no administrator rights needed, placing [LICENSE](LICENSE) and [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt) next to `prompt-architect.exe`.

## Quick start (Windows)

1. Download or clone this repository.
2. Open PowerShell in the project folder and copy `config.example.js` to `config.js`:

   ```powershell
   Copy-Item config.example.js config.js
   ```

   Expected result: a new `config.js` file appears next to `config.example.js` (it is listed in `.gitignore` so git will not track it).

3. Open `config.js` in a text editor and paste your API key (for example, `geminiApiKey: "AIza...your-key..."`), then save.
4. Double-click `index.html` to open it in your browser, then choose Claude, Gemini, or GPT-5.1.

## Supported providers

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
| **OpenAI-compatible (custom)** | Your gateway | `json_schema` | Any `/v1` endpoint such as 9router (`http://localhost:20128/v1`) |

Providers without browser CORS support (for example xAI or Fireworks) are not listed as presets, but you can still try them via **OpenAI-compatible (custom)**.

## `config.js` fields

| Field | Default | Meaning |
| --- | --- | --- |
| `provider` | `"gemini"` | Provider id: `"gemini"`, `"openai"`, `"anthropic"`, `"openrouter"`, `"groq"`, `"deepseek"`, `"mistral"`, `"together"`, `"cerebras"`, or `"custom"` |
| `<id>ApiKey` | `""` | API key for that provider (e.g. `geminiApiKey`, `openaiApiKey`, `anthropicApiKey`, ...) |
| `<id>Model` | `""` (`"gemini-3-flash-preview"` for Gemini) | Model ID for that provider (e.g. `openaiModel`, `anthropicModel`, `deepseekModel`, ...) |
| `customBaseUrl` | `"http://localhost:20128/v1"` | OpenAI-compatible base URL ending in `/v1` |
| `customKeyHeader` | `"x-api-key"` | Header for custom gateway key: `"x-api-key"` (9router) or `"authorization"` (`Bearer`) |

## Alternative: API settings panel

You can skip `config.js` and enter your key directly in the collapsible **API settings** panel at the top of any page:

- Choose any supported provider (or **OpenAI-compatible (custom)**), paste your API key (use the **Get a key** link under the input), and set the model name.
- Check **Remember on this browser** to save settings in `localStorage` (when unchecked, the key stays in memory only for the current tab).
- Click **Forget key** to clear all saved settings from this browser (provider, models, base URL, keys), clear the keys typed in this tab, and untick **Remember on this browser**. A key in `config.js` still works after that.
- Priority order: **UI input > `localStorage` > `config.js`**.

## Using 9router (local)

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
Serving http://127.0.0.1:8765/ (config.js disabled)
Open http://localhost:8765/index.html
```

Then open `http://localhost:8765/index.html` in your browser.

- `config.js` is intentionally not served over `http` (any website open in the same browser could load `http://localhost:8765/config.js` as a script and read the key).
- Type your keys in **API settings** and tick **Remember on this browser**. Keys are saved per address, so always use the same one (`localhost:8765`, not sometimes `127.0.0.1:8765`).
- All preset cloud providers work when opened directly as `file://`.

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

## Project layout

```text
/
├─ assets/
│  └─ hero-terrain.svg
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
│  └─ pages/
├─ tests/
│  ├─ helpers/
│  │  ├─ desktop_crates.json
│  │  └─ harness.js
│  ├─ unit/
│  │  ├─ agents_test.js
│  │  ├─ contrast_test.js
│  │  ├─ copy_test.js
│  │  ├─ desktop_test.js
│  │  ├─ fetch_test.js
│  │  ├─ history_test.js
│  │  ├─ icons_test.js
│  │  ├─ page_test.js
│  │  ├─ parse_test.js
│  │  ├─ repo_check_test.js
│  │  ├─ serve_test.js
│  │  ├─ settings_test.js
│  │  ├─ terrain_test.js
│  │  ├─ transitions_test.js
│  │  └─ ui_contract_test.js
│  └─ run_all.js
├─ tools/
│  ├─ assets.js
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
│  ├─ app-icon.svg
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
├─ LICENSE
├─ README.md
└─ THIRD-PARTY-LICENSES.txt
```

## Run the tests

```powershell
node tests/run_all.js
```

Expected result: `15 files, 0 failed`.

## Desktop app (Windows, Tauri v2)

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

## Development

Contributor and AI agent instructions live in [AGENTS.md](AGENTS.md), with scoped rules in `.agents/rules/`, step-by-step procedures in `.agents/skills/`, and project logs in [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/PROGRESS.md](docs/PROGRESS.md).

## License

MIT, see [LICENSE](LICENSE). Third-party notices for bundled Rust crates and vendored assets (Lucide: ISC, Newsreader font: SIL OFL 1.1) are in [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).
