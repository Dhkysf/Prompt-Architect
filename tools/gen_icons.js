// Generates vendor/lucide-icons-1.79.0.js from an upstream Lucide 1.79.0 UMD bundle.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_OUT = path.join(ROOT, "vendor", "lucide-icons-1.79.0.js");
const VENDOR_README = path.join(ROOT, "vendor", "README.md");

const ICONS = [
    "alert-circle",
    "bot",
    "check-circle-2",
    "copy",
    "download",
    "eye",
    "eye-off",
    "history",
    "info",
    "rotate-ccw",
    "x"
];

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

function readExpectedSha384() {
    const readme = fs.readFileSync(VENDOR_README, "utf8");
    const explicit = readme.match(/Upstream Lucide 1\.79\.0 UMD SHA-384:\s*`(sha384-[^`]+)`/);
    if (explicit) return explicit[1];
    const row = readme.match(/^\|\s*`lucide-1\.79\.0\.min\.js`\s*\|[^|]*\|[^|]*\|[^|]*\|\s*`(sha384-[^`]+)`\s*\|/m);
    if (row) return row[1];
    throw new Error("Could not find Upstream Lucide 1.79.0 UMD SHA-384 in vendor/README.md");
}

function parseArgs(argv) {
    const args = argv.slice(2);
    let inputPath = null;
    let outPath = DEFAULT_OUT;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--out" && i + 1 < args.length) {
            outPath = path.resolve(args[++i]);
        } else if (!args[i].startsWith("-")) {
            inputPath = path.resolve(args[i]);
        }
    }
    if (!inputPath) {
        console.error("Usage: node tools/gen_icons.js <path-to-lucide-umd> [--out <output-path>]");
        process.exit(1);
    }
    return { inputPath, outPath };
}

function main() {
    const { inputPath, outPath } = parseArgs(process.argv);
    const buf = fs.readFileSync(inputPath);
    const actualHash = "sha384-" + crypto.createHash("sha384").update(buf).digest("base64");
    const expectedHash = readExpectedSha384();
    if (actualHash !== expectedHash) {
        console.error(`SHA-384 mismatch for ${inputPath}\n  expected: ${expectedHash}\n  actual:   ${actualHash}`);
        process.exit(1);
    }

    const ctx = {};
    ctx.window = ctx;
    ctx.self = ctx;
    vm.runInNewContext(buf.toString("utf8"), ctx, { filename: path.basename(inputPath) });
    if (!ctx.lucide || !ctx.lucide.icons) {
        throw new Error("Input file did not expose window.lucide.icons");
    }

    const iconMap = {};
    for (const name of ICONS) {
        const key = toPascalCase(name);
        const nodes = ctx.lucide.icons[key];
        if (!Array.isArray(nodes)) {
            throw new Error(`Missing icon "${name}" (expected lucide.icons.${key})`);
        }
        iconMap[name] = nodes;
    }

    const output = [
        "/**",
        " * @license lucide v1.79.0 - ISC",
        " *",
        " * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT).",
        " * All other copyright (c) for Lucide are held by Lucide Contributors 2022.",
        " *",
        " * This source code is licensed under the ISC license.",
        " * Generated subset by tools/gen_icons.js — do not edit by hand.",
        " */",
        "(function () {",
        "    \"use strict\";",
        "",
        "    const DEFAULT_ATTRS = {",
        "        xmlns: \"http://www.w3.org/2000/svg\",",
        "        width: 24,",
        "        height: 24,",
        "        viewBox: \"0 0 24 24\",",
        "        fill: \"none\",",
        "        stroke: \"currentColor\",",
        "        \"stroke-width\": 2,",
        "        \"stroke-linecap\": \"round\",",
        "        \"stroke-linejoin\": \"round\"",
        "    };",
        "",
        `    const ICONS = ${JSON.stringify(iconMap, null, 4).replace(/\n/g, "\n    ")};`,
        "",
        "    function splitClasses(val) {",
        "        if (typeof val === \"string\") return val.split(/\\s+/).filter(Boolean);",
        "        if (Array.isArray(val)) return val.filter(Boolean);",
        "        return [];",
        "    }",
        "",
        "    function hasA11yAttr(attrs) {",
        "        for (const k in attrs) {",
        "            if (Object.prototype.hasOwnProperty.call(attrs, k) &&",
        "                (k.startsWith(\"aria-\") || k === \"role\" || k === \"title\") &&",
        "                attrs[k] != null) {",
        "                return true;",
        "            }",
        "        }",
        "        return false;",
        "    }",
        "",
        "    function buildSvgNode(tag, attrs, children) {",
        "        const el = document.createElementNS(\"http://www.w3.org/2000/svg\", tag);",
        "        for (const k of Object.keys(attrs)) {",
        "            el.setAttribute(k, String(attrs[k]));",
        "        }",
        "        if (Array.isArray(children)) {",
        "            for (const child of children) {",
        "                el.appendChild(buildSvgNode(child[0], child[1], child[2]));",
        "            }",
        "        }",
        "        return el;",
        "    }",
        "",
        "    function createIcons(opts) {",
        "        const cfg = opts || {};",
        "        const icons = cfg.icons || ICONS;",
        "        const nameAttr = cfg.nameAttr || \"data-lucide\";",
        "        const extraAttrs = cfg.attrs || {};",
        "        const root = cfg.root || document;",
        "",
        "        for (const el of Array.from(root.querySelectorAll(\"[\" + nameAttr + \"]\"))) {",
        "            const name = el.getAttribute(nameAttr);",
        "            if (name == null) continue;",
        "            const nodes = Object.prototype.hasOwnProperty.call(icons, name) ? icons[name] : null;",
        "            if (!nodes) {",
        "                if (typeof console !== \"undefined\" && console.warn) {",
        "                    console.warn(\"Icon not found: \" + name);",
        "                }",
        "                continue;",
        "            }",
        "",
        "            const elAttrs = {};",
        "            for (const attr of Array.from(el.attributes)) {",
        "                elAttrs[attr.name] = attr.value;",
        "            }",
        "",
        "            const a11y = hasA11yAttr(elAttrs) ? {} : { \"aria-hidden\": \"true\" };",
        "            const merged = Object.assign({}, DEFAULT_ATTRS, { \"data-lucide\": name }, a11y, extraAttrs, elAttrs);",
        "            const classes = Array.from(new Set([",
        "                \"lucide\",",
        "                \"lucide-\" + name,",
        "                ...splitClasses(elAttrs.class),",
        "                ...splitClasses(extraAttrs.class)",
        "            ]));",
        "            if (classes.length > 0) merged.class = classes.join(\" \");",
        "",
        "            const svg = buildSvgNode(\"svg\", merged, nodes);",
        "            if (el.parentNode) el.parentNode.replaceChild(svg, el);",
        "        }",
        "    }",
        "",
        "    window.lucide = { icons: ICONS, createIcons: createIcons };",
        "})();",
        ""
    ].join("\n");

    fs.writeFileSync(outPath, output, "utf8");
    const outHash = "sha384-" + crypto.createHash("sha384").update(fs.readFileSync(outPath)).digest("base64");
    console.log(`Generated ${path.relative(ROOT, outPath)} (${ICONS.length} icons, ${Buffer.byteLength(output, "utf8")} bytes)`);
    console.log(`SHA-384: ${outHash}`);
}

main();
