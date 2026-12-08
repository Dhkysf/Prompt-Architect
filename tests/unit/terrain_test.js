const assert = require("assert");
const fs = require("fs");
const path = require("path");

const { ROOT } = require("../helpers/harness");
const { generateTerrainSvg } = require("../../tools/gen_terrain");

const SVG_PATH = path.join(ROOT, "assets", "hero-terrain.svg");

function parsePathVertices(d) {
    const pts = [];
    const tokens = d.match(/[MLZ]|-?\d+(?:\.\d+)?/g) || [];
    let i = 0;
    while (i < tokens.length) {
        const tok = tokens[i];
        if (tok === "M" || tok === "L") {
            const x = Number(tokens[i + 1]);
            const y = Number(tokens[i + 2]);
            pts.push([x, y]);
            i += 3;
        } else if (tok === "Z") {
            if (pts.length > 0) pts.push([pts[0][0], pts[0][1]]);
            i += 1;
        } else {
            i += 1;
        }
    }
    return pts;
}

function getPathsByFill(svg, fillValue) {
    const paths = [];
    const re = new RegExp(`<path\\b[^>]*\\bd="([^"]+)"[^>]*\\bfill="${fillValue}"`, "g");
    for (const m of svg.matchAll(re)) {
        paths.push(m[1]);
    }
    return paths;
}

function getViewBox(svg) {
    const m = svg.match(/viewBox="0\s+0\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)"/);
    assert.ok(m, "SVG must have viewBox='0 0 WIDTH HEIGHT'");
    return { width: Number(m[1]), height: Number(m[2]) };
}

const cases = [
    ["generator is deterministic, matches committed SVG, and is under 120 KB", () => {
        const svg1 = generateTerrainSvg();
        const svg2 = generateTerrainSvg();
        assert.strictEqual(svg1, svg2, "generateTerrainSvg() must be deterministic");
        const committed = fs.readFileSync(SVG_PATH, "utf8");
        assert.strictEqual(committed, svg1, "assets/hero-terrain.svg must match generateTerrainSvg()");
        const bytes = Buffer.byteLength(svg1, "utf8");
        assert.ok(bytes < 120 * 1024, `Expected SVG < 120 KB, got ${bytes} bytes`);
    }],
    ["no fill path contains a vertical segment > 8 px", () => {
        const svg = fs.readFileSync(SVG_PATH, "utf8");
        const fills = getPathsByFill(svg, "#060608");
        assert.ok(fills.length > 0, "Expected at least one fill path");
        for (const d of fills) {
            const pts = parsePathVertices(d);
            for (let i = 1; i < pts.length; i++) {
                const [x1, y1] = pts[i - 1];
                const [x2, y2] = pts[i];
                const dx = Math.abs(x2 - x1);
                const dy = Math.abs(y2 - y1);
                if (dy > 8 && (dx <= 8 || dx < dy * 0.5)) {
                    assert.fail(`Vertical segment > 8px in fill path: (${x1},${y1}) -> (${x2},${y2})`);
                }
            }
        }
    }],
    ["every mass's last ridge point is at y >= 0.92 * HEIGHT", () => {
        const svg = fs.readFileSync(SVG_PATH, "utf8");
        const { height } = getViewBox(svg);
        const minLastY = 0.92 * height;
        const strokes = getPathsByFill(svg, "none");
        assert.ok(strokes.length > 0, "Expected at least one stroke path");
        for (const d of strokes) {
            const pts = parsePathVertices(d);
            assert.ok(pts.length >= 2, "Stroke path must have at least 2 points");
            const lastY = pts[pts.length - 1][1];
            assert.ok(lastY >= minLastY, `Expected last ridge point y >= ${minLastY}, got ${lastY}`);
        }
    }],
    ["no fill covers the center band (38%..62% of width) above 0.85 * HEIGHT", () => {
        const svg = fs.readFileSync(SVG_PATH, "utf8");
        const { width, height } = getViewBox(svg);
        const bandMinX = 0.38 * width;
        const bandMaxX = 0.62 * width;
        const minAllowedY = 0.85 * height;
        const fills = getPathsByFill(svg, "#060608");
        for (const d of fills) {
            const pts = parsePathVertices(d);
            for (let i = 1; i < pts.length; i++) {
                const [x1, y1] = pts[i - 1];
                const [x2, y2] = pts[i];
                const segMinX = Math.min(x1, x2);
                const segMaxX = Math.max(x1, x2);
                const lo = Math.max(segMinX, bandMinX);
                const hi = Math.min(segMaxX, bandMaxX);
                if (lo <= hi) {
                    if (x1 === x2) {
                        assert.ok(Math.min(y1, y2) >= minAllowedY, `Fill enters center band above ${minAllowedY} at x=${x1}`);
                    } else {
                        const yLo = y1 + ((lo - x1) / (x2 - x1)) * (y2 - y1);
                        const yHi = y1 + ((hi - x1) / (x2 - x1)) * (y2 - y1);
                        assert.ok(yLo >= minAllowedY && yHi >= minAllowedY,
                            `Fill enters center band above ${minAllowedY}: (${x1},${y1}) -> (${x2},${y2})`);
                    }
                }
            }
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
