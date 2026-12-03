const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const files = fs.readdirSync(__dirname)
    .filter(f => f.endsWith("_test.js"))
    .sort();

let failed = 0;
for (const file of files) {
    const res = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: "inherit" });
    if (res.error || res.status !== 0) {
        failed += 1;
    }
}

console.log(`${files.length} files, ${failed} failed`);
if (failed > 0) {
    process.exit(1);
}
