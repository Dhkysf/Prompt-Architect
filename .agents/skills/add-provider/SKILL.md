---
name: add-provider
description: >-
  Adds a new AI/LLM provider preset to Prompt Architect. Use when integrating a
  new provider, adding a PROVIDER_META entry, or checking CORS preflight
  support from Origin: null before adding a preset to the web build.
---

# Add Provider

Follow these steps in order. Do not skip the CORS preflight check.

## 1. Check CORS preflight from `Origin: null`
Preset providers must work when the owner double-clicks HTML files (`file://`, which sends `Origin: null`). Run:

```powershell
curl.exe -i -X OPTIONS "<PROVIDER_CHAT_OR_MESSAGES_URL>" -H "Origin: null" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type, authorization"
```

- Replace `authorization` with `x-api-key` (or the provider's required headers) if it does not use `Authorization: Bearer`.
- Confirm `Access-Control-Allow-Origin` allows `null` or `*`, and `Access-Control-Allow-Headers` explicitly lists the required headers (`*` does **not** cover `Authorization` in browsers).
- If CORS fails, do **not** add it as a web preset. If it is useful in the Tauri desktop app (where Rust HTTP has no CORS), add it with `desktopOnly: true` in `PROVIDER_META` so the web build hides it and falls back to Gemini with an info banner.

## 2. Verify docs and model ID
- Check the provider's official API docs for: endpoint URL, auth header kind (`gemini`, `anthropic`, or `openai`), structured JSON mode (`json_schema` strict vs `json_object`), and a real current model ID (never guess model IDs from memory).

## 3. Update code and HTML
- `js/core/providers-meta.js`: Add the `PROVIDER_META` entry (`id`, `label`, `kind`, `baseUrl`, `keyHeader`, `jsonMode`, optional `defaultModel`, `modelPlaceholder`, `keyUrl`, optional `desktopOnly: true`).
- `js/core/providers.js`: Update only if a new `kind` or request/response handling is needed.
- `claude.html`, `gemini.html`, `gpt.html`: Add `<option value="<id>">...</option>` to `#pa-provider`.
- `src-tauri/capabilities/default.json`: Add `"https://<keyUrl-host>/*"` to `opener:allow-open-url`.
- `config.example.js`: Add `<id>ApiKey: ""` and `<id>Model: ""` placeholders.

## 4. Add tests and update docs
- `tests/unit/fetch_test.js`: Add request/header/JSON-mode test cases.
- `tests/unit/settings_test.js`: Add settings priority/provider test if needed.
- `tests/unit/desktop_test.js`: Confirm the `opener:allow-open-url` origin check passes.
- `js/core/net.js` & `tests/unit/repo_check_test.js` & `AGENTS.md`: Add key prefix regex if the provider has a distinct key prefix.
- `README.md`: Update the **Supported providers** table and `config.js` fields.
- `docs/PROGRESS.md` (and `docs/DECISIONS.md` if a decision was made).

## 5. Verify
Run all checks in `AGENTS.md` section 6 (`node --check`, `node tests/run_all.js`, git checks).
