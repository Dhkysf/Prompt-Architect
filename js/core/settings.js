(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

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

        const PROVIDER_META = PA._.PROVIDER_META;
        const DEFAULT_CONFIG = PA._.DEFAULT_CONFIG;
        const keyField = PA._.keyField;
        const modelField = PA._.modelField;
        const normalizeKeyHeader = PA._.normalizeKeyHeader;
        const normalizeProvider = PA._.normalizeProvider;
        const isDesktopApp = PA._.isDesktopApp;
        const store = PA._.settingsStore;
        const uiState = store.uiState;
        const keyringKeys = store.keyringKeys;

        const cfg = store.getConfig();
        const saved = store.readSavedSettings();
        const resolved = PA._.resolveProvider(null, saved.provider, cfg.provider);
        const isDesktop = Boolean(store.getTauriInvoke());
        const legacyKeys = {};
        let hasLegacyKeyProp = false;
        const dirtyKeys = new Set();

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
            ? (Object.keys(store.stripSecretKeys(saved)).length > 0 || hasLegacyKeyProp)
            : Object.keys(saved).length > 0;
        if (rememberLabelEl && isDesktopApp()) {
            rememberLabelEl.textContent = "Remember on this device (Windows Credential Manager)";
        }

        function populateDesktopProviders() {
            if (!isDesktopApp() || typeof document.createElement !== "function" || typeof providerEl.appendChild !== "function") {
                return;
            }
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

        function syncHasKeyAttr() {
            if (settingsSummaryEl && typeof settingsSummaryEl.setAttribute === 'function') {
                settingsSummaryEl.setAttribute('data-has-key', String(Boolean(PA._.getActiveSettings().apiKey)));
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

        function persistIfRemembered(syncKeys = false) {
            if (!rememberEl.checked) return;
            const invoke = store.getTauriInvoke();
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
            if (!store.writeSavedSettings(payload)) {
                rememberEl.checked = false;
                store.clearSavedSettings();
                PA.showStatus("This browser blocked saving. Your key is kept for this tab only.", "warning", themePrefix);
                return;
            }
            if (invoke && syncKeys) {
                const idsToSync = syncKeys === "all" ? Object.keys(PROVIDER_META) : [syncKeys];
                store.syncKeyringKeys(idsToSync, () => {
                    PA.showStatus("Could not save API key to Windows Credential Manager.", "warning", themePrefix);
                });
            }
        }

        function bindProviderControls() {
            providerEl.addEventListener('change', () => {
                uiState.provider = normalizeProvider(providerEl.value).provider || "gemini";
                setKeyVisible(false);
                syncInputsFromState();
                persistIfRemembered();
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
        }

        function bindKeyField() {
            if (keyToggleBtn) {
                keyToggleBtn.addEventListener('click', () => {
                    setKeyVisible(keyEl.type === "password");
                });
            }

            keyEl.addEventListener('input', () => {
                const p = normalizeProvider(providerEl.value).provider || "gemini";
                dirtyKeys.add(p);
                uiState[keyField(p)] = keyEl.value;
                syncHasKeyAttr();
                persistIfRemembered(p);
            });
        }

        function bindPersistence() {
            rememberEl.addEventListener('change', () => {
                if (rememberEl.checked) {
                    persistIfRemembered("all");
                } else {
                    store.clearSavedSettings();
                    store.clearKeyringKeys();
                }
                syncHasKeyAttr();
            });

            forgetBtn.addEventListener('click', () => {
                for (const meta of Object.values(PROVIDER_META)) {
                    uiState[keyField(meta.id)] = "";
                    dirtyKeys.delete(meta.id);
                }
                keyEl.value = "";
                rememberEl.checked = false;
                store.clearSavedSettings();
                const hasDesktopKeyring = store.clearKeyringKeys();
                syncInputsFromState();
                PA.showStatus(
                    hasDesktopKeyring ? "Saved API keys removed from Windows Credential Manager." : "Saved API key removed from this browser.",
                    "info",
                    themePrefix
                );
            });
        }

        function bindTestConnection() {
            if (!testBtn) return;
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

        populateDesktopProviders();
        providerEl.value = uiState.provider;
        bindProviderControls();
        bindKeyField();
        bindPersistence();
        bindTestConnection();

        if (isDesktop) {
            store.loadDesktopKeyring({
                saved,
                legacyKeys,
                hasLegacyKeyProp,
                dirtyKeys,
                onLoaded(loaded) {
                    if (Object.keys(loaded).length > 0) {
                        rememberEl.checked = true;
                    }
                    syncInputsFromState();
                },
                onError() {
                    PA.showStatus("Could not load saved API keys from Windows Credential Manager.", "warning", themePrefix);
                }
            });
        }

        setKeyVisible(false);
        syncInputsFromState();
        if (resolved.warning) {
            PA.showStatus(resolved.warning, resolved.tone || "warning", themePrefix);
        }
    }

    PA.initApiSettings = initApiSettings;
})();
