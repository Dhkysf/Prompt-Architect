const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const { ROOT } = require("../helpers/harness");

function toPascalCase(name) {
    let out = "";
    let upperNext = false;
    for (const ch of name) {
        if (ch === "-" || ch === "_" || ch <= " ") {
            upperNext = out.length > 0;
            continue;
        }
        out += out.length === 0 ? ch.toLowerCase() : (upperNext ? ch.toUpperCase() : ch);
        upperNext = false;
    }
    return out.charAt(0).toUpperCase() + out.slice(1);
}

function createDomStub() {
    function makeNode(tagName, namespaceURI = null) {
        const attrMap = new Map();
        const node = {
            tagName,
            namespaceURI,
            children: [],
            parentNode: null,
            get attributes() {
                return Array.from(attrMap.entries()).map(([name, value]) => ({ name, value }));
            },
            setAttribute(k, v) {
                attrMap.set(String(k), String(v));
            },
            getAttribute(k) {
                return attrMap.has(k) ? attrMap.get(k) : null;
            },
            appendChild(child) {
                child.parentNode = this;
                this.children.push(child);
                return child;
            },
            replaceChild(newChild, oldChild) {
                const idx = this.children.indexOf(oldChild);
                if (idx !== -1) {
                    this.children[idx] = newChild;
                    newChild.parentNode = this;
                    oldChild.parentNode = null;
                }
                return oldChild;
            }
        };
        return node;
    }

    const root = makeNode("div");
    const document = {
        createElementNS(ns, tag) {
            return makeNode(tag, ns);
        },
        querySelectorAll(selector) {
            const m = selector.match(/^\[([^\]]+)\]$/);
            if (!m) return [];
            const attrName = m[1];
            const out = [];
            (function walk(n) {
                for (const c of n.children) {
                    if (c.getAttribute(attrName) !== null) out.push(c);
                    walk(c);
                }
            })(root);
            return out;
        }
    };
    return { root, document, makeNode };
}

function serializeSvg(node) {
    const attrs = node.attributes
        .map(a => `${a.name}="${a.value}"`)
        .join(" ");
    const open = attrs ? `<${node.tagName} ${attrs}>` : `<${node.tagName}>`;
    const inner = node.children.map(serializeSvg).join("");
    return `${open}${inner}</${node.tagName}>`;
}

function loadLucide(relPath, document) {
    const code = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    const ctx = { document, console: { warn: () => {} } };
    ctx.window = ctx;
    ctx.self = ctx;
    vm.runInNewContext(code, ctx, { filename: relPath });
    return ctx.lucide;
}

const cases = [
    ["subset matches full Lucide 1.79.0 node data and rendered SVG markup", () => {
        const domFull = createDomStub();
        const domSub = createDomStub();
        const full = loadLucide("vendor/lucide-1.79.0.min.js", domFull.document);
        const sub = loadLucide("vendor/lucide-icons-1.79.0.js", domSub.document);

        for (const [name, nodes] of Object.entries(sub.icons)) {
            const pascal = toPascalCase(name);
            assert.deepStrictEqual(
                JSON.parse(JSON.stringify(nodes)),
                JSON.parse(JSON.stringify(full.icons[pascal])),
                `Node data mismatch for ${name}`
            );

            for (const variant of [
                { attrs: { "data-lucide": name, "aria-hidden": "true" } },
                { attrs: { "data-lucide": name } },
                { attrs: { "data-lucide": name, id: "ic", class: "extra-cls" } }
            ]) {
                domFull.root.children.length = 0;
                domSub.root.children.length = 0;
                const elFull = domFull.makeNode("i");
                const elSub = domSub.makeNode("i");
                for (const [k, v] of Object.entries(variant.attrs)) {
                    elFull.setAttribute(k, v);
                    elSub.setAttribute(k, v);
                }
                domFull.root.appendChild(elFull);
                domSub.root.appendChild(elSub);

                full.createIcons();
                sub.createIcons();

                assert.strictEqual(
                    serializeSvg(domSub.root.children[0]),
                    serializeSvg(domFull.root.children[0]),
                    `Rendered SVG mismatch for ${name}`
                );
            }
        }

        // Re-running createIcons() after data-lucide changes (eye <-> eye-off, info -> alert-circle -> check-circle-2)
        for (const seq of [["eye", "eye-off", "eye"], ["info", "alert-circle", "check-circle-2"]]) {
            domFull.root.children.length = 0;
            domSub.root.children.length = 0;
            const elFull = domFull.makeNode("i");
            const elSub = domSub.makeNode("i");
            elFull.setAttribute("id", "swap-icon");
            elSub.setAttribute("id", "swap-icon");
            domFull.root.appendChild(elFull);
            domSub.root.appendChild(elSub);

            for (const iconName of seq) {
                domFull.root.children[0].setAttribute("data-lucide", iconName);
                domSub.root.children[0].setAttribute("data-lucide", iconName);
                full.createIcons();
                sub.createIcons();
                assert.strictEqual(
                    serializeSvg(domSub.root.children[0]),
                    serializeSvg(domFull.root.children[0]),
                    `Swap mismatch for ${iconName}`
                );
            }
        }
    }],
    ["every data-lucide icon used in HTML and js/ is in subset and subset has no unused icons", () => {
        const used = new Set();
        for (const file of fs.readdirSync(ROOT).filter(f => f.endsWith(".html"))) {
            const html = fs.readFileSync(path.join(ROOT, file), "utf8");
            for (const m of html.matchAll(/\bdata-lucide\s*=\s*["']([^"']+)["']/g)) {
                used.add(m[1]);
            }
        }
        // Dynamic icons set in js/core/settings.js and js/core/ui.js
        const settingsJs = fs.readFileSync(path.join(ROOT, "js", "core", "settings.js"), "utf8");
        assert.ok(settingsJs.includes('"eye-off"') && settingsJs.includes('"eye"'));
        used.add("eye");
        used.add("eye-off");

        const uiJs = fs.readFileSync(path.join(ROOT, "js", "core", "ui.js"), "utf8");
        for (const name of ["alert-circle", "check-circle-2", "info"]) {
            assert.ok(uiJs.includes(`'${name}'`), `Expected ${name} in js/core/ui.js`);
            used.add(name);
        }

        const sub = loadLucide("vendor/lucide-icons-1.79.0.js", createDomStub().document);
        const subsetNames = new Set(Object.keys(sub.icons));
        for (const name of used) {
            assert.ok(subsetNames.has(name), `Used icon "${name}" is missing from subset`);
        }
        for (const name of subsetNames) {
            assert.ok(used.has(name), `Unused icon "${name}" in subset`);
        }
    }],
    ["tools/gen_icons.js fails on SHA-384 mismatch", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pa-icons-"));
        try {
            const badUmd = path.join(tmp, "bad-lucide.js");
            fs.writeFileSync(badUmd, "window.lucide = { icons: {} };");
            assert.throws(() => {
                execFileSync(process.execPath, [path.join(ROOT, "tools", "gen_icons.js"), badUmd], { stdio: "pipe" });
            });
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true });
        }
    }]
];

let failed = 0;
for (const [name, fn] of cases) {
    try {
        fn();
        console.log(`PASS ${name}`);
    } catch (err) {
        failed += 1;
        console.error(`FAIL ${name}: ${err.stack}`);
    }
}
process.exit(failed ? 1 : 0);
