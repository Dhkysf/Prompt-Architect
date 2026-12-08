// Validates AGENTS.md size/structure, .agents/rules/*.md frontmatter, and committed .agents/skills/*/SKILL.md.
const fs = require("fs");
const path = require("path");

const { ROOT } = require("../helpers/harness");

const ALLOWED_TRIGGERS = new Set(["always_on", "model_decision", "glob", "manual"]);
const MAX_AGENTS_BYTES = 9000;
const MAX_RULE_BYTES = 24000;

let failed = 0;

function report(name, problems) {
    if (problems.length === 0) {
        console.log(`PASS ${name}`);
        return;
    }
    failed += 1;
    console.log(`FAIL ${name}`);
    for (const p of problems) {
        console.log(`  ${p}`);
    }
}

function unquote(val) {
    const t = val.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
        return t.slice(1, -1);
    }
    return t;
}

function parseFrontmatter(text) {
    const startMatch = text.match(/^---\r?\n/);
    if (!startMatch) return null;
    const rest = text.slice(startMatch[0].length);
    const endMatch = rest.match(/\r?\n---(?:\r?\n|$)/);
    if (!endMatch) return null;

    const yamlBlock = rest.slice(0, endMatch.index);
    const lines = yamlBlock.split(/\r?\n/);
    const data = {};
    const rawValues = {};

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim() || line.trim().startsWith("#")) continue;
        const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
        if (!m) continue;
        const key = m[1];
        const raw = m[2].trim();

        if (raw === ">" || raw === ">-" || raw === "|" || raw === "|-") {
            const blockLines = [];
            while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1].trim() === "")) {
                i += 1;
                blockLines.push(lines[i].replace(/^\s+/, ""));
            }
            const joined = blockLines.join(raw.startsWith("|") ? "\n" : " ").trim();
            data[key] = joined;
            rawValues[key] = raw;
        } else {
            rawValues[key] = raw;
            data[key] = unquote(raw);
        }
    }

    return { data, rawValues };
}

// 1. AGENTS.md size, no frontmatter, required headings, and "Where to find more" index
const agentsPath = path.join(ROOT, "AGENTS.md");
const agentsProblems = [];
if (!fs.existsSync(agentsPath)) {
    agentsProblems.push("AGENTS.md does not exist");
} else {
    const size = fs.statSync(agentsPath).size;
    if (size > MAX_AGENTS_BYTES) {
        agentsProblems.push(`AGENTS.md is ${size} bytes (max ${MAX_AGENTS_BYTES})`);
    }
    const text = fs.readFileSync(agentsPath, "utf8");
    if (/^---\r?\n/.test(text)) {
        agentsProblems.push("AGENTS.md must not have YAML frontmatter");
    }
    if (!/^##\s+6\.\s+Verification\b/m.test(text)) {
        agentsProblems.push('AGENTS.md must contain "## 6. Verification" heading');
    }
    if (!/^##\s+7\.\s+Git and commits\b/m.test(text)) {
        agentsProblems.push('AGENTS.md must contain "## 7. Git and commits" heading');
    }

    const indexStart = text.search(/^##\s+Where to find more\b/m);
    if (indexStart === -1) {
        agentsProblems.push('AGENTS.md must contain "## Where to find more" section');
    } else {
        const afterHeading = text.slice(indexStart);
        const nextHeading = afterHeading.slice(1).search(/^##\s+/m);
        const indexSection = nextHeading === -1 ? afterHeading : afterHeading.slice(0, nextHeading + 1);
        const pathRe = /`((?:\.agents|docs|vendor|tests|tools|src-tauri|js|css|assets)\/[^`\s]+)`/g;
        const foundPaths = [];
        for (const m of indexSection.matchAll(pathRe)) {
            foundPaths.push(m[1]);
        }
        if (foundPaths.length === 0) {
            agentsProblems.push('"Where to find more" section lists no repo paths');
        } else {
            for (const relPath of foundPaths) {
                if (!fs.existsSync(path.join(ROOT, relPath))) {
                    agentsProblems.push(`indexed path does not exist: ${relPath}`);
                }
            }
        }
    }
}
report("AGENTS.md size, headings, and index", agentsProblems);

// 2. .agents/rules/*.md validation
const rulesDir = path.join(ROOT, ".agents", "rules");
const ruleProblems = [];
if (!fs.existsSync(rulesDir)) {
    ruleProblems.push(".agents/rules/ directory does not exist");
} else {
    const ruleFiles = fs.readdirSync(rulesDir).filter(f => f.endsWith(".md")).sort();
    if (ruleFiles.length === 0) {
        ruleProblems.push(".agents/rules/ contains no .md files");
    }
    for (const file of ruleFiles) {
        const full = path.join(rulesDir, file);
        const rel = `.agents/rules/${file}`;
        const size = fs.statSync(full).size;
        if (size > MAX_RULE_BYTES) {
            ruleProblems.push(`${rel}: ${size} bytes exceeds ${MAX_RULE_BYTES}`);
        }
        const text = fs.readFileSync(full, "utf8");
        const fm = parseFrontmatter(text);
        if (!fm) {
            ruleProblems.push(`${rel}: missing or invalid YAML frontmatter`);
            continue;
        }
        const { trigger, globs, description } = fm.data;
        if (!ALLOWED_TRIGGERS.has(trigger)) {
            ruleProblems.push(`${rel}: invalid or missing trigger "${trigger || ""}"`);
        }
        if (trigger === "glob") {
            if (!globs || !globs.trim()) {
                ruleProblems.push(`${rel}: glob rule must have non-empty globs`);
            } else {
                const rawGlobs = (fm.rawValues.globs || "").trim();
                if (rawGlobs.startsWith("*")) {
                    ruleProblems.push(`${rel}: globs starting with * must be quoted in YAML`);
                }
            }
        }
        if (trigger === "model_decision" && (!description || !description.trim())) {
            ruleProblems.push(`${rel}: model_decision rule must have a non-empty description`);
        }
    }
}
report(".agents/rules/*.md frontmatter and size", ruleProblems);

// 3. Committed .agents/skills/*/SKILL.md validation
const gitignoreLines = new Set(
    fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")
        .split(/\r?\n/)
        .map(l => l.trim().replace(/\/+$/, ""))
        .filter(Boolean)
);
const skillsDir = path.join(ROOT, ".agents", "skills");
const skillProblems = [];
if (!fs.existsSync(skillsDir)) {
    skillProblems.push(".agents/skills/ directory does not exist");
} else {
    const entries = fs.readdirSync(skillsDir, { withFileTypes: true })
        .filter(e => e.isDirectory())
        .map(e => e.name)
        .sort();
    const committed = entries.filter(name => !gitignoreLines.has(`.agents/skills/${name}`));
    if (committed.length === 0) {
        skillProblems.push("no committed skills found in .agents/skills/");
    }
    for (const name of committed) {
        const skillPath = path.join(skillsDir, name, "SKILL.md");
        const rel = `.agents/skills/${name}/SKILL.md`;
        if (!fs.existsSync(skillPath)) {
            skillProblems.push(`${rel}: missing SKILL.md`);
            continue;
        }
        const size = fs.statSync(skillPath).size;
        if (size > MAX_RULE_BYTES) {
            skillProblems.push(`${rel}: ${size} bytes exceeds ${MAX_RULE_BYTES}`);
        }
        const fm = parseFrontmatter(fs.readFileSync(skillPath, "utf8"));
        if (!fm) {
            skillProblems.push(`${rel}: missing or invalid YAML frontmatter`);
            continue;
        }
        if (!fm.data.description || !fm.data.description.trim()) {
            skillProblems.push(`${rel}: missing description`);
        }
        if (fm.data.name && !/^[a-z0-9-]+$/.test(fm.data.name)) {
            skillProblems.push(`${rel}: invalid skill name "${fm.data.name}"`);
        }
    }
}
report("committed .agents/skills/*/SKILL.md frontmatter", skillProblems);

// 4. .agents/rules/project-layout.md tree entries exist on disk
const layoutPath = path.join(ROOT, ".agents", "rules", "project-layout.md");
const layoutProblems = [];
if (!fs.existsSync(layoutPath)) {
    layoutProblems.push(".agents/rules/project-layout.md does not exist");
} else {
    const layoutText = fs.readFileSync(layoutPath, "utf8");
    const treeMatch = layoutText.match(/```\r?\n\/\r?\n([\s\S]*?)\r?\n```/);
    if (!treeMatch) {
        layoutProblems.push("Could not find fenced directory tree in project-layout.md");
    } else {
        const stack = [];
        for (const line of treeMatch[1].split(/\r?\n/)) {
            const m = line.match(/^((?:│  |   )*)(?:├─ |└─ )(.+)$/);
            if (!m) continue;
            const depth = m[1].length / 3;
            stack.length = depth;
            const entry = m[2].replace(/\s{2,}.*$/, "").trim();
            const parent = stack.join("");
            if (entry.endsWith("/")) {
                const dirRel = `${parent}${entry}`;
                stack.push(entry);
                if (!gitignoreLines.has(dirRel.replace(/\/+$/, "")) && !fs.existsSync(path.join(ROOT, dirRel))) {
                    layoutProblems.push(`missing directory: ${dirRel}`);
                }
                continue;
            }
            const braceMatch = entry.match(/^([^{]+)\{([^}]+)\}$/);
            const items = braceMatch
                ? braceMatch[2].split(",").map(s => `${braceMatch[1]}${s.trim()}`)
                : entry.split(",").map(s => s.replace(/\s*\([^)]*\)\s*/g, "").trim()).filter(Boolean);
            for (const item of items) {
                const relPath = `${parent}${item}`;
                if (gitignoreLines.has(relPath) || gitignoreLines.has(path.basename(relPath))) continue;
                if (!fs.existsSync(path.join(ROOT, relPath))) {
                    layoutProblems.push(`missing file: ${relPath}`);
                }
            }
        }
    }
}
report(".agents/rules/project-layout.md tree paths exist", layoutProblems);

process.exit(failed ? 1 : 0);
