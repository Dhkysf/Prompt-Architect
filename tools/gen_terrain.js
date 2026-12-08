// Deterministic wireframe terrain generator for assets/hero-terrain.svg.
const fs = require("fs");
const path = require("path");

const OUT_PATH = path.resolve(__dirname, "..", "assets", "hero-terrain.svg");
const WIDTH = 1600;
const HEIGHT = 720;

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createNoise2D(seed) {
    const rand = mulberry32(seed);
    const size = 64;
    const grid = new Float64Array(size * size);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();

    const sample = (ix, iy) => grid[(iy & (size - 1)) * size + (ix & (size - 1))];
    const smooth = (t) => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;

    return function noise(x, y) {
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const sx = smooth(x - x0);
        const sy = smooth(y - y0);
        const n0 = lerp(sample(x0, y0), sample(x0 + 1, y0), sx);
        const n1 = lerp(sample(x0, y0 + 1), sample(x0 + 1, y0 + 1), sx);
        return lerp(n0, n1, sy);
    };
}

function fbm(noise, x, y) {
    return (
        noise(x, y) * 0.6 +
        noise(x * 2.1 + 11.3, y * 2.1 + 5.7) * 0.28 +
        noise(x * 4.3 + 23.1, y * 4.3 + 17.9) * 0.12
    );
}

function r1(n) {
    return Math.round(n * 10) / 10;
}

function buildFlank({ noise, xStart, xEnd, stepX, slices, side }) {
    const out = [];
    for (let i = 0; i < slices; i++) {
        const t = i / (slices - 1); // 0 = back, 1 = front
        const baseDrop = 225 + t * 235;
        const peakAmp = 240 - t * 65;
        const opacity = (0.045 + t * 0.175).toFixed(3);
        const pts = [];

        for (let x = xStart; x <= xEnd; x += stepX) {
            const u = (x - xStart) / (xEnd - xStart); // 0..1 across flank
            // Mountain envelope: tall outer edge, sloping down into central valley
            const distFromOuter = side === "left" ? u : 1 - u;
            const envelope = Math.pow(Math.max(0, 1 - distFromOuter), 1.35);
            const ridge = Math.sin(distFromOuter * Math.PI * 1.45 + t * 1.1) * 0.28 + 0.72;
            const n = fbm(noise, x * 0.0055 + t * 0.45, i * 0.26);
            const y = Math.min(HEIGHT - 4, baseDrop - envelope * ridge * peakAmp * (0.52 + n * 0.78));
            pts.push([r1(x), r1(y)]);
        }

        const lineD = pts.map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${x} ${y}`).join(" ");
        const fillD = `${lineD} L${r1(xEnd)} ${HEIGHT} L${r1(xStart)} ${HEIGHT} Z`;
        out.push(`<path d="${fillD}" fill="#060608"/>`);
        out.push(`<path d="${lineD}" fill="none" stroke="#ffffff" stroke-opacity="${opacity}" stroke-width="0.8"/>`);
    }
    return out;
}

function generateTerrainSvg() {
    const noiseLeft = createNoise2D(1337);
    const noiseRight = createNoise2D(4242);

    const leftPaths = buildFlank({
        noise: noiseLeft,
        xStart: -40,
        xEnd: 620,
        stepX: 16,
        slices: 38,
        side: "left"
    });

    const rightPaths = buildFlank({
        noise: noiseRight,
        xStart: 980,
        xEnd: 1640,
        stepX: 16,
        slices: 38,
        side: "right"
    });

    return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">`,
        ...leftPaths,
        ...rightPaths,
        `</svg>`,
        ""
    ].join("\n");
}

if (require.main === module) {
    fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    const svg = generateTerrainSvg();
    fs.writeFileSync(OUT_PATH, svg, "utf8");
    console.log(`Generated ${path.relative(process.cwd(), OUT_PATH)} (${Buffer.byteLength(svg, "utf8")} bytes)`);
}

module.exports = { generateTerrainSvg };
