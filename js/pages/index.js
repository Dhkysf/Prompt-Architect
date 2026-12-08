// Keyboard shortcuts (1/2/3) for the landing page.
(function () {
    "use strict";

    var ROUTES = {
        "1": "claude.html",
        "2": "gemini.html",
        "3": "gpt.html"
    };

    function isTypingTarget(target) {
        if (!target) return false;
        var tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
        if (target.isContentEditable) return true;
        return typeof target.closest === "function" && Boolean(target.closest("[contenteditable]"));
    }

    document.addEventListener("keydown", function (e) {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        if (isTypingTarget(e.target)) return;
        var dest = ROUTES[e.key];
        if (dest) {
            window.location.href = dest;
        }
    });
})();
