---
trigger: glob
globs: "js/core/providers.js, js/core/providers-meta.js, js/core/settings-store.js, js/core/settings.js, js/core/net.js, js/core/parse.js"
description: Provider integration rules: provider kinds, header rules per kind, structured JSON modes, retry/timeout/redaction behavior, settings priority, and model-ID verification.
---

# Provider & Networking Rules

## Providers and kinds
- Supported presets in `PROVIDER_META` (`js/core/providers-meta.js`):
  - `gemini` (`kind: "gemini"`, default model `gemini-3-flash-preview`)
  - `anthropic` (`kind: "anthropic"`)
  - `openai` (`kind: "openai"`), `openrouter`, `groq`, `deepseek`, `mistral`, `together`, `cerebras`, plus `desktopOnly: true` presets `xai` and `fireworks`
  - `custom` (`kind: "openai"`, default Base URL `http://localhost:20128/v1`)

## Header rules per kind
- `gemini`: `x-goog-api-key`
- `anthropic`: `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`
- `openai` presets (`openai`, `openrouter`, `groq`, `deepseek`, `mistral`, `together`, `cerebras`, `xai`, `fireworks`): `Authorization: Bearer`
- `custom`: `x-api-key` by default (or `Authorization: Bearer` when `customKeyHeader` is `"authorization"`), and no auth header when the key is empty. Never use `?key=` in a URL.

## Structured JSON modes and Test connection
- `gemini`: native `responseSchema` (`responseMimeType: "application/json"`); filters out `thought` parts and surfaces safety/recitation/max-tokens errors.
- `anthropic`: forced `tool_use` (`tool_choice: { type: "tool", name: toolName }`, `max_tokens: 4096`).
- `deepseek`: `response_format: { type: "json_object" }` with required keys appended to `systemPrompt`.
- Other `openai` / `custom`: `response_format: { type: "json_schema", json_schema: { strict: true, ... } }`; surfaces `refusal` and `finish_reason === "length"`.
- **Test connection:** runs with `maxRetries: 0`; `openai` and `xai` use `max_completion_tokens: 1`, other OpenAI-compat use `max_tokens: 1`, `anthropic` uses `max_tokens: 1`, `gemini` uses `maxOutputTokens: 1`.

## Retries, timeouts, parsing, and redaction
- `fetchWithRetry` (`js/core/net.js`): `60 s` timeout; `429` respects `Retry-After` or Gemini `RetryInfo` (max 1 retry if `<= 15 s`, or `2 s` when unknown); `5xx` retries up to `maxRetries` (default 3) with `1s / 2s / 4s` backoff; `4xx`, non-JSON, localhost `TypeError`, and Tauri `blocked`/`too_large` are non-retryable.
- `sanitizeErrorMessage` redacts request auth headers, bare Bearer tokens, and known key patterns (`AIza...`, `sk-or-v1-...`, `sk-ant-...`, `sk-proj-...`, `gsk_...`, `xai-...`, `fw_...`, `sk-...`).
- `parseJsonResponse` (`js/core/parse.js`) strips code fences and falls back to balanced-brace object scanning.

## Settings priority and model IDs
- Priority: **UI input > `localStorage` (or Credential Manager on desktop) > `config.js` > `DEFAULT_CONFIG`**.
- `readSavedSettings()` ignores non-object or non-string fields so malformed `localStorage` never crashes startup.
- **Model IDs:** Always verify model IDs against the provider's official docs, never from memory (`claude-sonnet-5-5` is valid).
