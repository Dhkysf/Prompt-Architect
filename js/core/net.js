(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    const MAX_RATE_LIMIT_WAIT_MS = 15000;
    const UNKNOWN_RATE_LIMIT_WAIT_MS = 2000;
    const REQUEST_TIMEOUT_MS = 60000;

    function extractSecrets(options) {
        const secrets = [];
        const headers = options && options.headers;
        if (!headers) return secrets;
        for (const [k, v] of Object.entries(headers)) {
            const lk = k.toLowerCase();
            if ((lk === 'authorization' || lk === 'x-goog-api-key' || lk === 'x-api-key') && typeof v === 'string' && v.trim()) {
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
            .replace(/sk-or-v1-[0-9a-f]{10,}/gi, "[redacted]")
            .replace(/sk-ant-[A-Za-z0-9_-]{10,}/g, "[redacted]")
            .replace(/sk-proj-[A-Za-z0-9_-]{10,}/g, "[redacted]")
            .replace(/gsk_[A-Za-z0-9]{10,}/g, "[redacted]")
            .replace(/sk-[A-Za-z0-9]{20,}/g, "[redacted]");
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
        return `${PA._.getHostFromUrl(url)} did not return JSON (got ${contentType}). Check the Base URL. It usually ends with /v1.`;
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
                if (err instanceof TypeError && PA._.isLocalhostUrl(url)) {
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

    PA._.sanitizeErrorMessage = sanitizeErrorMessage;
    PA._.fetchWithRetry = fetchWithRetry;
})();
