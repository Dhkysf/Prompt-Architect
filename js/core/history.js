(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    const HISTORY_MAX = 10;
    const HISTORY_STORAGE_WARNING = "This browser blocked saving history. Prompts will still work in this tab.";

    function createHistory({ theme, fieldEntries, simplePromptInput, formats, defaultFormat, getFormatMode, setFormatMode, getFieldsIdea, setFieldsIdea, showStatus }) {
        const historyKey = `pa_history_v1_${theme}`;
        let historyStorageBlocked = false;
        let historyIdSeq = 0;
        const historyListEl = document.getElementById('pa-history-list');
        const historyCountEl = document.getElementById('pa-history-count');
        const historyEmptyEl = document.getElementById('pa-history-empty');
        const historyClearBtn = document.getElementById('pa-history-clear-btn');

        function readHistory() {
            try {
                const raw = localStorage.getItem(historyKey);
                if (!raw) return [];
                const parsed = JSON.parse(raw);
                if (!Array.isArray(parsed)) return [];
                return parsed
                    .filter(e => e && typeof e === "object" && !Array.isArray(e) && typeof e.id === "string" && e.id)
                    .slice(0, HISTORY_MAX);
            } catch (_) {
                return [];
            }
        }

        function writeHistoryEntries(entries) {
            if (historyStorageBlocked) return { ok: false, warned: false };
            try {
                localStorage.setItem(historyKey, JSON.stringify(entries));
                return { ok: true, warned: false };
            } catch (_) {
                historyStorageBlocked = true;
                showStatus(HISTORY_STORAGE_WARNING, "warning");
                return { ok: false, warned: true };
            }
        }

        function captureCurrentState() {
            const currentFieldsIdea = getFieldsIdea();
            const idea = currentFieldsIdea.trim() ? currentFieldsIdea : (simplePromptInput ? simplePromptInput.value : "");
            const fields = {};
            let hasField = false;
            for (const f of fieldEntries) {
                const val = f.el ? f.el.value : "";
                fields[f.key] = val;
                if (val.trim()) hasField = true;
            }
            if (!idea.trim() && !hasField) return null;
            return { idea, fields, format: getFormatMode() };
        }

        function isSameSnapshot(a, b) {
            if (!a || !b || a.idea !== b.idea || a.format !== b.format) return false;
            for (const f of fieldEntries) {
                const aVal = (a.fields && typeof a.fields[f.key] === "string") ? a.fields[f.key] : "";
                const bVal = (b.fields && typeof b.fields[f.key] === "string") ? b.fields[f.key] : "";
                if (aVal !== bVal) return false;
            }
            return true;
        }

        function formatHistoryTime(savedAt) {
            const d = new Date(savedAt);
            if (Number.isNaN(d.getTime())) return { short: "", full: "", iso: "" };
            return {
                short: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                full: d.toLocaleString(),
                iso: d.toISOString()
            };
        }

        function historyPreviewText(entry) {
            let source = typeof entry.idea === "string" ? entry.idea.trim() : "";
            if (!source && entry.fields && typeof entry.fields === "object") {
                for (const f of fieldEntries) {
                    const v = typeof entry.fields[f.key] === "string" ? entry.fields[f.key].trim() : "";
                    if (v) {
                        source = v;
                        break;
                    }
                }
            }
            const singleLine = (source || "(Untitled prompt)").replace(/\s+/g, " ");
            return singleLine.length > 60 ? singleLine.slice(0, 60) + "…" : singleLine;
        }

        function makeHistoryButton(label, ariaLabel, onClick) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.setAttribute('type', 'button');
            btn.className = `text-xs px-2.5 py-1 rounded-lg bg-${theme}-bg hover:bg-${theme}-surfaceHover border border-${theme}-border text-${theme}-muted hover:text-${theme}-text transition cursor-pointer`;
            btn.setAttribute('aria-label', ariaLabel);
            btn.textContent = label;
            btn.addEventListener('click', onClick);
            return btn;
        }

        function renderHistory(entriesOverride) {
            const entries = Array.isArray(entriesOverride) ? entriesOverride : readHistory();
            if (historyCountEl) {
                historyCountEl.textContent = `${entries.length} saved`;
            }
            if (historyEmptyEl) {
                historyEmptyEl.classList.toggle('hidden', entries.length > 0);
            }
            if (historyClearBtn) {
                historyClearBtn.disabled = entries.length === 0;
            }
            if (!historyListEl) return;

            while (historyListEl.firstChild) {
                historyListEl.removeChild(historyListEl.firstChild);
            }

            for (const entry of entries) {
                const li = document.createElement('li');
                li.className = 'py-2.5 flex items-center justify-between gap-3';

                const info = document.createElement('div');
                info.className = 'min-w-0 flex items-baseline gap-2.5';

                const timeInfo = formatHistoryTime(entry.savedAt);
                const timeEl = document.createElement('time');
                timeEl.className = `text-[11px] font-mono text-${theme}-muted shrink-0`;
                if (timeInfo.iso) timeEl.setAttribute('datetime', timeInfo.iso);
                if (timeInfo.full) timeEl.setAttribute('title', timeInfo.full);
                timeEl.textContent = timeInfo.short;

                const previewEl = document.createElement('span');
                previewEl.className = `text-xs sm:text-sm text-${theme}-text truncate`;
                previewEl.textContent = historyPreviewText(entry);

                info.appendChild(timeEl);
                info.appendChild(previewEl);

                const actions = document.createElement('div');
                actions.className = 'flex items-center gap-2 shrink-0';
                const timeSuffix = timeInfo.short ? ` from ${timeInfo.short}` : '';
                actions.appendChild(makeHistoryButton('Restore', `Restore prompt${timeSuffix}`, () => restoreHistoryEntry(entry.id)));
                actions.appendChild(makeHistoryButton('Delete', `Delete prompt${timeSuffix}`, () => deleteHistoryEntry(entry.id)));

                li.appendChild(info);
                li.appendChild(actions);
                historyListEl.appendChild(li);
            }
        }

        function saveHistorySnapshot() {
            if (historyStorageBlocked) return false;
            const current = captureCurrentState();
            if (!current) return false;

            const entries = readHistory();
            if (entries.length > 0 && isSameSnapshot(entries[0], current)) {
                return false;
            }

            const entry = {
                id: `${Date.now()}-${++historyIdSeq}`,
                savedAt: new Date().toISOString(),
                idea: current.idea,
                fields: current.fields,
                format: current.format
            };
            const next = [entry, ...entries].slice(0, HISTORY_MAX);
            const res = writeHistoryEntries(next);
            if (res.ok) {
                renderHistory(next);
            }
            return res.warned;
        }

        function restoreHistoryEntry(id) {
            const entry = readHistory().find(e => e.id === id);
            if (!entry) return;

            const warned = saveHistorySnapshot();
            const restoredIdea = typeof entry.idea === "string" ? entry.idea : "";
            simplePromptInput.value = restoredIdea;
            setFieldsIdea(restoredIdea);
            const restoredFields = (entry.fields && typeof entry.fields === "object" && !Array.isArray(entry.fields))
                ? entry.fields
                : {};
            for (const f of fieldEntries) {
                if (f.el) {
                    f.el.value = typeof restoredFields[f.key] === "string" ? restoredFields[f.key] : "";
                }
            }
            const nextFormat = Object.prototype.hasOwnProperty.call(formats, entry.format)
                ? entry.format
                : defaultFormat;
            setFormatMode(nextFormat);
            if (!warned) {
                showStatus("Restored prompt from history.", "info");
            }
        }

        function deleteHistoryEntry(id) {
            const next = readHistory().filter(e => e.id !== id);
            const res = writeHistoryEntries(next);
            if (res.ok) {
                renderHistory(next);
            }
        }

        function clearHistory() {
            try {
                localStorage.removeItem(historyKey);
            } catch (_) {
                // Ignore storage errors
            }
            renderHistory([]);
            showStatus("Cleared prompt history.", "info");
        }

        if (historyClearBtn) {
            historyClearBtn.addEventListener('click', clearHistory);
        }

        return { saveHistorySnapshot, renderHistory };
    }

    PA._.createHistory = createHistory;
})();
