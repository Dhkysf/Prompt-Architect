(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    const STORAGE_KEY = "pa_api_settings_v1";

    const uiState = {
        provider: null,
        customBaseUrl: "",
        customKeyHeader: ""
    };

    for (const meta of Object.values(PA._.PROVIDER_META)) {
        uiState[PA._.keyField(meta.id)] = "";
        uiState[PA._.modelField(meta.id)] = "";
    }

    const keyringKeys = {};
    let keyringChain = Promise.resolve();
    let forgetEpoch = 0;

    function getConfig() {
        return Object.assign({}, PA._.DEFAULT_CONFIG, window.PA_CONFIG || {});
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
            for (const key of Object.keys(PA._.DEFAULT_CONFIG)) {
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
        const { provider } = PA._.resolveProvider(uiState.provider, saved.provider, cfg.provider);
        const kf = PA._.keyField(provider);
        const mf = PA._.modelField(provider);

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
            || PA._.DEFAULT_CONFIG.customBaseUrl;
        const customKeyHeader = PA._.normalizeKeyHeader(uiState.customKeyHeader)
            || PA._.normalizeKeyHeader(saved.customKeyHeader)
            || PA._.normalizeKeyHeader(cfg.customKeyHeader)
            || PA._.DEFAULT_CONFIG.customKeyHeader;

        return { provider, apiKey, model, baseUrl, customKeyHeader };
    }

    function syncKeyringKeys(idsToSync, onError) {
        const invoke = getTauriInvoke();
        if (!invoke) return;
        const epoch = forgetEpoch;
        enqueueKeyring(async () => {
            if (forgetEpoch !== epoch) return;
            for (const id of idsToSync) {
                if (forgetEpoch !== epoch) return;
                const kf = PA._.keyField(id);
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
            if (forgetEpoch === epoch && typeof onError === "function") {
                onError();
            }
        });
    }

    function clearKeyringKeys() {
        forgetEpoch += 1;
        for (const meta of Object.values(PA._.PROVIDER_META)) {
            delete keyringKeys[PA._.keyField(meta.id)];
        }
        const invoke = getTauriInvoke();
        if (invoke) {
            enqueueKeyring(async () => {
                for (const id of Object.keys(PA._.PROVIDER_META)) {
                    await invoke("secret_delete", { id });
                    delete keyringKeys[PA._.keyField(id)];
                }
            }).catch(() => {});
        }
        return Boolean(invoke);
    }

    function loadDesktopKeyring({ saved, legacyKeys, hasLegacyKeyProp, dirtyKeys, onLoaded, onError }) {
        const invoke = getTauriInvoke();
        if (!invoke) return;
        const startEpoch = forgetEpoch;
        enqueueKeyring(async () => {
            let loaded = {};
            try {
                loaded = (await invoke("secrets_load", { ids: Object.keys(PA._.PROVIDER_META) })) || {};
            } catch (_) {
                if (forgetEpoch === startEpoch && typeof onError === "function") {
                    onError();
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
            for (const meta of Object.values(PA._.PROVIDER_META)) {
                const kf = PA._.keyField(meta.id);
                const val = typeof loaded[meta.id] === "string" ? loaded[meta.id] : "";
                if (val) {
                    keyringKeys[kf] = val;
                    if (!dirtyKeys.has(meta.id)) {
                        uiState[kf] = val;
                    }
                }
            }
            if (typeof onLoaded === "function") {
                onLoaded(loaded);
            }
        }).catch(() => {});
    }

    PA._.getActiveSettings = getActiveSettings;
    PA._.waitForSettingsReady = () => keyringChain;
    PA._.settingsStore = {
        uiState,
        keyringKeys,
        getConfig,
        getTauriInvoke,
        stripSecretKeys,
        readSavedSettings,
        writeSavedSettings,
        clearSavedSettings,
        syncKeyringKeys,
        clearKeyringKeys,
        loadDesktopKeyring
    };
})();
