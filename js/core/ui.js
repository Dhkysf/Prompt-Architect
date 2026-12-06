(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    function initIcons() {
        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    let statusFrameId = null;
    let lastStatusTheme = null;

    function showStatus(message, type = 'info', themePrefix = 'claude') {
        const banner = document.getElementById('statusBanner');
        const msgEl = document.getElementById('statusMessage');
        const iconEl = document.getElementById('statusIcon');
        if (!banner || !msgEl || !iconEl) return;

        if (statusFrameId !== null) {
            cancelAnimationFrame(statusFrameId);
            statusFrameId = null;
        }

        msgEl.textContent = '';

        banner.classList.remove(
            'hidden',
            'bg-red-950/50', 'border-red-800/60', 'text-red-200',
            'bg-amber-950/50', 'border-amber-800/60', 'text-amber-200',
            'bg-emerald-950/50', 'border-emerald-800/60', 'text-emerald-200',
            `bg-${themePrefix}-surface`, `border-${themePrefix}-border`, `text-${themePrefix}-text`
        );
        if (lastStatusTheme && lastStatusTheme !== themePrefix) {
            banner.classList.remove(
                `bg-${lastStatusTheme}-surface`,
                `border-${lastStatusTheme}-border`,
                `text-${lastStatusTheme}-text`
            );
        }
        lastStatusTheme = themePrefix;

        if (type === 'error') {
            banner.classList.add('bg-red-950/50', 'border-red-800/60', 'text-red-200');
            iconEl.setAttribute('data-lucide', 'alert-circle');
        } else if (type === 'warning') {
            banner.classList.add('bg-amber-950/50', 'border-amber-800/60', 'text-amber-200');
            iconEl.setAttribute('data-lucide', 'alert-circle');
        } else if (type === 'success') {
            banner.classList.add('bg-emerald-950/50', 'border-emerald-800/60', 'text-emerald-200');
            iconEl.setAttribute('data-lucide', 'check-circle-2');
        } else {
            banner.classList.add(`bg-${themePrefix}-surface`, `border-${themePrefix}-border`, `text-${themePrefix}-text`);
            iconEl.setAttribute('data-lucide', 'info');
        }

        initIcons();
        statusFrameId = requestAnimationFrame(() => {
            statusFrameId = null;
            msgEl.textContent = message;
        });
    }

    function hideStatus() {
        if (statusFrameId !== null) {
            cancelAnimationFrame(statusFrameId);
            statusFrameId = null;
        }
        const banner = document.getElementById('statusBanner');
        if (banner) banner.classList.add('hidden');
    }

    let copyLabelTimer = null;

    async function copyText(text, successMsg, themePrefix = 'claude') {
        let copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                copied = true;
            } catch (_) {
                // Fall back to textarea copy when clipboard API is unavailable, denied, or unfocused
            }
        }

        if (!copied) {
            const fallback = document.getElementById('clipboardFallback');
            if (fallback) {
                const prevFocus = document.activeElement;
                fallback.value = text;
                fallback.select();
                // Needed for iOS Safari; select() alone covers desktop browsers.
                fallback.setSelectionRange(0, text.length);
                try {
                    copied = document.execCommand('copy');
                } catch (_) {
                    copied = false;
                } finally {
                    fallback.value = "";
                    if (prevFocus && typeof prevFocus.focus === 'function' && prevFocus !== fallback) {
                        prevFocus.focus({ preventScroll: true });
                    }
                }
            }
        }

        if (copied) {
            const copyBtnText = document.getElementById('copyBtnText');
            if (copyBtnText) {
                copyBtnText.dataset.originalText ??= copyBtnText.textContent;
                copyBtnText.textContent = "Copied!";
                if (copyLabelTimer !== null) {
                    clearTimeout(copyLabelTimer);
                }
                copyLabelTimer = setTimeout(() => {
                    copyLabelTimer = null;
                    copyBtnText.textContent = copyBtnText.dataset.originalText;
                }, 2000);
            }
            showStatus(successMsg, "success", themePrefix);
        } else {
            showStatus("Unable to copy automatically. Please select the text and press Ctrl+C.", "error", themePrefix);
        }
    }

    function getTauriOpener() {
        const tauri = window.__TAURI__;
        if (!tauri) return null;
        if (tauri.opener && typeof tauri.opener.openUrl === 'function') {
            return (url) => tauri.opener.openUrl(url);
        }
        if (tauri.core && typeof tauri.core.invoke === 'function') {
            return (url) => tauri.core.invoke('plugin:opener|open_url', { url });
        }
        return null;
    }

    function getExternalBlankUrl(target) {
        if (!target || typeof target.closest !== 'function') return null;
        const link = target.closest('a[target="_blank"][href]');
        if (!link || typeof link.getAttribute !== 'function') return null;
        const href = link.getAttribute('href');
        if (!href) return null;
        try {
            const base = window.location && window.location.href ? window.location.href : undefined;
            const parsed = new URL(href, base);
            return parsed.protocol === 'https:' ? parsed.href : null;
        } catch (_) {
            return null;
        }
    }

    function handleExternalLinkClick(event) {
        if (!event || event.defaultPrevented) return;
        if (event.button !== undefined && event.button !== 0) return;
        const opener = getTauriOpener();
        if (!opener) return;
        const url = getExternalBlankUrl(event.target);
        if (!url) return;
        event.preventDefault();
        Promise.resolve(opener(url)).catch(() => {
            showStatus("Could not open link in your default browser.", "error");
        });
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('click', handleExternalLinkClick);
    }

    PA.initIcons = initIcons;
    PA.showStatus = showStatus;
    PA.hideStatus = hideStatus;
    PA.copyText = copyText;
})();
