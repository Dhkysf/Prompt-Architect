const assert = require("assert");
const { createHarness: createBaseHarness, makeResponse, geminiOk, openAiOk, anthropicOk } = require("../helpers/harness");

function createHarness(configOverrides = {}, saved = null) {
    return createBaseHarness({
        config: Object.assign({
            provider: "gemini",
            geminiApiKey: "test-gemini-key",
            geminiModel: "gemini-3-flash-preview",
            openrouterApiKey: "test-openrouter-key",
            openrouterModel: "test/model",
            customBaseUrl: "http://localhost:20128/v1",
            customApiKey: "",
            customModel: "test-model"
        }, configOverrides),
        saved
    });
}

const cases = [
    ["429 + Retry-After: 3 -> waits 3 s, 2 calls", async () => {
        const h = createHarness();
        h.setResponder(async (_url, _opts, callNum) => {
            if (callNum === 1) {
                return makeResponse({
                    ok: false,
                    status: 429,
                    headers: { "Retry-After": "3" },
                    jsonBody: { error: { message: "Too many requests" } }
                });
            }
            return geminiOk();
        });
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests.length, 2);
        assert.deepEqual(h.recordedDelays, [3000]);

        const hDate = createHarness();
        const futureDate = new Date(Date.now() + 4000).toUTCString();
        hDate.setResponder(async (_url, _opts, callNum) => {
            if (callNum === 1) {
                return makeResponse({
                    ok: false,
                    status: 429,
                    headers: { "Retry-After": futureDate },
                    jsonBody: { error: { message: "Too many requests" } }
                });
            }
            return geminiOk();
        });
        const resDate = await hDate.runGenerate();
        assert.deepEqual(resDate, { role: "R", task: "T" });
        assert.strictEqual(hDate.fetchRequests.length, 2);
        assert.strictEqual(hDate.recordedDelays.length, 1);
        assert.ok(hDate.recordedDelays[0] > 0 && hDate.recordedDelays[0] <= 15000);
    }],
    ["429 + Gemini retryDelay '5s' -> waits 5 s, 2 calls", async () => {
        const h = createHarness();
        h.setResponder(async (_url, _opts, callNum) => {
            if (callNum === 1) {
                return makeResponse({
                    ok: false,
                    status: 429,
                    jsonBody: {
                        error: {
                            message: "Quota exceeded",
                            details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "5s" }]
                        }
                    }
                });
            }
            return geminiOk();
        });
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests.length, 2);
        assert.deepEqual(h.recordedDelays, [5000]);
    }],
    ["429 + retryDelay '40s' -> 1 call, 'about 40 s' in message", async () => {
        const h = createHarness();
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 429,
            jsonBody: {
                error: {
                    message: "Quota exceeded",
                    details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "40s" }]
                }
            }
        }));
        await assert.rejects(
            () => h.runGenerate(),
            /Rate limited by Gemini\. Try again in about 40 s\./
        );
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.deepEqual(h.recordedDelays, []);

        const h404 = createHarness({ provider: "custom" });
        h404.setResponder(async () => makeResponse({
            ok: false,
            status: 404,
            headers: { "content-type": "text/html" },
            jsonError: new SyntaxError("Unexpected token '<'")
        }));
        await assert.rejects(
            () => h404.runGenerate(),
            /HTTP 404: .*did not return JSON/
        );
        assert.strictEqual(h404.fetchRequests.length, 1);
        assert.deepEqual(h404.recordedDelays, []);
    }],
    ["429 with no info -> 2 calls, then daily-limit message", async () => {
        const h = createHarness();
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 429,
            jsonBody: { error: { message: "Resource exhausted" } }
        }));
        await assert.rejects(
            () => h.runGenerate(),
            /Rate limited by Gemini\. Wait a minute and try again\. On the free tier you may have hit the daily limit\./
        );
        assert.strictEqual(h.fetchRequests.length, 2);
        assert.deepEqual(h.recordedDelays, [2000]);
    }],
    ["503 -> backoff up to max", async () => {
        const h = createHarness();
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 503,
            jsonBody: { error: { message: "Service unavailable" } }
        }));
        await assert.rejects(
            () => h.runGenerate(),
            /Service unavailable/
        );
        assert.strictEqual(h.fetchRequests.length, 4);
        assert.deepEqual(h.recordedDelays, [1000, 2000, 4000]);
    }],
    ["200 OK text/html -> 1 call, 'did not return JSON'", async () => {
        const h = createHarness({ provider: "custom" });
        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
            jsonError: new SyntaxError("Unexpected token '<'")
        }));
        await assert.rejects(
            () => h.runGenerate(),
            /localhost:20128 did not return JSON \(got text\/html\)\. Check the Base URL\. It usually ends with \/v1\./
        );
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.deepEqual(h.recordedDelays, []);

        const h404 = createHarness({ provider: "custom" });
        h404.setResponder(async () => makeResponse({
            ok: false,
            status: 404,
            headers: { "content-type": "text/html" },
            jsonError: new SyntaxError("Unexpected token '<'")
        }));
        await assert.rejects(
            () => h404.runGenerate(),
            /HTTP 404: .*did not return JSON/
        );
        assert.strictEqual(h404.fetchRequests.length, 1);
        assert.deepEqual(h404.recordedDelays, []);
    }],
    ["401 -> 1 call and never leaks API key", async () => {
        const secretKey = "sk-test-1234567890abcdef";
        const h = createHarness({ provider: "openrouter", openrouterApiKey: secretKey });
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 401,
            jsonBody: { error: { message: `Invalid key Bearer ${secretKey}` } }
        }));
        let caught = null;
        try {
            await h.runGenerate();
        } catch (err) {
            caught = err;
        }
        assert.ok(caught, "Expected 401 to throw");
        assert.strictEqual(caught.message.includes(secretKey), false);
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.deepEqual(h.recordedDelays, []);

        const h404 = createHarness({ provider: "custom" });
        h404.setResponder(async () => makeResponse({
            ok: false,
            status: 404,
            headers: { "content-type": "text/html" },
            jsonError: new SyntaxError("Unexpected token '<'")
        }));
        await assert.rejects(
            () => h404.runGenerate(),
            /HTTP 404: .*did not return JSON/
        );
        assert.strictEqual(h404.fetchRequests.length, 1);
        assert.deepEqual(h404.recordedDelays, []);
    }],
    ["bad base URLs 'localhost:20128/v1' and 'ftp://x' -> 0 calls, banner", async () => {
        for (const badUrl of ["localhost:20128/v1", "ftp://x"]) {
            const h = createHarness({ provider: "custom", customBaseUrl: badUrl });
            const res = await h.runGenerate();
            assert.strictEqual(res, null);
            assert.strictEqual(h.fetchRequests.length, 0);
            assert.match(
                h.elements.statusMessage.textContent,
                /Base URL must start with http:\/\/ or https:\/\/ \(for example http:\/\/localhost:20128\/v1\)/
            );
        }

        const hTrim = createHarness({ provider: "custom", customBaseUrl: "  http://localhost:20128/v1///  " });
        hTrim.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
        }));
        const resTrim = await hTrim.runGenerate();
        assert.deepEqual(resTrim, { role: "R", task: "T" });
        assert.strictEqual(hTrim.fetchRequests[0].url, "http://localhost:20128/v1/chat/completions");
    }],
    ["provider 'OpenRouter' -> openrouter", async () => {
        const h = createHarness({
            provider: "OpenRouter",
            geminiApiKey: "test-gemini-only",
            openrouterApiKey: "test-openrouter-only"
        });
        h.window.PA.initApiSettings("claude");
        assert.strictEqual(h.elements["pa-provider"].value, "openrouter");
        assert.strictEqual(h.elements.statusMessage.textContent, "");

        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
        }));
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests[0].url, "https://openrouter.ai/api/v1/chat/completions");
        assert.strictEqual(h.fetchRequests[0].options.headers.Authorization, "Bearer test-openrouter-only");
    }],
    ["provider 'foo' -> gemini + warning", async () => {
        const h = createHarness({
            provider: "foo",
            geminiApiKey: "test-gemini-only",
            openrouterApiKey: "test-openrouter-only"
        });
        h.window.PA.initApiSettings("claude");
        assert.strictEqual(h.elements["pa-provider"].value, "gemini");
        assert.strictEqual(
            h.elements.statusMessage.textContent,
            "Unknown provider 'foo' in config.js, using Gemini"
        );

        h.setResponder(async () => geminiOk());
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.match(h.fetchRequests[0].url, /^https:\/\/generativelanguage\.googleapis\.com\//);
        assert.strictEqual(h.fetchRequests[0].options.headers["x-goog-api-key"], "test-gemini-only");
    }],
    ["testConnection: missing key -> 0 calls, error banner", async () => {
        const h = createHarness({ provider: "gemini", geminiApiKey: "" });
        h.window.PA.initApiSettings("claude");
        const ok = await h.window.PA.testConnection("claude");
        assert.strictEqual(ok, false);
        assert.strictEqual(h.fetchRequests.length, 0);
        assert.match(h.elements.statusMessage.textContent, /Add your API key/);
    }],
    ["testConnection: Gemini success -> maxOutputTokens 1, key in header, success banner", async () => {
        const h = createHarness({ provider: "gemini", geminiApiKey: "test-gemini-conn" });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => geminiOk());
        const ok = await h.window.PA.testConnection("claude");
        assert.strictEqual(ok, true);
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.strictEqual(h.fetchRequests[0].options.headers["x-goog-api-key"], "test-gemini-conn");
        const body = JSON.parse(h.fetchRequests[0].options.body);
        assert.strictEqual(body.generationConfig.maxOutputTokens, 1);
        assert.strictEqual(body.contents[0].parts[0].text, "ping");
        assert.strictEqual(h.elements.statusMessage.textContent, "Connected to Gemini (gemini-3-flash-preview)");
    }],
    ["testConnection: custom 401 -> 1 call, error banner without key", async () => {
        const secretKey = "sk-custom-secret-9876";
        const h = createHarness({ provider: "custom", customApiKey: secretKey, customModel: "m" });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 401,
            jsonBody: { error: { message: `Unauthorized Bearer ${secretKey}` } }
        }));
        const ok = await h.window.PA.testConnection("claude");
        assert.strictEqual(ok, false);
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.strictEqual(h.elements.statusMessage.textContent.includes(secretKey), false);
        assert.match(h.elements.statusMessage.textContent, /Unauthorized/);
    }],
    ["testConnection: Gemini 200 MAX_TOKENS with no text -> success banner", async () => {
        const h = createHarness({ provider: "gemini", geminiApiKey: "test-gemini-thinking" });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { candidates: [{ finishReason: "MAX_TOKENS" }] }
        }));
        const ok = await h.window.PA.testConnection("claude");
        assert.strictEqual(ok, true);
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.strictEqual(h.elements.statusMessage.textContent, "Connected to Gemini (gemini-3-flash-preview)");
    }],
    ["testConnection: 429 -> 1 call, no retry", async () => {
        const h = createHarness({ provider: "gemini", geminiApiKey: "test-gemini-429" });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 429,
            jsonBody: { error: { message: "Resource exhausted" } }
        }));
        const ok = await h.window.PA.testConnection("claude");
        assert.strictEqual(ok, false);
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.deepEqual(h.recordedDelays, []);
        assert.match(h.elements.statusMessage.textContent, /Rate limited by Gemini/);
    }],
    ["custom + key + default -> x-api-key set and NO Authorization (generate + testConnection)", async () => {
        const secretKey = "sk-custom-xapi-1234";
        const h = createHarness({ provider: "custom", customApiKey: secretKey, customModel: "m" });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
        }));
        await h.runGenerate();
        const genHeaders = h.fetchRequests[0].options.headers;
        const genHeaderKeys = Object.keys(genHeaders).map(k => k.toLowerCase());
        assert.strictEqual(genHeaders["x-api-key"], secretKey);
        assert.strictEqual(genHeaderKeys.includes("authorization"), false);

        await h.window.PA.testConnection("claude");
        const testHeaders = h.fetchRequests[1].options.headers;
        const testHeaderKeys = Object.keys(testHeaders).map(k => k.toLowerCase());
        assert.strictEqual(testHeaders["x-api-key"], secretKey);
        assert.strictEqual(testHeaderKeys.includes("authorization"), false);
    }],
    ["custom + key + customKeyHeader 'authorization' -> Authorization: Bearer and NO x-api-key", async () => {
        const secretKey = "sk-custom-bearer-5678";
        const h = createHarness({
            provider: "custom",
            customApiKey: secretKey,
            customModel: "m",
            customKeyHeader: "authorization"
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
        }));
        await h.runGenerate();
        const headers = h.fetchRequests[0].options.headers;
        const headerKeys = Object.keys(headers).map(k => k.toLowerCase());
        assert.strictEqual(headers.Authorization, `Bearer ${secretKey}`);
        assert.strictEqual(headerKeys.includes("x-api-key"), false);
    }],
    ["custom + empty key -> neither x-api-key nor Authorization", async () => {
        const h = createHarness({
            provider: "custom",
            customApiKey: "",
            customModel: "m",
            customKeyHeader: "x-api-key"
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
        }));
        await h.runGenerate();
        const headerKeys = Object.keys(h.fetchRequests[0].options.headers).map(k => k.toLowerCase());
        assert.strictEqual(headerKeys.includes("x-api-key"), false);
        assert.strictEqual(headerKeys.includes("authorization"), false);
    }],
    ["OpenRouter + key (even with customKeyHeader 'x-api-key') -> still Authorization: Bearer", async () => {
        const secretKey = "sk-or-still-bearer-9999";
        const h = createHarness({
            provider: "openrouter",
            openrouterApiKey: secretKey,
            openrouterModel: "test/model",
            customKeyHeader: "x-api-key"
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: '{"role":"R","task":"T"}' } }] }
        }));
        await h.runGenerate();
        const headers = h.fetchRequests[0].options.headers;
        const headerKeys = Object.keys(headers).map(k => k.toLowerCase());
        assert.strictEqual(headers.Authorization, `Bearer ${secretKey}`);
        assert.strictEqual(headerKeys.includes("x-api-key"), false);
    }],
    ["custom localhost TypeError with key -> new CORS/F12 message without key", async () => {
        const secretKey = "sk-custom-typeerr-secret";
        const h = createHarness({
            provider: "custom",
            customBaseUrl: "http://localhost:20128/v1",
            customApiKey: secretKey,
            customModel: "m"
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => { throw new TypeError("Failed to fetch"); });
        let caught = null;
        try {
            await h.runGenerate();
        } catch (err) {
            caught = err;
        }
        assert.ok(caught, "Expected TypeError to reject");
        assert.strictEqual(
            caught.message,
            "Cannot reach http://localhost:20128/v1. Is 9router running? If it is, the browser blocked the request (CORS or local network permission): press F12 → Console for the exact reason."
        );
        assert.strictEqual(caught.message.includes(secretKey), false);
    }],
    ["custom localhost TypeError on file:// -> 9router origin-block message without key", async () => {
        const secretKey = "sk-custom-file-secret";
        const h = createHarness({
            provider: "custom",
            customBaseUrl: "http://localhost:20128/v1",
            customApiKey: secretKey,
            customModel: "m"
        });
        h.window.location = { protocol: "file:" };
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => { throw new TypeError("Failed to fetch"); });
        let caught = null;
        try {
            await h.runGenerate();
        } catch (err) {
            caught = err;
        }
        assert.ok(caught, "Expected TypeError to reject");
        assert.strictEqual(
            caught.message,
            "9router blocks pages opened as a file (Origin: null). Start node tools/serve.js and open http://localhost:8765/index.html, then enter your keys in API settings."
        );
        assert.strictEqual(caught.message.includes(secretKey), false);
    }],
    ["custom localhost TypeError on http:// -> Cannot reach message without key", async () => {
        const secretKey = "sk-custom-http-secret";
        const h = createHarness({
            provider: "custom",
            customBaseUrl: "http://localhost:20128/v1",
            customApiKey: secretKey,
            customModel: "m"
        });
        h.window.location = { protocol: "http:" };
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => { throw new TypeError("Failed to fetch"); });
        let caught = null;
        try {
            await h.runGenerate();
        } catch (err) {
            caught = err;
        }
        assert.ok(caught, "Expected TypeError to reject");
        assert.strictEqual(
            caught.message,
            "Cannot reach http://localhost:20128/v1. Is 9router running? If it is, the browser blocked the request (CORS or local network permission): press F12 → Console for the exact reason."
        );
        assert.strictEqual(caught.message.includes(secretKey), false);
    }],
    ["custom 401 echoing raw x-api-key -> redacts key", async () => {
        const secretKey = "raw-xapi-secret-4321";
        const h = createHarness({
            provider: "custom",
            customApiKey: secretKey,
            customModel: "m"
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => makeResponse({
            ok: false,
            status: 401,
            jsonBody: { error: { message: `Invalid x-api-key ${secretKey}` } }
        }));
        let caught = null;
        try {
            await h.runGenerate();
        } catch (err) {
            caught = err;
        }
        assert.ok(caught, "Expected 401 to throw");
        assert.strictEqual(caught.message.includes(secretKey), false);
    }],
    ["Anthropic: exact headers, tool_choice, tool_use input validated, testConnection max_tokens 1", async () => {
        const secretKey = "test-anthropic-key";
        const h = createHarness({
            provider: "anthropic",
            anthropicApiKey: secretKey,
            anthropicModel: "claude-sonnet-5-5"
        });
        h.window.PA.initApiSettings("claude");
        h.setResponder(async () => anthropicOk());
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests.length, 1);
        assert.strictEqual(h.fetchRequests[0].url, "https://api.anthropic.com/v1/messages");

        const headers = h.fetchRequests[0].options.headers;
        assert.strictEqual(headers["Content-Type"], "application/json");
        assert.strictEqual(headers["x-api-key"], secretKey);
        assert.strictEqual(headers["anthropic-version"], "2023-06-01");
        assert.strictEqual(headers["anthropic-dangerous-direct-browser-access"], "true");
        assert.strictEqual(Object.keys(headers).some(k => k.toLowerCase() === "authorization"), false);

        const body = JSON.parse(h.fetchRequests[0].options.body);
        assert.strictEqual(body.model, "claude-sonnet-5-5");
        assert.strictEqual(body.max_tokens, 4096);
        assert.strictEqual(body.system, "s");
        assert.deepEqual(body.messages, [{ role: "user", content: "u" }]);
        assert.strictEqual(body.tools.length, 1);
        assert.strictEqual(body.tools[0].name, "test_schema");
        assert.deepEqual(body.tools[0].input_schema.required, ["role", "task"]);
        assert.strictEqual(body.tools[0].input_schema.additionalProperties, false);
        assert.deepEqual(body.tool_choice, { type: "tool", name: "test_schema" });

        h.setResponder(async () => makeResponse({ ok: true, status: 200, jsonBody: { content: [{ type: "text", text: "ok" }] } }));
        const ok = await h.window.PA.testConnection("claude");
        assert.strictEqual(ok, true);
        const testBody = JSON.parse(h.fetchRequests[1].options.body);
        assert.strictEqual(testBody.max_tokens, 1);
        assert.strictEqual(testBody.tools, undefined);
        assert.strictEqual(h.elements.statusMessage.textContent, "Connected to Anthropic (Claude) (claude-sonnet-5-5)");
    }],
    ["Anthropic: incomplete tool_use input fails shared validator; 401 redacts key; 529 retries", async () => {
        const secretKey = "sk-ant-" + "a".repeat(24);
        const h = createHarness({
            provider: "anthropic",
            anthropicApiKey: secretKey,
            anthropicModel: "claude-sonnet-5-5"
        });
        h.window.PA.initApiSettings("claude");

        h.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { content: [{ type: "tool_use", name: "test_schema", input: { role: "R" } }] }
        }));
        await assert.rejects(
            () => h.runGenerate(),
            /The model reply is missing: task\. Your fields were not changed\./
        );

        h.setResponder(async () => makeResponse({
            ok: false,
            status: 401,
            jsonBody: { type: "error", error: { message: `Invalid x-api-key ${secretKey}` } }
        }));
        let err401 = null;
        try {
            await h.runGenerate();
        } catch (err) {
            err401 = err;
        }
        assert.ok(err401);
        assert.strictEqual(err401.message.includes(secretKey), false);

        h.fetchRequests.length = 0;
        h.recordedDelays.length = 0;
        h.setResponder(async (_url, _opts, callNum) => {
            if (callNum === 1) {
                return makeResponse({ ok: false, status: 529, jsonBody: { type: "error", error: { message: "Overloaded" } } });
            }
            return anthropicOk();
        });
        const res = await h.runGenerate();
        assert.deepEqual(res, { role: "R", task: "T" });
        assert.strictEqual(h.fetchRequests.length, 2);
        assert.deepEqual(h.recordedDelays, [1000]);

        h.fetchRequests.length = 0;
        h.recordedDelays.length = 0;
        h.setResponder(async () => makeResponse({ ok: false, status: 529, jsonBody: { type: "error", error: { message: "Overloaded" } } }));
        await assert.rejects(() => h.runGenerate(), /Overloaded/);
        assert.strictEqual(h.fetchRequests.length, 4);
        assert.deepEqual(h.recordedDelays, [1000, 2000, 4000]);
    }],
    ["OpenAI -> /v1/chat/completions + Bearer + json_schema; DeepSeek -> json_object + key list in system prompt", async () => {
        const hOpenAi = createHarness({
            provider: "openai",
            openaiApiKey: "test-openai-key",
            openaiModel: "gpt-4o-mini"
        });
        hOpenAi.window.PA.initApiSettings("claude");
        hOpenAi.setResponder(async () => openAiOk());
        const resOpenAi = await hOpenAi.runGenerate();
        assert.deepEqual(resOpenAi, { role: "R", task: "T" });
        assert.strictEqual(hOpenAi.fetchRequests[0].url, "https://api.openai.com/v1/chat/completions");
        assert.strictEqual(hOpenAi.fetchRequests[0].options.headers.Authorization, "Bearer test-openai-key");
        assert.strictEqual(Object.keys(hOpenAi.fetchRequests[0].options.headers).some(k => k.toLowerCase() === "x-api-key"), false);
        const openAiBody = JSON.parse(hOpenAi.fetchRequests[0].options.body);
        assert.strictEqual(openAiBody.response_format.type, "json_schema");
        assert.strictEqual(openAiBody.response_format.json_schema.strict, true);
        assert.strictEqual(openAiBody.response_format.json_schema.schema.additionalProperties, false);

        const hDeepSeek = createHarness({
            provider: "deepseek",
            deepseekApiKey: "test-deepseek-key",
            deepseekModel: "deepseek-chat"
        });
        hDeepSeek.window.PA.initApiSettings("claude");
        hDeepSeek.setResponder(async () => openAiOk());
        const resDeepSeek = await hDeepSeek.runGenerate();
        assert.deepEqual(resDeepSeek, { role: "R", task: "T" });
        assert.strictEqual(hDeepSeek.fetchRequests[0].url, "https://api.deepseek.com/chat/completions");
        assert.strictEqual(hDeepSeek.fetchRequests[0].options.headers.Authorization, "Bearer test-deepseek-key");
        const deepSeekBody = JSON.parse(hDeepSeek.fetchRequests[0].options.body);
        assert.deepEqual(deepSeekBody.response_format, { type: "json_object" });
        assert.ok(deepSeekBody.messages[0].content.includes("Reply with JSON only"));
        assert.ok(deepSeekBody.messages[0].content.includes("role, task"));
    }],
    ["Groq, Mistral, Together, Cerebras: preset URLs, Bearer, json_schema, and missing model banner", async () => {
        const presets = [
            ["groq", "https://api.groq.com/openai/v1/chat/completions", "openai/gpt-oss-120b"],
            ["mistral", "https://api.mistral.ai/v1/chat/completions", "mistral-small-latest"],
            ["together", "https://api.together.xyz/v1/chat/completions", "meta-llama/Llama-3.3-70B-Instruct-Turbo"],
            ["cerebras", "https://api.cerebras.ai/v1/chat/completions", "gpt-oss-120b"]
        ];
        for (const [id, expectedUrl, model] of presets) {
            const hNoModel = createHarness({ provider: id, [`${id}ApiKey`]: `k-${id}`, [`${id}Model`]: "" });
            hNoModel.window.PA.initApiSettings("claude");
            const resEmpty = await hNoModel.runGenerate();
            assert.strictEqual(resEmpty, null);
            assert.strictEqual(hNoModel.fetchRequests.length, 0);
            assert.match(hNoModel.elements.statusMessage.textContent, /Please enter a model name/);

            const h = createHarness({ provider: id, [`${id}ApiKey`]: `k-${id}`, [`${id}Model`]: model });
            h.window.PA.initApiSettings("claude");
            h.setResponder(async () => openAiOk());
            const res = await h.runGenerate();
            assert.deepEqual(res, { role: "R", task: "T" });
            assert.strictEqual(h.fetchRequests[0].url, expectedUrl);
            assert.strictEqual(h.fetchRequests[0].options.headers.Authorization, `Bearer k-${id}`);
            assert.strictEqual(JSON.parse(h.fetchRequests[0].options.body).response_format.type, "json_schema");
        }
    }],
    ["cross-provider key isolation: each provider sends only its own key", async () => {
        const cfg = { provider: "gemini" };
        const hInit = createHarness();
        const metas = Object.values(hInit.window.PA._.PROVIDER_META).filter(m => !m.desktopOnly);
        for (const meta of metas) {
            cfg[`${meta.id}ApiKey`] = `unique-key-${meta.id}`;
            cfg[`${meta.id}Model`] = `unique-model-${meta.id}`;
        }
        const h = createHarness(cfg);
        h.window.PA.initApiSettings("claude");
        h.setResponder(async (url) => {
            if (url.includes("generativelanguage.googleapis.com")) return geminiOk();
            if (url.includes("api.anthropic.com")) return anthropicOk();
            return openAiOk();
        });

        for (const meta of metas) {
            h.elements["pa-provider"].value = meta.id;
            h.elements["pa-provider"].dispatch("change");
            const beforeCount = h.fetchRequests.length;
            await h.runGenerate();
            const req = h.fetchRequests[beforeCount];
            const serialized = JSON.stringify({ url: req.url, headers: req.options.headers });
            assert.ok(serialized.includes(`unique-key-${meta.id}`), `Expected key for ${meta.id}`);
            for (const other of metas) {
                if (other.id !== meta.id) {
                    assert.strictEqual(
                        serialized.includes(`unique-key-${other.id}`),
                        false,
                        `${meta.id} leaked key from ${other.id}`
                    );
                }
            }
        }
    }],
    ["customBaseUrl rejects userinfo, query, and hash; echoed URLs are origin + path only", async () => {
        const badUrls = [
            "http://user:pass@localhost:20128/v1",
            "http://@localhost:20128/v1",
            "http://localhost:20128/v1?key=secret",
            "http://localhost:20128/v1?",
            "http://localhost:20128/v1#frag",
            "http://localhost:20128/v1#"
        ];
        for (const badUrl of badUrls) {
            const h = createHarness({ provider: "custom", customBaseUrl: badUrl, customModel: "m" });
            const res = await h.runGenerate();
            assert.strictEqual(res, null);
            assert.strictEqual(h.fetchRequests.length, 0);
            assert.match(
                h.elements.statusMessage.textContent,
                /Base URL must start with http:\/\/ or https:\/\//
            );
        }
    }],
    ["callOpenAICompat surfaces refusal and finish_reason length as clear errors", async () => {
        const hRefusal = createHarness({ provider: "openai", openaiApiKey: "test-openai-key", openaiModel: "gpt-4o-mini" });
        hRefusal.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ message: { content: null, refusal: "I cannot assist with that." } }] }
        }));
        await assert.rejects(
            () => hRefusal.runGenerate(),
            /refused.*I cannot assist with that\./i
        );
        assert.strictEqual(hRefusal.fetchRequests.length, 1);

        for (const partial of ['{"role":"R"', ""]) {
            const hLen = createHarness({ provider: "openai", openaiApiKey: "test-openai-key", openaiModel: "gpt-4o-mini" });
            hLen.setResponder(async () => makeResponse({
                ok: true,
                status: 200,
                jsonBody: { choices: [{ finish_reason: "length", message: { content: partial } }] }
            }));
            await assert.rejects(
                () => hLen.runGenerate(),
                /The reply was cut off\. Try again or shorten your idea\./
            );
            assert.strictEqual(hLen.fetchRequests.length, 1);
        }
    }],
    ["testConnection: openai uses max_completion_tokens; other OpenAI-compat use max_tokens", async () => {
        const hOpenAi = createHarness({ provider: "openai", openaiApiKey: "test-openai-key", openaiModel: "o3-mini" });
        hOpenAi.window.PA.initApiSettings("claude");
        hOpenAi.setResponder(async () => makeResponse({
            ok: true,
            status: 200,
            jsonBody: { choices: [{ finish_reason: "length", message: { content: "" } }] }
        }));
        const okOpenAi = await hOpenAi.window.PA.testConnection("claude");
        assert.strictEqual(okOpenAi, true);
        const openAiBody = JSON.parse(hOpenAi.fetchRequests[0].options.body);
        assert.strictEqual(openAiBody.max_completion_tokens, 1);
        assert.strictEqual(openAiBody.max_tokens, undefined);
        assert.strictEqual(hOpenAi.elements.statusMessage.textContent, "Connected to OpenAI (o3-mini)");

        for (const [provider, extra] of [["openrouter", {}], ["custom", { customModel: "m" }]]) {
            const hOther = createHarness(Object.assign({ provider }, extra));
            hOther.window.PA.initApiSettings("claude");
            hOther.setResponder(async () => openAiOk());
            const okOther = await hOther.window.PA.testConnection("claude");
            assert.strictEqual(okOther, true);
            const otherBody = JSON.parse(hOther.fetchRequests[0].options.body);
            assert.strictEqual(otherBody.max_tokens, 1);
            assert.strictEqual(otherBody.max_completion_tokens, undefined);
        }
    }],
    ["desktop xai and fireworks: Bearer, json_schema, invoke http_request, testConnection, key redaction", async () => {
        const casesDesktop = [
            ["xai", "https://api.x.ai/v1/chat/completions", "grok-4.7", "xai-secret-1234567890", true],
            ["fireworks", "https://api.fireworks.ai/inference/v1/chat/completions", "accounts/fireworks/models/kimi-k2p5", "fw_secret_1234567890", false]
        ];
        for (const [id, expectedUrl, model, key, usesMaxCompletion] of casesDesktop) {
            const invokeCalls = [];
            let nextHttp = async () => ({
                status: 200,
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ choices: [{ message: { content: '{"role":"R","task":"T"}' } }] })
            });
            const h = createHarness({
                provider: id,
                [`${id}ApiKey`]: key,
                [`${id}Model`]: model
            });
            h.window.__TAURI__ = {
                core: {
                    invoke: async (cmd, args) => {
                        invokeCalls.push({ cmd, args });
                        if (cmd === "secrets_load") return {};
                        if (cmd === "http_request") return nextHttp(args);
                        return null;
                    }
                }
            };
            h.window.PA.initApiSettings("claude");
            await h.window.PA._.waitForSettingsReady();

            const res = await h.runGenerate();
            assert.deepEqual(res, { role: "R", task: "T" });
            assert.strictEqual(h.fetchRequests.length, 0);
            const genCall = invokeCalls.find(c => c.cmd === "http_request");
            assert.ok(genCall);
            assert.strictEqual(genCall.args.url, expectedUrl);
            assert.strictEqual(genCall.args.headers.Authorization, `Bearer ${key}`);
            const genBody = JSON.parse(genCall.args.body);
            assert.strictEqual(genBody.response_format.type, "json_schema");
            assert.strictEqual(genBody.response_format.json_schema.strict, true);

            const ok = await h.window.PA.testConnection("claude");
            assert.strictEqual(ok, true);
            const testCall = invokeCalls.filter(c => c.cmd === "http_request")[1];
            const testBody = JSON.parse(testCall.args.body);
            if (usesMaxCompletion) {
                assert.strictEqual(testBody.max_completion_tokens, 1);
                assert.strictEqual(testBody.max_tokens, undefined);
            } else {
                assert.strictEqual(testBody.max_tokens, 1);
                assert.strictEqual(testBody.max_completion_tokens, undefined);
            }

            nextHttp = async () => ({
                status: 401,
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ error: { message: `Invalid key ${key}` } })
            });
            let err401 = null;
            try {
                await h.runGenerate();
            } catch (err) {
                err401 = err;
            }
            assert.ok(err401);
            assert.strictEqual(err401.message.includes(key), false);
        }
    }]
];

(async () => {
    let failed = 0;
    for (const [name, fn] of cases) {
        try {
            await fn();
            console.log(`PASS ${name}`);
        } catch (err) {
            failed += 1;
            console.error(`FAIL ${name}: ${err.message}`);
        }
    }
    if (failed > 0) {
        process.exit(1);
    }
})();
