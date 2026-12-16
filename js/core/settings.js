(function () {
    const PA = window.PA = window.PA || {};
    // Private namespace for cross-file core internals; not part of the public PA API.
    PA._ = PA._ || {};

    const STORAGE_KEY = "pa_api_settings_v1";

    const PROVIDER_META = {
        gemini: { id: "gemini", label: "Gemini", kind: "gemini", baseUrl: null, keyHeader: "x-goog-api-key", jsonMode: null, defaultModel: "gemini-3-flash-preview", modelPlaceholder: "gemini-3-flash-preview", keyUrl: "https://aistudio.google.com/apikey" },
        openai: { id: "openai", label: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. gpt-4o-mini", keyUrl: "https://platform.openai.com/api-keys" },
        anthropic: { id: "anthropic", label: "Anthropic (Claude)", kind: "anthropic", baseUrl: "https://api.anthropic.com/v1/messages", keyHeader: "x-api-key", jsonMode: null, modelPlaceholder: "e.g. claude-sonnet-5-5", keyUrl: "https://console.anthropic.com/settings/keys" },
        openrouter: { id: "openrouter", label: "OpenRouter", kind: "openai", baseUrl: "https://openrouter.ai/api/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. google/gemini-2.5-flash", keyUrl: "https://openrouter.ai/keys" },
        groq: { id: "groq", label: "Groq", kind: "openai", baseUrl: "https://api.groq.com/openai/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. openai/gpt-oss-120b", keyUrl: "https://console.groq.com/keys" },
        deepseek: { id: "deepseek", label: "DeepSeek", kind: "openai", baseUrl: "https://api.deepseek.com", keyHeader: "authorization", jsonMode: "json_object", modelPlaceholder: "e.g. deepseek-chat", keyUrl: "https://platform.deepseek.com/api_keys" },
        mistral: { id: "mistral", label: "Mistral", kind: "openai", baseUrl: "https://api.mistral.ai/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. mistral-small-latest", keyUrl: "https://console.mistral.ai/api-keys" },
        together: { id: "together", label: "Together AI", kind: "openai", baseUrl: "https://api.together.xyz/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. meta-llama/Llama-3.3-70B-Instruct-Turbo", keyUrl: "https://api.together.ai/settings/api-keys" },
        cerebras: { id: "cerebras", label: "Cerebras", kind: "openai", baseUrl: "https://api.cerebras.ai/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. gpt-oss-120b", keyUrl: "https://cloud.cerebras.ai" },
        xai: { id: "xai", label: "xAI (Grok)", kind: "openai", baseUrl: "https://api.x.ai/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. grok-4.7", keyUrl: "https://console.x.ai", desktopOnly: true },
        fireworks: { id: "fireworks", label: "Fireworks AI", kind: "openai", baseUrl: "https://api.fireworks.ai/inference/v1", keyHeader: "authorization", jsonMode: "json_schema", modelPlaceholder: "e.g. accounts/fireworks/models/kimi-k2p5", keyUrl: "https://app.fireworks.ai/settings/users/api-keys", desktopOnly: true },
        custom: { id: "custom", label: "OpenAI-compatible", kind: "openai", baseUrl: null, keyHeader: null, jsonMode: "json_schema", modelPlaceholder: "e.g. model name from 9router", keyUrl: null }
    };

    function keyField(id) {
        return `${id}ApiKey`;
    }

    function modelField(id) {
        return `${id}Model`;
    }

    const DEFAULT_CONFIG = {
        provider: "gemini",
        customBaseUrl: "http://localhost:20128/v1",
        customKeyHeader: "x-api-key"
    };

    const uiState = {
        provider: null,
        customBaseUrl: "",
        customKeyHeader: ""
    };

    for (const meta of Object.values(PROVIDER_META)) {
        DEFAULT_CONFIG[keyField(meta.id)] = "";
        DEFAULT_CONFIG[modelField(meta.id)] = meta.defaultModel || "";
        uiState[keyField(meta.id)] = "";
        uiState[modelField(meta.id)] = "";
    }

    function validateCustomBaseUrl(rawUrl) {
        const trimmed = String(rawUrl || "").trim();
        if (!trimmed) return null;
        try {
            const parsed = new URL(trimmed);
            if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
                return null;
            }
            const authority = trimmed.slice(parsed.protocol.length + 2).split(/[/?#]/)[0];
            if (parsed.username || parsed.password || parsed.search || parsed.hash ||
                authority.includes("@") || trimmed.includes("?") || trimmed.includes("#")) {
                return null;
            }
            return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
        } catch (_) {
            return null;
        }
    }

    function formatUrlOriginPath(rawUrl) {
        try {
            const parsed = new URL(rawUrl);
            return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
        } catch (_) {
            return getHostFromUrl(rawUrl);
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
            return { provider: null, invalid: false, desktopOnly: null, raw: "" };
        }
        const raw = String(value).trim();
        if (!raw) {
            return { provider: null, invalid: false, desktopOnly: null, raw: "" };
        }
        const normalized = raw.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(PROVIDER_META, normalized)) {
            const meta = PROVIDER_META[normalized];
            if (meta.desktopOnly && !isDesktopApp()) {
                return { provider: "gemini", invalid: false, desktopOnly: meta.label, raw };
            }
            return { provider: normalized, invalid: false, desktopOnly: null, raw };
        }
        return { provider: "gemini", invalid: true, desktopOnly: null, raw };
    }

    function resolveProvider(uiVal, savedVal, cfgVal) {
        const uiRes = normalizeProvider(uiVal);
        if (uiRes.provider !== null) {
            return { provider: uiRes.provider, warning: null, tone: null };
        }
        const savedRes = normalizeProvider(savedVal);
        if (savedRes.provider !== null) {
            if (savedRes.desktopOnly) {
                return {
                    provider: savedRes.provider,
                    warning: `${savedRes.desktopOnly} is available in the desktop app only (browser CORS). Using Gemini.`,
                    tone: "info"
                };
            }
            return {
                provider: savedRes.provider,
                warning: savedRes.invalid
                    ? `Unknown provider '${PA._.sanitizeErrorMessage(savedRes.raw).slice(0, 40)}' in saved settings, using Gemini`
                    : null,
                tone: savedRes.invalid ? "warning" : null
            };
        }
        const cfgRes = normalizeProvider(cfgVal);
        if (cfgRes.provider !== null) {
            if (cfgRes.desktopOnly) {
                return {
                    provider: cfgRes.provider,
                    warning: `${cfgRes.desktopOnly} is available in the desktop app only (browser CORS). Using Gemini.`,
                    tone: "info"
                };
            }
            return {
                provider: cfgRes.provider,
                warning: cfgRes.invalid
                    ? `Unknown provider '${PA._.sanitizeErrorMessage(cfgRes.raw).slice(0, 40)}' in config.js, using Gemini`
                    : null,
                tone: cfgRes.invalid ? "warning" : null
            };
        }
        return { provider: "gemini", warning: null, tone: null };
    }

    function getConfig() {
        return Object.assign({}, DEFAULT_CONFIG, window.PA_CONFIG || {});
    }

    function isDesktopApp() {
        return typeof window !== "undefined" && Boolean(window.__TAURI__);
    }

    function getTauriInvoke() {
        const tauri = typeof window !== "undefined" ? window.__TAURI__ : null;
        return (tauri && tauri.core && typeof tauri.core.invoke === "function")
            ? tauri.core.invoke.bind(tauri.core)
            : null;
    }

    function stripSecretKeys(obj) {
        const out = {};
        if (!obj || typeof obj !== "object") return out;
        for (const [k, v] of Object.entries(obj)) {
            if (!k.endsWith("ApiKey")) out[k] = v;
        }
        return out;
    }

    const keyringKeys = {};
    let keyringChain = Promise.resolve();

    function enqueueKeyring(fn) {
        const run = keyringChain.then(fn, fn);
        keyringChain = run.catch(() => {});
        return run;
    }

    function readSavedSettings() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                return {};
            }
            const clean = {};
            for (const key of Object.keys(DEFAULT_CONFIG)) {
                if (Object.prototype.hasOwnProperty.call(parsed, key) && typeof parsed[key] === "string") {
                    clean[key] = parsed[key];
                }
            }
            return clean;
        } catch (_) {
            return {};
        }
    }

    function writeSavedSettings(data) {
        try {
            const payload = getTauriInvoke() ? stripSecretKeys(data) : data;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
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
        const kf = keyField(provider);
        const mf = modelField(provider);

        const isDesktop = Boolean(getTauriInvoke());
        const apiKey = (uiState[kf] || "").trim()
            || (isDesktop ? (keyringKeys[kf] || "").trim() : (saved[kf] || "").trim())
            || (cfg[kf] || "").trim();
        const model = (uiState[mf] || "").trim()
            || (saved[mf] || "").trim()
            || (cfg[mf] || "").trim();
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
        const rememberLabelEl = document.getElementById('pa-remember-label');
        const forgetBtn = document.getElementById('pa-forget-btn');
        const keyLinkEl = document.getElementById('pa-key-link');
        const hintEl = document.getElementById('pa-settings-hint');
        const keyToggleBtn = document.getElementById('pa-key-toggle');
        const testBtn = document.getElementById('pa-test-btn');
        const apiSettingsPanel = document.getElementById('apiSettingsPanel');
        const settingsSummaryEl = document.getElementById('pa-settings-summary')
            || (apiSettingsPanel && typeof apiSettingsPanel.querySelector === 'function'
                ? apiSettingsPanel.querySelector('summary')
                : null);
        if (!providerEl || !keyEl || !modelEl || !rememberEl || !forgetBtn) return;

        const cfg = getConfig();
        const saved = readSavedSettings();
        const resolved = resolveProvider(null, saved.provider, cfg.provider);
        const isDesktop = Boolean(getTauriInvoke());
        const legacyKeys = {};
        let hasLegacyKeyProp = false;
        const dirtyKeys = new Set();
        let forgetEpoch = 0;

        uiState.provider = resolved.provider;
        for (const meta of Object.values(PROVIDER_META)) {
            const kf = keyField(meta.id);
            const mf = modelField(meta.id);
            if (isDesktop) {
                if (Object.prototype.hasOwnProperty.call(saved, kf)) {
                    hasLegacyKeyProp = true;
                    const val = String(saved[kf] || "").trim();
                    if (val) legacyKeys[meta.id] = val;
                }
                uiState[kf] = keyringKeys[kf] || "";
            } else {
                uiState[kf] = saved[kf] || "";
            }
            uiState[mf] = saved[mf] || "";
        }
        uiState.customBaseUrl = saved.customBaseUrl || "";
        uiState.customKeyHeader = saved.customKeyHeader || "";

        rememberEl.checked = isDesktop
            ? (Object.keys(stripSecretKeys(saved)).length > 0 || hasLegacyKeyProp)
            : Object.keys(saved).length > 0;
        if (rememberLabelEl && isDesktopApp()) {
            rememberLabelEl.textContent = "Remember on this device (Windows Credential Manager)";
        }
        if (isDesktopApp() && typeof document.createElement === "function" && typeof providerEl.appendChild === "function") {
            const customOpt = typeof providerEl.querySelector === "function"
                ? providerEl.querySelector('option[value="custom"]')
                : null;
            for (const meta of Object.values(PROVIDER_META)) {
                if (!meta.desktopOnly) continue;
                const exists = typeof providerEl.querySelector === "function" && providerEl.querySelector(`option[value="${meta.id}"]`);
                if (exists) continue;
                const opt = document.createElement("option");
                opt.value = meta.id;
                opt.textContent = meta.label;
                if (customOpt && typeof providerEl.insertBefore === "function") {
                    providerEl.insertBefore(opt, customOpt);
                } else {
                    providerEl.appendChild(opt);
                }
            }
        }
        providerEl.value = uiState.provider;

        function syncHasKeyAttr() {
            if (settingsSummaryEl && typeof settingsSummaryEl.setAttribute === 'function') {
                settingsSummaryEl.setAttribute('data-has-key', String(Boolean(getActiveSettings().apiKey)));
            }
        }

        function syncInputsFromState() {
            const p = normalizeProvider(providerEl.value).provider || "gemini";
            if (providerEl.value !== p) {
                providerEl.value = p;
            }
            const meta = PROVIDER_META[p];
            const kf = keyField(p);
            const mf = modelField(p);

            const desktop = isDesktopApp();
            keyEl.value = uiState[kf] || "";
            keyEl.placeholder = (!desktop && !uiState[kf] && (cfg[kf] || "").trim())
                ? "Using key from config.js"
                : (p === "custom"
                    ? "API key (optional for local gateways)"
                    : (desktop ? "Paste API key" : "Paste API key (or set in config.js)"));

            modelEl.value = uiState[mf] || cfg[mf] || "";
            modelEl.placeholder = meta.modelPlaceholder;

            if (keyLinkEl) {
                keyLinkEl.hidden = !meta.keyUrl;
                if (meta.keyUrl) {
                    keyLinkEl.setAttribute('href', meta.keyUrl);
                }
            }

            if (baseUrlWrap && baseUrlEl) {
                baseUrlWrap.hidden = p !== "custom";
                baseUrlEl.value = uiState.customBaseUrl || cfg.customBaseUrl || DEFAULT_CONFIG.customBaseUrl;
            }
            if (keyHeaderEl) {
                keyHeaderEl.value = normalizeKeyHeader(uiState.customKeyHeader)
                    || normalizeKeyHeader(cfg.customKeyHeader)
                    || DEFAULT_CONFIG.customKeyHeader;
            }

            if (hintEl) {
                hintEl.textContent = meta.label;
            }
            syncHasKeyAttr();
        }

        function persistIfRemembered(syncKeys = false) {
            if (!rememberEl.checked) return;
            const invoke = getTauriInvoke();
            const payload = {
                provider: uiState.provider,
                customBaseUrl: uiState.customBaseUrl,
                customKeyHeader: uiState.customKeyHeader
            };
            for (const meta of Object.values(PROVIDER_META)) {
                const kf = keyField(meta.id);
                const mf = modelField(meta.id);
                if (!invoke) payload[kf] = uiState[kf];
                payload[mf] = uiState[mf];
            }
            if (!writeSavedSettings(payload)) {
                rememberEl.checked = false;
                clearSavedSettings();
                PA.showStatus("This browser blocked saving. Your key is kept for this tab only.", "warning", themePrefix);
                return;
            }
            if (invoke && syncKeys) {
                const idsToSync = syncKeys === "all" ? Object.keys(PROVIDER_META) : [syncKeys];
                const epoch = forgetEpoch;
                enqueueKeyring(async () => {
                    if (forgetEpoch !== epoch) return;
                    for (const id of idsToSync) {
                        if (forgetEpoch !== epoch) return;
                        const kf = keyField(id);
                        const val = (uiState[kf] || "").trim();
                        if (val) {
                            await invoke("secret_set", { id, key: val });
                            if (forgetEpoch !== epoch) return;
                            keyringKeys[kf] = val;
                        } else if (keyringKeys[kf]) {
                            await invoke("secret_delete", { id });
                            delete keyringKeys[kf];
                        }
                    }
                }).catch(() => {
                    if (forgetEpoch === epoch) {
                        PA.showStatus("Could not save API key to Windows Credential Manager.", "warning", themePrefix);
                    }
                });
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
            dirtyKeys.add(p);
            uiState[keyField(p)] = keyEl.value;
            syncHasKeyAttr();
            persistIfRemembered(p);
        });

        modelEl.addEventListener('input', () => {
            const p = normalizeProvider(providerEl.value).provider || "gemini";
            uiState[modelField(p)] = modelEl.value;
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
                persistIfRemembered("all");
            } else {
                forgetEpoch += 1;
                clearSavedSettings();
                const invoke = getTauriInvoke();
                if (invoke) {
                    for (const meta of Object.values(PROVIDER_META)) {
                        delete keyringKeys[keyField(meta.id)];
                    }
                    enqueueKeyring(async () => {
                        for (const id of Object.keys(PROVIDER_META)) {
                            await invoke("secret_delete", { id });
                            delete keyringKeys[keyField(id)];
                        }
                    }).catch(() => {});
                }
            }
            syncHasKeyAttr();
        });

        forgetBtn.addEventListener('click', () => {
            forgetEpoch += 1;
            for (const meta of Object.values(PROVIDER_META)) {
                const kf = keyField(meta.id);
                uiState[kf] = "";
                delete keyringKeys[kf];
                dirtyKeys.delete(meta.id);
            }
            keyEl.value = "";
            rememberEl.checked = false;
            clearSavedSettings();
            const invoke = getTauriInvoke();
            if (invoke) {
                enqueueKeyring(async () => {
                    for (const id of Object.keys(PROVIDER_META)) {
                        await invoke("secret_delete", { id });
                        delete keyringKeys[keyField(id)];
                    }
                }).catch(() => {});
            }
            syncInputsFromState();
            PA.showStatus(
                invoke ? "Saved API keys removed from Windows Credential Manager." : "Saved API key removed from this browser.",
                "info",
                themePrefix
            );
        });

        if (isDesktop) {
            const invoke = getTauriInvoke();
            const startEpoch = forgetEpoch;
            enqueueKeyring(async () => {
                let loaded = {};
                try {
                    loaded = (await invoke("secrets_load", { ids: Object.keys(PROVIDER_META) })) || {};
                } catch (_) {
                    if (forgetEpoch === startEpoch) {
                        PA.showStatus("Could not load saved API keys from Windows Credential Manager.", "warning", themePrefix);
                    }
                }

                if (forgetEpoch !== startEpoch) return;
                if (hasLegacyKeyProp) {
                    for (const [id, val] of Object.entries(legacyKeys)) {
                        if (!loaded[id]) {
                            await invoke("secret_set", { id, key: val });
                            if (forgetEpoch !== startEpoch) return;
                            loaded[id] = val;
                        }
                    }
                    const cleaned = stripSecretKeys(saved);
                    if (Object.keys(cleaned).length === 0) {
                        cleaned.provider = uiState.provider;
                    }
                    writeSavedSettings(cleaned);
                }
                for (const meta of Object.values(PROVIDER_META)) {
                    const kf = keyField(meta.id);
                    const val = typeof loaded[meta.id] === "string" ? loaded[meta.id] : "";
                    if (val) {
                        keyringKeys[kf] = val;
                        if (!dirtyKeys.has(meta.id)) {
                            uiState[kf] = val;
                        }
                    }
                }
                if (Object.keys(loaded).length > 0) {
                    rememberEl.checked = true;
                }
                syncInputsFromState();
            }).catch(() => {});
        }

        setKeyVisible(false);
        syncInputsFromState();
        if (resolved.warning) {
            PA.showStatus(resolved.warning, resolved.tone || "warning", themePrefix);
        }
    }

    PA._.DEFAULT_CONFIG = DEFAULT_CONFIG;
    PA._.PROVIDER_META = PROVIDER_META;
    PA._.validateCustomBaseUrl = validateCustomBaseUrl;
    PA._.formatUrlOriginPath = formatUrlOriginPath;
    PA._.isLocalhostUrl = isLocalhostUrl;
    PA._.isDesktopApp = isDesktopApp;
    PA._.getHostFromUrl = getHostFromUrl;
    PA._.getActiveSettings = getActiveSettings;
    PA._.waitForSettingsReady = () => keyringChain;

    PA.initApiSettings = initApiSettings;
})();
