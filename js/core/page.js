(function () {
    const PA = window.PA = window.PA || {};
    PA._ = PA._ || {};

    function initPage(cfg) {
        PA.initIcons();

        let formatMode = cfg.defaultFormat;

        const fieldEntries = cfg.fields.map(f => Object.assign({}, f, {
            el: document.getElementById(f.id)
        }));
        const compiledOutputEl = document.getElementById('compiledOutput');
        const charCountLabel = document.getElementById('charCountLabel');
        const simplePromptInput = document.getElementById('simplePromptInput');
        const generateBtn = document.getElementById('generateBtn');
        const generateBtnText = document.getElementById('generateBtnText');
        let fieldsIdea = "";

        function pageShowStatus(message, type = 'info') {
            PA.showStatus(message, type, cfg.theme);
        }

        const history = PA._.createHistory({
            theme: cfg.theme,
            fieldEntries,
            simplePromptInput,
            formats: cfg.formats,
            defaultFormat: cfg.defaultFormat,
            getFormatMode: () => formatMode,
            setFormatMode,
            getFieldsIdea: () => fieldsIdea,
            setFieldsIdea: (value) => { fieldsIdea = value; },
            showStatus: pageShowStatus
        });

        function formatCharAndTokenCount(length) {
            return `${length.toLocaleString()} chars · ~${Math.ceil(length / 4).toLocaleString()} tokens`;
        }

        function localDateStamp() {
            const d = new Date();
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }

        function hasPromptContent() {
            return fieldEntries.some(({ el }) => el && el.value.trim());
        }

        if (charCountLabel && typeof charCountLabel.setAttribute === 'function') {
            charCountLabel.setAttribute('title', 'Rough estimate: 1 token ≈ 4 characters');
        }

        function updateCombinedPrompt() {
            const values = fieldEntries.map(f => ({
                field: f,
                val: f.el ? f.el.value.trim() : ""
            }));

            if (values.every(v => !v.val)) {
                compiledOutputEl.textContent = cfg.emptyText;
                compiledOutputEl.classList.add(`text-${cfg.theme}-muted`);
                compiledOutputEl.classList.remove(`text-${cfg.theme}-text`);
                charCountLabel.textContent = formatCharAndTokenCount(0);
                return;
            }

            compiledOutputEl.classList.remove(`text-${cfg.theme}-muted`);
            compiledOutputEl.classList.add(`text-${cfg.theme}-text`);

            const format = cfg.formats[formatMode];
            const blocks = [];
            for (const { field, val } of values) {
                if (val) {
                    blocks.push(format.formatBlock(field, val));
                }
            }
            const compiled = blocks.join("\n\n");
            compiledOutputEl.textContent = compiled;
            charCountLabel.textContent = formatCharAndTokenCount(compiled.length);
        }

        function loadExampleData(showNotification = true) {
            const warned = history.saveHistorySnapshot();
            simplePromptInput.value = cfg.example.idea;
            fieldsIdea = cfg.example.idea;
            for (const f of fieldEntries) {
                if (f.el) f.el.value = cfg.example[f.key];
            }
            updateCombinedPrompt();
            if (showNotification && !warned) {
                pageShowStatus(cfg.exampleMessage, "info");
            }
        }

        function setQuickIdea(ideaText) {
            simplePromptInput.value = ideaText;
            simplePromptInput.focus();
        }

        function clearAllFields() {
            const warned = history.saveHistorySnapshot();
            simplePromptInput.value = '';
            fieldsIdea = '';
            for (const f of fieldEntries) {
                if (f.el) f.el.value = '';
            }
            updateCombinedPrompt();
            if (!warned) {
                pageShowStatus("Cleared all prompt sections.", "info");
            }
        }

        function setFormatMode(mode) {
            if (!Object.prototype.hasOwnProperty.call(cfg.formats, mode)) return;
            formatMode = mode;
            const activeClasses = [`bg-${cfg.theme}-surfaceHover`, `text-${cfg.theme}-text`, 'font-medium'];
            const inactiveClasses = [`text-${cfg.theme}-muted`, `hover:text-${cfg.theme}-text`];
            for (const [key, fmt] of Object.entries(cfg.formats)) {
                const btn = document.getElementById(fmt.btnId);
                if (!btn) continue;
                const isActive = key === mode;
                if (isActive) {
                    btn.classList.add(...activeClasses);
                    btn.classList.remove(...inactiveClasses);
                } else {
                    btn.classList.remove(...activeClasses);
                    btn.classList.add(...inactiveClasses);
                }
                btn.setAttribute('aria-pressed', String(isActive));
            }
            updateCombinedPrompt();
        }

        function copyMasterPrompt() {
            if (!hasPromptContent()) {
                pageShowStatus("Nothing to copy yet. Generate or enter a prompt first.", "info");
                return;
            }
            PA.copyText(compiledOutputEl.textContent, cfg.copySuccessMessage, cfg.theme);
        }

        function downloadMasterPrompt() {
            if (!hasPromptContent()) {
                pageShowStatus("Nothing to download yet. Generate or enter a prompt first.", "info");
                return;
            }
            const filename = `${cfg.theme}-master-prompt-${localDateStamp()}.md`;
            const blob = new Blob([compiledOutputEl.textContent], { type: "text/markdown;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            if (document.body && typeof document.body.appendChild === 'function') {
                document.body.appendChild(a);
            }
            try {
                a.click();
            } finally {
                if (a.parentNode && typeof a.parentNode.removeChild === 'function') {
                    a.parentNode.removeChild(a);
                } else if (typeof a.remove === 'function') {
                    a.remove();
                }
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            pageShowStatus(`Downloaded ${filename}`, "success");
        }

        async function architectPrompt() {
            if (generateBtn.disabled) return;
            const userIdea = simplePromptInput.value.trim();
            if (!userIdea) {
                pageShowStatus("Please enter a short description or prompt idea first.", "error");
                simplePromptInput.focus();
                return;
            }

            PA.hideStatus();
            generateBtn.disabled = true;
            generateBtnText.textContent = "Architecting...";
            for (const f of fieldEntries) {
                if (f.el) f.el.classList.add('animate-pulse-subtle');
            }

            try {
                const structured = await window.PA.generateStructuredPrompt({
                    systemPrompt: cfg.systemPrompt,
                    userPrompt: cfg.userPrompt(userIdea),
                    fieldNames: cfg.fields.map(f => f.apiKey || f.key),
                    schemaName: cfg.schemaName,
                    themePrefix: cfg.theme
                });
                if (!structured) return;

                const warned = history.saveHistorySnapshot();
                for (const f of fieldEntries) {
                    if (f.el) f.el.value = structured[f.apiKey || f.key];
                }
                fieldsIdea = userIdea;

                updateCombinedPrompt();
                if (!warned) {
                    pageShowStatus(cfg.architectSuccessMessage, "success");
                }
            } catch (error) {
                console.error("Prompt generation error:", error.message);
                pageShowStatus(`Could not generate prompt: ${error.message}. Please try again.`, "error");
            } finally {
                generateBtn.disabled = false;
                generateBtnText.textContent = cfg.generateBtnLabel;
                for (const f of fieldEntries) {
                    if (f.el) f.el.classList.remove('animate-pulse-subtle');
                }
            }
        }

        simplePromptInput.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                architectPrompt();
            }
        });

        const clickActions = {
            'load-example': () => loadExampleData(),
            'quick-idea': (el) => setQuickIdea(el.getAttribute('data-idea') || ''),
            'architect': () => architectPrompt(),
            'hide-status': () => PA.hideStatus(),
            'clear-all': () => clearAllFields(),
            'set-format': (el) => setFormatMode(el.getAttribute('data-format') || ''),
            'copy-prompt': () => copyMasterPrompt(),
            'download-prompt': () => downloadMasterPrompt()
        };

        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('click', (e) => {
                const el = e && e.target && typeof e.target.closest === 'function'
                    ? e.target.closest('[data-action]')
                    : null;
                if (!el) return;
                const action = el.getAttribute('data-action');
                if (Object.prototype.hasOwnProperty.call(clickActions, action)) {
                    clickActions[action](el);
                }
            });
            document.addEventListener('input', (e) => {
                if (e && e.target && typeof e.target.getAttribute === 'function'
                    && e.target.getAttribute('data-action') === 'update-prompt') {
                    updateCombinedPrompt();
                }
            });
        }

        window.addEventListener('DOMContentLoaded', () => {
            PA.initApiSettings(cfg.theme);
            loadExampleData(false);
            history.renderHistory();
        });

        window.showStatus = pageShowStatus;
        window.hideStatus = PA.hideStatus;
        window.loadExampleData = loadExampleData;
        window.setQuickIdea = setQuickIdea;
        window.clearAllFields = clearAllFields;
        window.setFormatMode = setFormatMode;
        window.updateCombinedPrompt = updateCombinedPrompt;
        window.copyMasterPrompt = copyMasterPrompt;
        window.downloadMasterPrompt = downloadMasterPrompt;
        window.architectPrompt = architectPrompt;
    }

    PA.initPage = initPage;
})();
