(function () {
    const STORAGE_KEY = "pa_api_settings_v1";
    const HISTORY_MAX = 10;
    const HISTORY_STORAGE_WARNING = "This browser blocked saving history. Prompts will still work in this tab.";
    const MAX_RATE_LIMIT_WAIT_MS = 15000;
    const UNKNOWN_RATE_LIMIT_WAIT_MS = 2000;
    const REQUEST_TIMEOUT_MS = 60000;
    const DEFAULT_CONFIG = {
        provider: "gemini",
        geminiApiKey: "",
        geminiModel: "gemini-3-flash-preview",
        openrouterApiKey: "",
        openrouterModel: "",
        customBaseUrl: "http://localhost:20128/v1",
        customApiKey: "",
        customModel: ""
    };

    const PROVIDER_META = {
        gemini: { key: "geminiApiKey", model: "geminiModel", hint: "Gemini", modelPlaceholder: "gemini-3-flash-preview" },
        openrouter: { key: "openrouterApiKey", model: "openrouterModel", hint: "OpenRouter", modelPlaceholder: "e.g. google/gemini-2.5-flash" },
        custom: { key: "customApiKey", model: "customModel", hint: "OpenAI-compatible", modelPlaceholder: "e.g. model name from 9router" }
    };

    const uiState = {
        provider: null,
        geminiApiKey: "",
        geminiModel: "",
        openrouterApiKey: "",
        openrouterModel: "",
        customBaseUrl: "",
        customApiKey: "",
        customModel: ""
    };

    function validateCustomBaseUrl(rawUrl) {
        const trimmed = String(rawUrl || "").trim();
        if (!trimmed) return null;
        try {
            const parsed = new URL(trimmed);
            if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
                return null;
            }
            return trimmed.replace(/\/+$/, "");
        } catch (_) {
            return null;
        }
    }

    function isLocalhostUrl(url) {
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
            const host = parsed.hostname.toLowerCase();
            return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
        } catch (_) {
            return false;
        }
    }

    function getHostFromUrl(url) {
        try {
            return new URL(url).host || "The server";
        } catch (_) {
            return "The server";
        }
    }

    function normalizeProvider(value) {
        if (value === null || value === undefined) {
            return { provider: null, invalid: false, raw: "" };
        }
        const raw = String(value).trim();
        if (!raw) {
            return { provider: null, invalid: false, raw: "" };
        }
        const normalized = raw.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(PROVIDER_META, normalized)) {
            return { provider: normalized, invalid: false, raw };
        }
        return { provider: "gemini", invalid: true, raw };
    }

    function resolveProvider(uiVal, savedVal, cfgVal) {
        const uiRes = normalizeProvider(uiVal);
        if (uiRes.provider !== null) {
            return { provider: uiRes.provider, warning: null };
        }
        const savedRes = normalizeProvider(savedVal);
        if (savedRes.provider !== null) {
            return {
                provider: savedRes.provider,
                warning: savedRes.invalid
                    ? `Unknown provider '${sanitizeErrorMessage(savedRes.raw).slice(0, 40)}' in saved settings, using Gemini`
                    : null
            };
        }
        const cfgRes = normalizeProvider(cfgVal);
        if (cfgRes.provider !== null) {
            return {
                provider: cfgRes.provider,
                warning: cfgRes.invalid
                    ? `Unknown provider '${sanitizeErrorMessage(cfgRes.raw).slice(0, 40)}' in config.js, using Gemini`
                    : null
            };
        }
        return { provider: "gemini", warning: null };
    }

    function getConfig() {
        return Object.assign({}, DEFAULT_CONFIG, window.PA_CONFIG || {});
    }

    function readSavedSettings() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (_) {
            return {};
        }
    }

    function writeSavedSettings(data) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            return true;
        } catch (_) {
            return false;
        }
    }

    function clearSavedSettings() {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch (_) {
            // Ignore storage errors
        }
    }

    function getActiveSettings() {
        const cfg = getConfig();
        const saved = readSavedSettings();
        const { provider } = resolveProvider(uiState.provider, saved.provider, cfg.provider);
        const meta = PROVIDER_META[provider];

        const apiKey = (uiState[meta.key] || "").trim()
            || (saved[meta.key] || "").trim()
            || (cfg[meta.key] || "").trim();
        const model = (uiState[meta.model] || "").trim()
            || (saved[meta.model] || "").trim()
            || (cfg[meta.model] || "").trim();
        const baseUrl = (uiState.customBaseUrl || "").trim()
            || (saved.customBaseUrl || "").trim()
            || (cfg.customBaseUrl || "").trim()
            || DEFAULT_CONFIG.customBaseUrl;

        return { provider, apiKey, model, baseUrl };
    }

    function initApiSettings(themePrefix = 'claude') {
        const providerEl = document.getElementById('pa-provider');
        const keyEl = document.getElementById('pa-api-key');
        const modelEl = document.getElementById('pa-model');
        const baseUrlWrap = document.getElementById('pa-base-url-wrap');
        const baseUrlEl = document.getElementById('pa-base-url');
        const rememberEl = document.getElementById('pa-remember');
        const forgetBtn = document.getElementById('pa-forget-btn');
        const hintEl = document.getElementById('pa-settings-hint');
        const keyToggleBtn = document.getElementById('pa-key-toggle');
        const testBtn = document.getElementById('pa-test-btn');
        if (!providerEl || !keyEl || !modelEl || !rememberEl || !forgetBtn) return;

        const cfg = getConfig();
        const saved = readSavedSettings();
        const resolved = resolveProvider(null, saved.provider, cfg.provider);

        uiState.provider = resolved.provider;
        uiState.geminiApiKey = saved.geminiApiKey || "";
        uiState.geminiModel = saved.geminiModel || "";
        uiState.openrouterApiKey = saved.openrouterApiKey || "";
        uiState.openrouterModel = saved.openrouterModel || "";
        uiState.customBaseUrl = saved.customBaseUrl || "";
        uiState.customApiKey = saved.customApiKey || "";
        uiState.customModel = saved.customModel || "";

        rememberEl.checked = Object.keys(saved).length > 0;
        providerEl.value = uiState.provider;

        function syncInputsFromState() {
            const p = normalizeProvider(providerEl.value).provider || "gemini";
            if (providerEl.value !== p) {
                providerEl.value = p;
            }
            const meta = PROVIDER_META[p];

            keyEl.value = uiState[meta.key] || "";
            keyEl.placeholder = (!uiState[meta.key] && (cfg[meta.key] || "").trim())
                ? "Using key from config.js"
                : (p === "custom" ? "API key (optional for local gateways)" : "Paste API key (or set in config.js)");

            modelEl.value = uiState[meta.model] || cfg[meta.model] || "";
            modelEl.placeholder = meta.modelPlaceholder;

            if (baseUrlWrap && baseUrlEl) {
                baseUrlWrap.classList.toggle('hidden', p !== "custom");
                baseUrlEl.value = uiState.customBaseUrl || cfg.customBaseUrl || DEFAULT_CONFIG.customBaseUrl;
            }

            if (hintEl) {
                hintEl.textContent = meta.hint;
            }
        }

        function persistIfRemembered() {
            if (rememberEl.checked && !writeSavedSettings({
                provider: uiState.provider,
                geminiApiKey: uiState.geminiApiKey,
                geminiModel: uiState.geminiModel,
                openrouterApiKey: uiState.openrouterApiKey,
                openrouterModel: uiState.openrouterModel,
                customBaseUrl: uiState.customBaseUrl,
                customApiKey: uiState.customApiKey,
                customModel: uiState.customModel
            })) {
                rememberEl.checked = false;
                clearSavedSettings();
                showStatus("This browser blocked saving. Your key is kept for this tab only.", "warning", themePrefix);
            }
        }

        function setKeyVisible(visible) {
            keyEl.type = visible ? "text" : "password";
            if (keyToggleBtn) {
                keyToggleBtn.setAttribute('aria-pressed', String(visible));
                keyToggleBtn.setAttribute('aria-label', visible ? "Hide API key" : "Show API key");
            }
            const iconEl = document.getElementById('pa-key-toggle-icon');
            if (iconEl) {
                iconEl.setAttribute('data-lucide', visible ? "eye-off" : "eye");
                initIcons();
            }
        }

        providerEl.addEventListener('change', () => {
            uiState.provider = normalizeProvider(providerEl.value).provider || "gemini";
            setKeyVisible(false);
            syncInputsFromState();
            persistIfRemembered();
        });

        if (keyToggleBtn) {
            keyToggleBtn.addEventListener('click', () => {
                setKeyVisible(keyEl.type === "password");
            });
        }

        if (testBtn) {
            testBtn.addEventListener('click', async () => {
                if (testBtn.disabled) return;
                testBtn.disabled = true;
                const originalText = testBtn.textContent;
                testBtn.textContent = "Testing...";
                try {
                    await testConnection(themePrefix);
                } finally {
                    testBtn.disabled = false;
                    testBtn.textContent = originalText;
                }
            });
        }

        keyEl.addEventListener('input', () => {
            const p = normalizeProvider(providerEl.value).provider || "gemini";
            const meta = PROVIDER_META[p];
            uiState[meta.key] = keyEl.value;
            persistIfRemembered();
        });

        modelEl.addEventListener('input', () => {
            const p = normalizeProvider(providerEl.value).provider || "gemini";
            const meta = PROVIDER_META[p];
            uiState[meta.model] = modelEl.value;
            persistIfRemembered();
        });

        if (baseUrlEl) {
            baseUrlEl.addEventListener('input', () => {
                uiState.customBaseUrl = baseUrlEl.value;
                persistIfRemembered();
            });
        }

        rememberEl.addEventListener('change', () => {
            if (rememberEl.checked) {
                persistIfRemembered();
            } else {
                clearSavedSettings();
            }
        });

        forgetBtn.addEventListener('click', () => {
            uiState.geminiApiKey = "";
            uiState.openrouterApiKey = "";
            uiState.customApiKey = "";
            keyEl.value = "";
            rememberEl.checked = false;
            clearSavedSettings();
            syncInputsFromState();
            showStatus("Saved API key removed from this browser.", "info", themePrefix);
        });

        setKeyVisible(false);
        syncInputsFromState();
        if (resolved.warning) {
            showStatus(resolved.warning, "warning", themePrefix);
        }
    }

    function initIcons() {
        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    let statusFrameId = null;

    function showStatus(message, type = 'info', themePrefix = 'claude') {
        const banner = document.getElementById('statusBanner');
        const msgEl = document.getElementById('statusMessage');
        const iconEl = document.getElementById('statusIcon');
        if (!banner || !msgEl || !iconEl) return;

        if (statusFrameId !== null) {
            cancelAnimationFrame(statusFrameId);
            statusFrameId = null;
        }

        msgEl.textContent = '';

        banner.classList.remove(
            'hidden',
            'bg-red-950/50', 'border-red-800/60', 'text-red-200',
            'bg-amber-950/50', 'border-amber-800/60', 'text-amber-200',
            'bg-emerald-950/50', 'border-emerald-800/60', 'text-emerald-200',
            'bg-claude-surface', 'border-claude-border', 'text-claude-text',
            'bg-gemini-surface', 'border-gemini-border', 'text-gemini-text'
        );

        if (type === 'error') {
            banner.classList.add('bg-red-950/50', 'border-red-800/60', 'text-red-200');
            iconEl.setAttribute('data-lucide', 'alert-circle');
        } else if (type === 'warning') {
            banner.classList.add('bg-amber-950/50', 'border-amber-800/60', 'text-amber-200');
            iconEl.setAttribute('data-lucide', 'alert-circle');
        } else if (type === 'success') {
            banner.classList.add('bg-emerald-950/50', 'border-emerald-800/60', 'text-emerald-200');
            iconEl.setAttribute('data-lucide', 'check-circle-2');
        } else {
            banner.classList.add(`bg-${themePrefix}-surface`, `border-${themePrefix}-border`, `text-${themePrefix}-text`);
            iconEl.setAttribute('data-lucide', 'info');
        }

        initIcons();
        statusFrameId = requestAnimationFrame(() => {
            statusFrameId = null;
            msgEl.textContent = message;
        });
    }

    function hideStatus() {
        if (statusFrameId !== null) {
            cancelAnimationFrame(statusFrameId);
            statusFrameId = null;
        }
        const banner = document.getElementById('statusBanner');
        if (banner) banner.classList.add('hidden');
    }

    let copyLabelTimer = null;

    async function copyText(text, successMsg, themePrefix = 'claude') {
        let copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                copied = true;
            } catch (_) {
                // Fall back to textarea copy when clipboard API is unavailable, denied, or unfocused
            }
        }

        if (!copied) {
            const fallback = document.getElementById('clipboardFallback');
            if (fallback) {
                const prevFocus = document.activeElement;
                fallback.value = text;
                fallback.select();
                // Needed for iOS Safari; select() alone covers desktop browsers.
                fallback.setSelectionRange(0, text.length);
                try {
                    copied = document.execCommand('copy');
                } catch (_) {
                    copied = false;
                } finally {
                    fallback.value = "";
                    if (prevFocus && typeof prevFocus.focus === 'function' && prevFocus !== fallback) {
                        prevFocus.focus({ preventScroll: true });
                    }
                }
            }
        }

        if (copied) {
            const copyBtnText = document.getElementById('copyBtnText');
            if (copyBtnText) {
                copyBtnText.dataset.originalText ??= copyBtnText.textContent;
                copyBtnText.textContent = "Copied!";
                if (copyLabelTimer !== null) {
                    clearTimeout(copyLabelTimer);
                }
                copyLabelTimer = setTimeout(() => {
                    copyLabelTimer = null;
                    copyBtnText.textContent = copyBtnText.dataset.originalText;
                }, 2000);
            }
            showStatus(successMsg, "success", themePrefix);
        } else {
            showStatus("Unable to copy automatically. Please select the text and press Ctrl+C.", "error", themePrefix);
        }
    }

    function extractSecrets(options) {
        const secrets = [];
        const headers = options && options.headers;
        if (!headers) return secrets;
        for (const [k, v] of Object.entries(headers)) {
            const lk = k.toLowerCase();
            if ((lk === 'authorization' || lk === 'x-goog-api-key') && typeof v === 'string' && v.trim()) {
                const val = v.trim();
                secrets.push(val);
                if (/^bearer\s+/i.test(val)) {
                    const token = val.replace(/^bearer\s+/i, '').trim();
                    if (token) secrets.push(token);
                }
            }
        }
        return secrets;
    }

    function sanitizeErrorMessage(text, secrets = []) {
        let msg = String(text || "").replace(/\s+/g, " ").trim();
        for (const secret of secrets) {
            if (secret && secret.length >= 4) {
                msg = msg.split(secret).join("[redacted]");
            }
        }
        msg = msg
            .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
            .replace(/Authorization\s*:\s*[^\s,;]+/gi, "Authorization: [redacted]")
            .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[redacted]")
            .replace(/sk-or-v1-[0-9a-f]{10,}/gi, "[redacted]");
        if (msg.length > 120) {
            msg = msg.slice(0, 117).trimEnd() + "...";
        }
        return msg;
    }

    function getRateLimitWaitMs(response, errorData) {
        const retryAfter = response.headers && typeof response.headers.get === "function"
            ? response.headers.get("Retry-After")
            : null;
        if (typeof retryAfter === "string" && retryAfter.trim()) {
            const trimmed = retryAfter.trim();
            if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
                const secs = Number(trimmed);
                if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
            } else {
                const dateMs = Date.parse(trimmed);
                if (!Number.isNaN(dateMs)) {
                    return Math.max(0, dateMs - Date.now());
                }
            }
        }

        const details = Array.isArray(errorData?.error?.details) ? errorData.error.details : [];
        for (const d of details) {
            if (d && d["@type"] === "type.googleapis.com/google.rpc.RetryInfo" && typeof d.retryDelay === "string") {
                const m = d.retryDelay.match(/^\s*(\d+(?:\.\d+)?)s\s*$/i);
                if (m) {
                    const secs = Number(m[1]);
                    if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
                }
            }
        }
        return null;
    }

    function nonJsonErrorMessage(url, response) {
        const rawCt = response.headers && typeof response.headers.get === "function"
            ? response.headers.get("content-type")
            : null;
        const contentType = (typeof rawCt === "string" && rawCt.trim())
            ? rawCt.split(";")[0].trim().slice(0, 50)
            : "unknown";
        return `${getHostFromUrl(url)} did not return JSON (got ${contentType}). Check the Base URL. It usually ends with /v1.`;
    }

    async function fetchWithRetry(url, options, providerLabel = "the provider", maxRetries = 3, baseDelay = 1000) {
        const secrets = extractSecrets(options);
        let serverRetries = 0;
        let rateLimitRetries = 0;
        const maxRateLimitRetries = maxRetries > 0 ? 1 : 0;

        while (true) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
            let retryDelayMs = null;
            try {
                const response = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
                if (!response.ok) {
                    let errorData = null;
                    let isJson = true;
                    try {
                        errorData = await response.json();
                    } catch (_) {
                        isJson = false;
                    }

                    if (response.status === 429) {
                        const waitMs = getRateLimitWaitMs(response, errorData);
                        if (waitMs !== null) {
                            if (waitMs <= MAX_RATE_LIMIT_WAIT_MS && rateLimitRetries < maxRateLimitRetries) {
                                rateLimitRetries += 1;
                                retryDelayMs = waitMs;
                            } else {
                                const secs = Math.max(1, Math.ceil(waitMs / 1000));
                                const err = new Error(`Rate limited by ${providerLabel}. Try again in about ${secs} s.`);
                                err.retryable = false;
                                throw err;
                            }
                        } else if (rateLimitRetries < maxRateLimitRetries) {
                            rateLimitRetries += 1;
                            retryDelayMs = UNKNOWN_RATE_LIMIT_WAIT_MS;
                        } else {
                            const err = new Error(`Rate limited by ${providerLabel}. Wait a minute and try again. On the free tier you may have hit the daily limit.`);
                            err.retryable = false;
                            throw err;
                        }
                    } else if (!isJson) {
                        const err = new Error(`HTTP ${response.status}: ${nonJsonErrorMessage(url, response)}`);
                        err.retryable = response.status >= 500;
                        throw err;
                    } else {
                        const rawMsg = errorData?.error?.message || errorData?.message || "";
                        const cleanMsg = sanitizeErrorMessage(rawMsg, secrets) || `HTTP ${response.status}`;
                        const err = new Error(cleanMsg);
                        err.retryable = response.status >= 500;
                        throw err;
                    }
                } else {
                    try {
                        return await response.json();
                    } catch (_) {
                        const err = new Error(nonJsonErrorMessage(url, response));
                        err.retryable = false;
                        throw err;
                    }
                }
            } catch (err) {
                if (err.name === 'AbortError') {
                    throw new Error("Request timed out after 60 seconds.");
                }
                if (err instanceof TypeError && isLocalhostUrl(url)) {
                    throw err;
                }
                if (err.retryable === false || serverRetries >= maxRetries) {
                    throw err;
                }
                retryDelayMs = baseDelay * Math.pow(2, serverRetries);
                serverRetries += 1;
            } finally {
                clearTimeout(timeoutId);
            }

            if (retryDelayMs !== null) {
                await new Promise(res => setTimeout(res, retryDelayMs));
            }
        }
    }

    function parseJsonResponse(rawText) {
        if (typeof rawText !== "string") {
            throw new Error("Could not parse structured JSON from the model response. Try a model that supports structured outputs.");
        }
        const cleaned = rawText
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
        try {
            return JSON.parse(cleaned);
        } catch (_) {
            const start = cleaned.indexOf('{');
            const end = cleaned.lastIndexOf('}');
            if (start !== -1 && end > start) {
                try {
                    return JSON.parse(cleaned.slice(start, end + 1));
                } catch (_) {
                    // Fall through to error
                }
            }
            throw new Error("Could not parse structured JSON from the model response. Try a model that supports structured outputs.");
        }
    }

    function coerceFieldValue(value) {
        if (typeof value === "string") return value.trim();
        if (typeof value === "number" || typeof value === "boolean") return String(value);
        if (Array.isArray(value) && value.every(v => typeof v === "string" || typeof v === "number")) {
            return value.join("\n").trim();
        }
        return "";
    }

    function validateStructuredResponse(rawText, fieldNames) {
        const parsed = parseJsonResponse(rawText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            const actual = parsed === null ? "null" : Array.isArray(parsed) ? "an array" : typeof parsed;
            throw new Error(`The model returned ${actual} instead of an object`);
        }

        const result = {};
        const missing = [];
        for (const name of fieldNames) {
            const raw = Object.prototype.hasOwnProperty.call(parsed, name) ? parsed[name] : undefined;
            const value = coerceFieldValue(raw);
            if (!value) {
                missing.push(name);
            } else {
                result[name] = value;
            }
        }

        if (missing.length > 0) {
            throw new Error(`The model reply is missing: ${missing.join(", ")}. Your fields were not changed.`);
        }
        return result;
    }

    async function postGemini({ apiKey, model, payload, maxRetries }) {
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        return await fetchWithRetry(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify(payload)
        }, PROVIDER_META.gemini.hint, maxRetries);
    }

    async function postOpenAICompat({ baseUrl, apiKey, payload, providerLabel, maxRetries }) {
        const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) {
            headers['Authorization'] = `Bearer ${apiKey}`;
        }

        try {
            return await fetchWithRetry(`${cleanBaseUrl}/chat/completions`, {
                method: 'POST',
                headers,
                body: JSON.stringify(payload)
            }, providerLabel || PROVIDER_META.custom.hint, maxRetries);
        } catch (err) {
            if (err instanceof TypeError && isLocalhostUrl(cleanBaseUrl)) {
                throw new Error(`Cannot reach ${cleanBaseUrl}. Is 9router running? Check the dashboard at http://localhost:20128/dashboard`);
            }
            throw err;
        }
    }

    async function callGemini({ apiKey, model, systemPrompt, userPrompt, fieldNames }) {
        const properties = {};
        fieldNames.forEach((name) => {
            properties[name] = { type: "STRING" };
        });

        const payload = {
            contents: [{
                parts: [{ text: userPrompt }]
            }],
            systemInstruction: {
                parts: [{ text: systemPrompt }]
            },
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "OBJECT",
                    properties: properties,
                    required: fieldNames,
                    propertyOrdering: fieldNames
                }
            }
        };

        const result = await postGemini({ apiKey, model, payload });

        const candidate = result?.candidates?.[0];
        const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
        const rawText = parts
            .filter(p => p && !p.thought && typeof p.text === "string")
            .map(p => p.text)
            .join("");

        if (!rawText.trim()) {
            const blockReason = result?.promptFeedback?.blockReason;
            if (blockReason) {
                throw new Error(`Blocked by Gemini safety filter (${blockReason})`);
            }
            const finishReason = candidate?.finishReason;
            if (finishReason === "SAFETY" || finishReason === "RECITATION") {
                throw new Error(`Blocked by Gemini safety filter (${finishReason})`);
            }
            if (finishReason === "MAX_TOKENS") {
                throw new Error("The reply was cut off. Try again or shorten your idea.");
            }
            throw new Error("Received an empty response from the AI model.");
        }
        return rawText;
    }

    async function callOpenAICompat({ baseUrl, apiKey, model, systemPrompt, userPrompt, fieldNames, schemaName, providerLabel }) {
        const properties = {};
        fieldNames.forEach((name) => {
            properties[name] = { type: "string" };
        });

        const payload = {
            model: model,
            stream: false,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            response_format: {
                type: "json_schema",
                json_schema: {
                    name: schemaName || "prompt_anatomy",
                    strict: true,
                    schema: {
                        type: "object",
                        properties: properties,
                        required: fieldNames,
                        additionalProperties: false
                    }
                }
            }
        };

        const result = await postOpenAICompat({ baseUrl, apiKey, payload, providerLabel });

        const content = result?.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) {
            throw new Error("Received an empty response from the AI model.");
        }
        return content;
    }

    function resolveRequestSettings(themePrefix) {
        const { provider, apiKey, model, baseUrl } = getActiveSettings();

        if (provider === "custom") {
            const validBaseUrl = validateCustomBaseUrl(baseUrl);
            if (!validBaseUrl) {
                showStatus("Base URL must start with http:// or https:// (for example http://localhost:20128/v1)", "error", themePrefix);
                return null;
            }
            if (!model) {
                showStatus("Please enter a model name in API settings or config.js.", "error", themePrefix);
                return null;
            }
            return { provider: "custom", apiKey, model, baseUrl: validBaseUrl, providerLabel: PROVIDER_META.custom.hint };
        }

        if (!apiKey) {
            showStatus("Add your API key in API settings or config.js", "error", themePrefix);
            return null;
        }

        if (provider === "openrouter") {
            if (!model) {
                showStatus("Please enter an OpenRouter model name in API settings or config.js.", "error", themePrefix);
                return null;
            }
            return { provider: "openrouter", apiKey, model, baseUrl: "https://openrouter.ai/api/v1", providerLabel: PROVIDER_META.openrouter.hint };
        }

        return {
            provider: "gemini",
            apiKey,
            model: model || DEFAULT_CONFIG.geminiModel,
            baseUrl: null,
            providerLabel: PROVIDER_META.gemini.hint
        };
    }

    async function testConnection(themePrefix = 'claude') {
        const req = resolveRequestSettings(themePrefix);
        if (!req) return false;

        try {
            if (req.provider === "gemini") {
                await postGemini({
                    apiKey: req.apiKey,
                    model: req.model,
                    payload: {
                        contents: [{ parts: [{ text: "ping" }] }],
                        generationConfig: { maxOutputTokens: 1 }
                    },
                    maxRetries: 0
                });
            } else {
                await postOpenAICompat({
                    baseUrl: req.baseUrl,
                    apiKey: req.apiKey,
                    payload: {
                        model: req.model,
                        stream: false,
                        messages: [{ role: "user", content: "ping" }],
                        max_tokens: 1
                    },
                    providerLabel: req.providerLabel,
                    maxRetries: 0
                });
            }
            showStatus(`Connected to ${req.providerLabel} (${req.model})`, "success", themePrefix);
            return true;
        } catch (err) {
            showStatus(err && err.message ? err.message : "Connection test failed.", "error", themePrefix);
            return false;
        }
    }

    async function generateStructuredPrompt({ systemPrompt, userPrompt, fieldNames, schemaName, themePrefix }) {
        const req = resolveRequestSettings(themePrefix);
        if (!req) return null;

        const rawText = req.provider === "gemini"
            ? await callGemini({ apiKey: req.apiKey, model: req.model, systemPrompt, userPrompt, fieldNames })
            : await callOpenAICompat({ baseUrl: req.baseUrl, apiKey: req.apiKey, model: req.model, systemPrompt, userPrompt, fieldNames, schemaName, providerLabel: req.providerLabel });

        return validateStructuredResponse(rawText, fieldNames);
    }

    function initPage(cfg) {
        initIcons();

        let formatMode = cfg.defaultFormat;

        const fieldEntries = cfg.fields.map(f => Object.assign({}, f, {
            el: document.getElementById(f.id)
        }));
        const compiledOutputEl = document.getElementById('compiledOutput');
        const charCountLabel = document.getElementById('charCountLabel');
        const simplePromptInput = document.getElementById('simplePromptInput');
        const generateBtn = document.getElementById('generateBtn');
        const generateBtnText = document.getElementById('generateBtnText');
        const historyKey = `pa_history_v1_${cfg.theme}`;
        let historyStorageBlocked = false;
        let historyIdSeq = 0;
        let fieldsIdea = "";
        const historyListEl = document.getElementById('pa-history-list');
        const historyCountEl = document.getElementById('pa-history-count');
        const historyEmptyEl = document.getElementById('pa-history-empty');
        const historyClearBtn = document.getElementById('pa-history-clear-btn');

        function pageShowStatus(message, type = 'info') {
            showStatus(message, type, cfg.theme);
        }

        function formatCharAndTokenCount(length) {
            return `${length.toLocaleString()} chars · ~${Math.ceil(length / 4).toLocaleString()} tokens`;
        }

        function localDateStamp() {
            const d = new Date();
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }

        function hasPromptContent() {
            return fieldEntries.some(({ el }) => el && el.value.trim());
        }

        function readHistory() {
            try {
                const raw = localStorage.getItem(historyKey);
                if (!raw) return [];
                const parsed = JSON.parse(raw);
                if (!Array.isArray(parsed)) return [];
                return parsed
                    .filter(e => e && typeof e === "object" && !Array.isArray(e) && typeof e.id === "string" && e.id)
                    .slice(0, HISTORY_MAX);
            } catch (_) {
                return [];
            }
        }

        function writeHistoryEntries(entries) {
            if (historyStorageBlocked) return { ok: false, warned: false };
            try {
                localStorage.setItem(historyKey, JSON.stringify(entries));
                return { ok: true, warned: false };
            } catch (_) {
                historyStorageBlocked = true;
                pageShowStatus(HISTORY_STORAGE_WARNING, "warning");
                return { ok: false, warned: true };
            }
        }

        function captureCurrentState() {
            const idea = fieldsIdea.trim() ? fieldsIdea : (simplePromptInput ? simplePromptInput.value : "");
            const fields = {};
            let hasField = false;
            for (const f of fieldEntries) {
                const val = f.el ? f.el.value : "";
                fields[f.key] = val;
                if (val.trim()) hasField = true;
            }
            if (!idea.trim() && !hasField) return null;
            return { idea, fields, format: formatMode };
        }

        function isSameSnapshot(a, b) {
            if (!a || !b || a.idea !== b.idea || a.format !== b.format) return false;
            for (const f of fieldEntries) {
                const aVal = (a.fields && typeof a.fields[f.key] === "string") ? a.fields[f.key] : "";
                const bVal = (b.fields && typeof b.fields[f.key] === "string") ? b.fields[f.key] : "";
                if (aVal !== bVal) return false;
            }
            return true;
        }

        function formatHistoryTime(savedAt) {
            const d = new Date(savedAt);
            if (Number.isNaN(d.getTime())) return { short: "", full: "", iso: "" };
            return {
                short: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                full: d.toLocaleString(),
                iso: d.toISOString()
            };
        }

        function historyPreviewText(entry) {
            let source = typeof entry.idea === "string" ? entry.idea.trim() : "";
            if (!source && entry.fields && typeof entry.fields === "object") {
                for (const f of fieldEntries) {
                    const v = typeof entry.fields[f.key] === "string" ? entry.fields[f.key].trim() : "";
                    if (v) {
                        source = v;
                        break;
                    }
                }
            }
            const singleLine = (source || "(Untitled prompt)").replace(/\s+/g, " ");
            return singleLine.length > 60 ? singleLine.slice(0, 60) + "…" : singleLine;
        }

        function makeHistoryButton(label, ariaLabel, onClick) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.setAttribute('type', 'button');
            btn.className = `text-xs px-2.5 py-1 rounded-lg bg-${cfg.theme}-bg hover:bg-${cfg.theme}-surfaceHover border border-${cfg.theme}-border text-${cfg.theme}-muted hover:text-${cfg.theme}-text transition cursor-pointer`;
            btn.setAttribute('aria-label', ariaLabel);
            btn.textContent = label;
            btn.addEventListener('click', onClick);
            return btn;
        }

        function renderHistory(entriesOverride) {
            const entries = Array.isArray(entriesOverride) ? entriesOverride : readHistory();
            if (historyCountEl) {
                historyCountEl.textContent = `${entries.length} saved`;
            }
            if (historyEmptyEl) {
                historyEmptyEl.classList.toggle('hidden', entries.length > 0);
            }
            if (historyClearBtn) {
                historyClearBtn.disabled = entries.length === 0;
            }
            if (!historyListEl) return;

            while (historyListEl.firstChild) {
                historyListEl.removeChild(historyListEl.firstChild);
            }

            for (const entry of entries) {
                const li = document.createElement('li');
                li.className = 'py-2.5 flex items-center justify-between gap-3';

                const info = document.createElement('div');
                info.className = 'min-w-0 flex items-baseline gap-2.5';

                const timeInfo = formatHistoryTime(entry.savedAt);
                const timeEl = document.createElement('time');
                timeEl.className = `text-[11px] font-mono text-${cfg.theme}-muted shrink-0`;
                if (timeInfo.iso) timeEl.setAttribute('datetime', timeInfo.iso);
                if (timeInfo.full) timeEl.setAttribute('title', timeInfo.full);
                timeEl.textContent = timeInfo.short;

                const previewEl = document.createElement('span');
                previewEl.className = `text-xs sm:text-sm text-${cfg.theme}-text truncate`;
                previewEl.textContent = historyPreviewText(entry);

                info.appendChild(timeEl);
                info.appendChild(previewEl);

                const actions = document.createElement('div');
                actions.className = 'flex items-center gap-2 shrink-0';
                const timeSuffix = timeInfo.short ? ` from ${timeInfo.short}` : '';
                actions.appendChild(makeHistoryButton('Restore', `Restore prompt${timeSuffix}`, () => restoreHistoryEntry(entry.id)));
                actions.appendChild(makeHistoryButton('Delete', `Delete prompt${timeSuffix}`, () => deleteHistoryEntry(entry.id)));

                li.appendChild(info);
                li.appendChild(actions);
                historyListEl.appendChild(li);
            }
        }

        function saveHistorySnapshot() {
            if (historyStorageBlocked) return false;
            const current = captureCurrentState();
            if (!current) return false;

            const entries = readHistory();
            if (entries.length > 0 && isSameSnapshot(entries[0], current)) {
                return false;
            }

            const entry = {
                id: `${Date.now()}-${++historyIdSeq}`,
                savedAt: new Date().toISOString(),
                idea: current.idea,
                fields: current.fields,
                format: current.format
            };
            const next = [entry, ...entries].slice(0, HISTORY_MAX);
            const res = writeHistoryEntries(next);
            if (res.ok) {
                renderHistory(next);
            }
            return res.warned;
        }

        function restoreHistoryEntry(id) {
            const entry = readHistory().find(e => e.id === id);
            if (!entry) return;

            const warned = saveHistorySnapshot();
            const restoredIdea = typeof entry.idea === "string" ? entry.idea : "";
            simplePromptInput.value = restoredIdea;
            fieldsIdea = restoredIdea;
            const restoredFields = (entry.fields && typeof entry.fields === "object" && !Array.isArray(entry.fields))
                ? entry.fields
                : {};
            for (const f of fieldEntries) {
                if (f.el) {
                    f.el.value = typeof restoredFields[f.key] === "string" ? restoredFields[f.key] : "";
                }
            }
            const nextFormat = Object.prototype.hasOwnProperty.call(cfg.formats, entry.format)
                ? entry.format
                : cfg.defaultFormat;
            setFormatMode(nextFormat);
            if (!warned) {
                pageShowStatus("Restored prompt from history.", "info");
            }
        }

        function deleteHistoryEntry(id) {
            const next = readHistory().filter(e => e.id !== id);
            const res = writeHistoryEntries(next);
            if (res.ok) {
                renderHistory(next);
            }
        }

        function clearHistory() {
            try {
                localStorage.removeItem(historyKey);
            } catch (_) {
                // Ignore storage errors
            }
            renderHistory([]);
            pageShowStatus("Cleared prompt history.", "info");
        }

        if (charCountLabel && typeof charCountLabel.setAttribute === 'function') {
            charCountLabel.setAttribute('title', 'Rough estimate: 1 token ≈ 4 characters');
        }

        function updateCombinedPrompt() {
            const values = fieldEntries.map(f => ({
                field: f,
                val: f.el ? f.el.value.trim() : ""
            }));

            if (values.every(v => !v.val)) {
                compiledOutputEl.textContent = cfg.emptyText;
                compiledOutputEl.classList.add(`text-${cfg.theme}-muted`);
                compiledOutputEl.classList.remove(`text-${cfg.theme}-text`);
                charCountLabel.textContent = formatCharAndTokenCount(0);
                return;
            }

            compiledOutputEl.classList.remove(`text-${cfg.theme}-muted`);
            compiledOutputEl.classList.add(`text-${cfg.theme}-text`);

            const format = cfg.formats[formatMode];
            const blocks = [];
            for (const { field, val } of values) {
                if (val) {
                    blocks.push(format.formatBlock(field, val));
                }
            }
            const compiled = blocks.join("\n\n");
            compiledOutputEl.textContent = compiled;
            charCountLabel.textContent = formatCharAndTokenCount(compiled.length);
        }

        function loadExampleData(showNotification = true) {
            const warned = saveHistorySnapshot();
            simplePromptInput.value = cfg.example.idea;
            fieldsIdea = cfg.example.idea;
            for (const f of fieldEntries) {
                if (f.el) f.el.value = cfg.example[f.key];
            }
            updateCombinedPrompt();
            if (showNotification && !warned) {
                pageShowStatus(cfg.exampleMessage, "info");
            }
        }

        function setQuickIdea(ideaText) {
            simplePromptInput.value = ideaText;
            simplePromptInput.focus();
        }

        function clearAllFields() {
            const warned = saveHistorySnapshot();
            simplePromptInput.value = '';
            fieldsIdea = '';
            for (const f of fieldEntries) {
                if (f.el) f.el.value = '';
            }
            updateCombinedPrompt();
            if (!warned) {
                pageShowStatus("Cleared all prompt sections.", "info");
            }
        }

        function setFormatMode(mode) {
            if (!Object.prototype.hasOwnProperty.call(cfg.formats, mode)) return;
            formatMode = mode;
            const activeClasses = [`bg-${cfg.theme}-surfaceHover`, `text-${cfg.theme}-text`, 'font-medium'];
            const inactiveClasses = [`text-${cfg.theme}-muted`, `hover:text-${cfg.theme}-text`];
            for (const [key, fmt] of Object.entries(cfg.formats)) {
                const btn = document.getElementById(fmt.btnId);
                if (!btn) continue;
                const isActive = key === mode;
                if (isActive) {
                    btn.classList.add(...activeClasses);
                    btn.classList.remove(...inactiveClasses);
                } else {
                    btn.classList.remove(...activeClasses);
                    btn.classList.add(...inactiveClasses);
                }
                btn.setAttribute('aria-pressed', String(isActive));
            }
            updateCombinedPrompt();
        }

        function copyMasterPrompt() {
            if (!hasPromptContent()) {
                pageShowStatus("Nothing to copy yet. Generate or enter a prompt first.", "info");
                return;
            }
            copyText(compiledOutputEl.textContent, cfg.copySuccessMessage, cfg.theme);
        }

        function downloadMasterPrompt() {
            if (!hasPromptContent()) {
                pageShowStatus("Nothing to download yet. Generate or enter a prompt first.", "info");
                return;
            }
            const filename = `${cfg.theme}-master-prompt-${localDateStamp()}.md`;
            const blob = new Blob([compiledOutputEl.textContent], { type: "text/markdown;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            if (document.body && typeof document.body.appendChild === 'function') {
                document.body.appendChild(a);
            }
            try {
                a.click();
            } finally {
                if (a.parentNode && typeof a.parentNode.removeChild === 'function') {
                    a.parentNode.removeChild(a);
                } else if (typeof a.remove === 'function') {
                    a.remove();
                }
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            pageShowStatus(`Downloaded ${filename}`, "success");
        }

        async function architectPrompt() {
            if (generateBtn.disabled) return;
            const userIdea = simplePromptInput.value.trim();
            if (!userIdea) {
                pageShowStatus("Please enter a short description or prompt idea first.", "error");
                simplePromptInput.focus();
                return;
            }

            hideStatus();
            generateBtn.disabled = true;
            generateBtnText.textContent = "Architecting...";
            for (const f of fieldEntries) {
                if (f.el) f.el.classList.add('animate-pulse-subtle');
            }

            try {
                const structured = await window.PA.generateStructuredPrompt({
                    systemPrompt: cfg.systemPrompt,
                    userPrompt: cfg.userPrompt(userIdea),
                    fieldNames: cfg.fields.map(f => f.apiKey || f.key),
                    schemaName: cfg.schemaName,
                    themePrefix: cfg.theme
                });
                if (!structured) return;

                const warned = saveHistorySnapshot();
                for (const f of fieldEntries) {
                    if (f.el) f.el.value = structured[f.apiKey || f.key];
                }
                fieldsIdea = userIdea;

                updateCombinedPrompt();
                if (!warned) {
                    pageShowStatus(cfg.architectSuccessMessage, "success");
                }
            } catch (error) {
                console.error("Prompt generation error:", error.message);
                pageShowStatus(`Could not generate prompt: ${error.message}. Please try again.`, "error");
            } finally {
                generateBtn.disabled = false;
                generateBtnText.textContent = cfg.generateBtnLabel;
                for (const f of fieldEntries) {
                    if (f.el) f.el.classList.remove('animate-pulse-subtle');
                }
            }
        }

        simplePromptInput.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                architectPrompt();
            }
        });

        if (historyClearBtn) {
            historyClearBtn.addEventListener('click', clearHistory);
        }

        window.addEventListener('DOMContentLoaded', () => {
            initApiSettings(cfg.theme);
            loadExampleData(false);
            renderHistory();
        });

        window.showStatus = pageShowStatus;
        window.hideStatus = hideStatus;
        window.loadExampleData = loadExampleData;
        window.setQuickIdea = setQuickIdea;
        window.clearAllFields = clearAllFields;
        window.setFormatMode = setFormatMode;
        window.updateCombinedPrompt = updateCombinedPrompt;
        window.copyMasterPrompt = copyMasterPrompt;
        window.downloadMasterPrompt = downloadMasterPrompt;
        window.architectPrompt = architectPrompt;
    }

    window.PA = {
        initApiSettings,
        initIcons,
        initPage,
        showStatus,
        hideStatus,
        copyText,
        testConnection,
        generateStructuredPrompt
    };
})();
