// Copy this file to config.js and add your API key.
// config.js is git-ignored so your key stays on your machine.
window.PA_CONFIG = {
    provider: "gemini",
    geminiApiKey: "",
    geminiModel: "gemini-3-flash-preview",
    openaiApiKey: "",
    openaiModel: "",
    anthropicApiKey: "",
    anthropicModel: "",
    openrouterApiKey: "",
    openrouterModel: "",
    groqApiKey: "",
    groqModel: "",
    deepseekApiKey: "",
    deepseekModel: "",
    mistralApiKey: "",
    mistralModel: "",
    togetherApiKey: "",
    togetherModel: "",
    cerebrasApiKey: "",
    cerebrasModel: "",
    // Desktop app only (browser CORS blocks direct calls):
    xaiApiKey: "",
    xaiModel: "",
    fireworksApiKey: "",
    fireworksModel: "",
    customBaseUrl: "http://localhost:20128/v1",
    customApiKey: "",
    customModel: "",
    customKeyHeader: "x-api-key" // x-api-key works with 9router from a browser; use authorization for gateways that only accept Bearer
};
