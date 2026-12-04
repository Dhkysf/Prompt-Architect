(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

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

    PA._.validateStructuredResponse = validateStructuredResponse;
})();
