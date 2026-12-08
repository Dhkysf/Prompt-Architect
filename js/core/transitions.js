(function () {
    "use strict";

    var PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    var PAGE_ORDER = {
        "index.html": 0,
        "claude.html": 1,
        "gemini.html": 2,
        "gpt.html": 3
    };

    var SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

    function extractPageName(pathname) {
        var clean = String(pathname || "");
        if (!clean || clean.endsWith("/")) {
            return "index.html";
        }
        var parts = clean.split("/");
        return (parts[parts.length - 1] || "index.html").toLowerCase();
    }

    function transitionType(fromPath, toPath) {
        if (typeof fromPath !== "string" || typeof toPath !== "string" || !fromPath || !toPath) {
            return null;
        }

        var fromAbs = SCHEME_RE.test(fromPath);
        var toAbs = SCHEME_RE.test(toPath);
        if (fromAbs !== toAbs) {
            return null;
        }

        var fromPathname;
        var toPathname;

        if (fromAbs) {
            var fromUrl;
            var toUrl;
            try {
                fromUrl = new URL(fromPath);
                toUrl = new URL(toPath);
            } catch (_err) {
                return null;
            }
            if (fromUrl.protocol !== toUrl.protocol) {
                return null;
            }
            if (fromUrl.protocol !== "file:" && fromUrl.protocol !== "http:" && fromUrl.protocol !== "https:") {
                return null;
            }
            if (fromUrl.protocol !== "file:" && fromUrl.origin !== toUrl.origin) {
                return null;
            }
            fromPathname = fromUrl.pathname;
            toPathname = toUrl.pathname;
        } else {
            fromPathname = fromPath.split(/[?#]/)[0];
            toPathname = toPath.split(/[?#]/)[0];
        }

        var fromFile = extractPageName(fromPathname);
        var toFile = extractPageName(toPathname);
        var fromIdx = PAGE_ORDER[fromFile];
        var toIdx = PAGE_ORDER[toFile];

        if (fromIdx === undefined || toIdx === undefined || fromIdx === toIdx) {
            return null;
        }
        if (fromIdx === 0) {
            return "enter";
        }
        if (toIdx === 0) {
            return "home";
        }
        return toIdx > fromIdx ? "forward" : "backward";
    }

    PA._.transitionType = transitionType;

    function applyType(viewTransition, activation) {
        if (!viewTransition || !viewTransition.types || typeof viewTransition.types.add !== "function") {
            return;
        }
        if (!activation || !activation.from || !activation.entry) {
            return;
        }
        var type = transitionType(activation.from.url, activation.entry.url);
        if (type) {
            viewTransition.types.add(type);
        }
    }

    if (typeof window.addEventListener === "function") {
        window.addEventListener("pageswap", function (event) {
            if (event && event.viewTransition) {
                applyType(event.viewTransition, event.activation);
            }
        });

        window.addEventListener("pagereveal", function (event) {
            if (event && event.viewTransition) {
                applyType(event.viewTransition, window.navigation && window.navigation.activation);
            }
        });
    }
})();
