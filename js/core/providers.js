(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    async function postGemini({ apiKey, model, payload, maxRetries }) {
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        return await PA._.fetchWithRetry(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify(payload)
        }, PA._.PROVIDER_META.gemini.label, maxRetries);
    }

    async function postOpenAICompat({ baseUrl, apiKey, keyHeader, payload, providerLabel, maxRetries }) {
        const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) {
            if (keyHeader === 'x-api-key') {
                headers['x-api-key'] = apiKey;
            } else {
                headers['Authorization'] = `Bearer ${apiKey}`;
            }
        }

        try {
            return await PA._.fetchWithRetry(`${cleanBaseUrl}/chat/completions`, {
                method: 'POST',
                headers,
                body: JSON.stringify(payload)
            }, providerLabel || PA._.PROVIDER_META.custom.label, maxRetries);
        } catch (err) {
            if (err instanceof TypeError && PA._.isLocalhostUrl(cleanBaseUrl)) {
                const displayUrl = PA._.formatUrlOriginPath ? PA._.formatUrlOriginPath(cleanBaseUrl) : cleanBaseUrl;
                if (PA._.isDesktopApp && PA._.isDesktopApp()) {
                    throw new Error(`Cannot reach ${displayUrl}. Is 9router (or your local gateway) running?`);
                }
                if (window.location && window.location.protocol === "file:") {
                    throw new Error("9router blocks pages opened as a file (Origin: null). Start node tools/serve.js and open http://localhost:8765/index.html, then enter your keys in API settings.");
                }
                throw new Error(`Cannot reach ${displayUrl}. Is 9router running? If it is, the browser blocked the request (CORS or local network permission): press F12 → Console for the exact reason.`);
            }
            throw err;
        }
    }

    async function postAnthropic({ baseUrl, apiKey, payload, providerLabel, maxRetries }) {
        return await PA._.fetchWithRetry(baseUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
            },
            body: JSON.stringify(payload)
        }, providerLabel || PA._.PROVIDER_META.anthropic.label, maxRetries);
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

    async function callOpenAICompat({ baseUrl, apiKey, keyHeader, jsonMode, model, systemPrompt, userPrompt, fieldNames, schemaName, providerLabel }) {
        const properties = {};
        fieldNames.forEach((name) => {
            properties[name] = { type: "string" };
        });

        const useJsonObject = jsonMode === "json_object";
        const effectiveSystem = useJsonObject
            ? `${systemPrompt}\nReply with JSON only as an object with these exact required keys: ${fieldNames.join(", ")}.`
            : systemPrompt;

        const payload = {
            model: model,
            stream: false,
            messages: [
                { role: "system", content: effectiveSystem },
                { role: "user", content: userPrompt }
            ],
            response_format: useJsonObject
                ? { type: "json_object" }
                : {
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

        const result = await postOpenAICompat({ baseUrl, apiKey, keyHeader, payload, providerLabel });

        const choice = result?.choices?.[0];
        const refusal = choice?.message?.refusal;
        if (typeof refusal === "string" && refusal.trim()) {
            throw new Error(`The model refused the request: ${PA._.sanitizeErrorMessage(refusal)}`);
        }
        if (choice?.finish_reason === "length") {
            throw new Error("The reply was cut off. Try again or shorten your idea.");
        }
        const content = choice?.message?.content;
        if (typeof content !== "string" || !content.trim()) {
            throw new Error("Received an empty response from the AI model.");
        }
        return content;
    }

    async function callAnthropic({ baseUrl, apiKey, model, systemPrompt, userPrompt, fieldNames, schemaName, providerLabel }) {
        const properties = {};
        fieldNames.forEach((name) => {
            properties[name] = { type: "string" };
        });
        const toolName = schemaName || "prompt_anatomy";

        const payload = {
            model,
            max_tokens: 4096,
            system: systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
            tools: [{
                name: toolName,
                description: "Return the structured prompt fields.",
                input_schema: {
                    type: "object",
                    properties,
                    required: fieldNames,
                    additionalProperties: false
                }
            }],
            tool_choice: { type: "tool", name: toolName }
        };

        const result = await postAnthropic({ baseUrl, apiKey, payload, providerLabel });
        const blocks = Array.isArray(result?.content) ? result.content : [];
        const toolBlock = blocks.find(b => b && b.type === "tool_use" && b.name === toolName)
            || blocks.find(b => b && b.type === "tool_use");
        if (!toolBlock || toolBlock.input == null) {
            if (result?.stop_reason === "max_tokens") {
                throw new Error("The reply was cut off. Try again or shorten your idea.");
            }
            throw new Error("Received an empty response from the AI model.");
        }
        return JSON.stringify(toolBlock.input);
    }

    function resolveRequestSettings(themePrefix) {
        const { provider, apiKey, model, baseUrl, customKeyHeader } = PA._.getActiveSettings();
        const meta = PA._.PROVIDER_META[provider];
        const desktop = Boolean(PA._.isDesktopApp && PA._.isDesktopApp());

        if (meta.desktopOnly && !desktop) {
            PA.showStatus(`${meta.label} is available in the desktop app only (browser CORS).`, "info", themePrefix);
            return null;
        }

        if (provider === "custom") {
            const validBaseUrl = PA._.validateCustomBaseUrl(baseUrl);
            if (!validBaseUrl) {
                PA.showStatus("Base URL must start with http:// or https:// (for example http://localhost:20128/v1)", "error", themePrefix);
                return null;
            }
            if (!model) {
                PA.showStatus(desktop ? "Please enter a model name in API settings." : "Please enter a model name in API settings or config.js.", "error", themePrefix);
                return null;
            }
            return { provider, kind: meta.kind, apiKey, keyHeader: customKeyHeader, jsonMode: meta.jsonMode, model, baseUrl: validBaseUrl, providerLabel: meta.label };
        }

        if (!apiKey) {
            PA.showStatus(desktop ? "Add your API key in API settings" : "Add your API key in API settings or config.js", "error", themePrefix);
            return null;
        }

        const resolvedModel = model || meta.defaultModel || "";
        if (!resolvedModel) {
            PA.showStatus(desktop ? "Please enter a model name in API settings." : "Please enter a model name in API settings or config.js.", "error", themePrefix);
            return null;
        }

        return {
            provider,
            kind: meta.kind,
            apiKey,
            keyHeader: meta.keyHeader,
            jsonMode: meta.jsonMode,
            model: resolvedModel,
            baseUrl: meta.baseUrl,
            providerLabel: meta.label
        };
    }

    async function testConnection(themePrefix = 'claude') {
        if (PA._.waitForSettingsReady) {
            await PA._.waitForSettingsReady();
        }
        const req = resolveRequestSettings(themePrefix);
        if (!req) return false;

        try {
            if (req.kind === "gemini") {
                await postGemini({
                    apiKey: req.apiKey,
                    model: req.model,
                    payload: {
                        contents: [{ parts: [{ text: "ping" }] }],
                        generationConfig: { maxOutputTokens: 1 }
                    },
                    maxRetries: 0
                });
            } else if (req.kind === "anthropic") {
                await postAnthropic({
                    baseUrl: req.baseUrl,
                    apiKey: req.apiKey,
                    payload: {
                        model: req.model,
                        max_tokens: 1,
                        messages: [{ role: "user", content: "ping" }]
                    },
                    providerLabel: req.providerLabel,
                    maxRetries: 0
                });
            } else {
                const tokenLimit = (req.provider === "openai" || req.provider === "xai")
                    ? { max_completion_tokens: 1 }
                    : { max_tokens: 1 };
                await postOpenAICompat({
                    baseUrl: req.baseUrl,
                    apiKey: req.apiKey,
                    keyHeader: req.keyHeader,
                    payload: Object.assign({
                        model: req.model,
                        stream: false,
                        messages: [{ role: "user", content: "ping" }]
                    }, tokenLimit),
                    providerLabel: req.providerLabel,
                    maxRetries: 0
                });
            }
            PA.showStatus(`Connected to ${req.providerLabel} (${req.model})`, "success", themePrefix);
            return true;
        } catch (err) {
            PA.showStatus(err && err.message ? err.message : "Connection test failed.", "error", themePrefix);
            return false;
        }
    }

    async function generateStructuredPrompt({ systemPrompt, userPrompt, fieldNames, schemaName, themePrefix }) {
        if (PA._.waitForSettingsReady) {
            await PA._.waitForSettingsReady();
        }
        const req = resolveRequestSettings(themePrefix);
        if (!req) return null;

        let rawText;
        if (req.kind === "gemini") {
            rawText = await callGemini({ apiKey: req.apiKey, model: req.model, systemPrompt, userPrompt, fieldNames });
        } else if (req.kind === "anthropic") {
            rawText = await callAnthropic({ baseUrl: req.baseUrl, apiKey: req.apiKey, model: req.model, systemPrompt, userPrompt, fieldNames, schemaName, providerLabel: req.providerLabel });
        } else {
            rawText = await callOpenAICompat({ baseUrl: req.baseUrl, apiKey: req.apiKey, keyHeader: req.keyHeader, jsonMode: req.jsonMode, model: req.model, systemPrompt, userPrompt, fieldNames, schemaName, providerLabel: req.providerLabel });
        }

        return PA._.validateStructuredResponse(rawText, fieldNames);
    }

    PA.testConnection = testConnection;
    PA.generateStructuredPrompt = generateStructuredPrompt;
})();
