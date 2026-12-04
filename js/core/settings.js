(function () {
    const PA = window.PA = window.PA || {};
    // Private namespace for cross-file core internals; not part of the public PA API.
    PA._ = PA._ || {};

    const STORAGE_KEY = "pa_api_settings_v1";
    const DEFAULT_CONFIG = {
        provider: "gemini",
        geminiApiKey: "",
        geminiModel: "gemini-3-flash-preview",
        openrouterApiKey: "",
        openrouterModel: "",
        customBaseUrl: "http://localhost:20128/v1",
        customApiKey: "",
        customModel: "",
        customKeyHeader: "x-api-key"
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
        customModel: "",
        customKeyHeader: ""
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

    function normalizeKeyHeader(value) {
        const normalized = String(value || "").trim().toLowerCase();
        return normalized === "authorization" ? "authorization" : (normalized === "x-api-key" ? "x-api-key" : null);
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
                    ? `Unknown provider '${PA._.sanitizeErrorMessage(savedRes.raw).slice(0, 40)}' in saved settings, using Gemini`
                    : null
            };
        }
        const cfgRes = normalizeProvider(cfgVal);
        if (cfgRes.provider !== null) {
            return {
                provider: cfgRes.provider,
                warning: cfgRes.invalid
                    ? `Unknown provider '${PA._.sanitizeErrorMessage(cfgRes.raw).slice(0, 40)}' in config.js, using Gemini`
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
        const customKeyHeader = normalizeKeyHeader(uiState.customKeyHeader)
            || normalizeKeyHeader(saved.customKeyHeader)
            || normalizeKeyHeader(cfg.customKeyHeader)
            || DEFAULT_CONFIG.customKeyHeader;

        return { provider, apiKey, model, baseUrl, customKeyHeader };
    }

    function initApiSettings(themePrefix = 'claude') {
        const providerEl = document.getElementById('pa-provider');
        const keyEl = document.getElementById('pa-api-key');
        const modelEl = document.getElementById('pa-model');
        const baseUrlWrap = document.getElementById('pa-base-url-wrap');
        const baseUrlEl = document.getElementById('pa-base-url');
        const keyHeaderEl = document.getElementById('pa-key-header');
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
        uiState.customKeyHeader = saved.customKeyHeader || "";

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
            if (keyHeaderEl) {
                keyHeaderEl.value = normalizeKeyHeader(uiState.customKeyHeader)
                    || normalizeKeyHeader(cfg.customKeyHeader)
                    || DEFAULT_CONFIG.customKeyHeader;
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
                customModel: uiState.customModel,
                customKeyHeader: uiState.customKeyHeader
            })) {
                rememberEl.checked = false;
                clearSavedSettings();
                PA.showStatus("This browser blocked saving. Your key is kept for this tab only.", "warning", themePrefix);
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
                PA.initIcons();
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
                    await PA.testConnection(themePrefix);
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

        if (keyHeaderEl) {
            keyHeaderEl.addEventListener('change', () => {
                uiState.customKeyHeader = normalizeKeyHeader(keyHeaderEl.value) || DEFAULT_CONFIG.customKeyHeader;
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
            PA.showStatus("Saved API key removed from this browser.", "info", themePrefix);
        });

        setKeyVisible(false);
        syncInputsFromState();
        if (resolved.warning) {
            PA.showStatus(resolved.warning, "warning", themePrefix);
        }
    }

    PA._.DEFAULT_CONFIG = DEFAULT_CONFIG;
    PA._.PROVIDER_META = PROVIDER_META;
    PA._.validateCustomBaseUrl = validateCustomBaseUrl;
    PA._.isLocalhostUrl = isLocalhostUrl;
    PA._.getHostFromUrl = getHostFromUrl;
    PA._.getActiveSettings = getActiveSettings;

    PA.initApiSettings = initApiSettings;
})();
