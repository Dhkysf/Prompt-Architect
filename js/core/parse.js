(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    function findBalancedObjectEnd(text, startIdx) {
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = startIdx; i < text.length; i++) {
            const ch = text[i];
            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (ch === "\\") {
                    escaped = true;
                } else if (ch === '"') {
                    inString = false;
                }
                continue;
            }
            if (ch === '"') {
                inString = true;
            } else if (ch === "{") {
                depth += 1;
            } else if (ch === "}") {
                depth -= 1;
                if (depth === 0) return i;
            }
        }
        return -1;
    }

    function parseJsonResponse(rawText, fieldNames = []) {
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
            let firstParsed = null;
            for (let i = cleaned.indexOf("{"); i !== -1; i = cleaned.indexOf("{", i + 1)) {
                const end = findBalancedObjectEnd(cleaned, i);
                if (end === -1) continue;
                try {
                    const candidate = JSON.parse(cleaned.slice(i, end + 1));
                    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
                        if (firstParsed === null) firstParsed = candidate;
                        if (fieldNames.length === 0 || fieldNames.every(k => Object.prototype.hasOwnProperty.call(candidate, k))) {
                            return candidate;
                        }
                    }
                } catch (_) {
                    // Try next candidate
                }
            }
            if (firstParsed !== null) return firstParsed;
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
        const parsed = parseJsonResponse(rawText, fieldNames);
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
