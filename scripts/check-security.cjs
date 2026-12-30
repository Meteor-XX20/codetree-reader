const fs = require("node:fs");
const assert = require("node:assert/strict");

const banned = [
  ["child_process", /\bchild_process\b/],
  ["eval()", /\beval\s*\(/],
  ["new Function", /\bnew\s+Function\b/],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["WebSocket", /\bWebSocket\b/],
  ["fetch()", /\bfetch\s*\(/],
  ["http/https module", /require\s*\(\s*["'](?:node:)?https?["']\s*\)/],
  ["net module", /require\s*\(\s*["'](?:node:)?net["']\s*\)/],
];

for (const file of ["dist/main.js", "dist/worker.js"]) {
  const content = fs.readFileSync(file, "utf8");
  for (const [label, re] of banned) {
    assert.ok(!re.test(content), `${file} must not contain ${label}`);
  }
}

const mainJs = fs.readFileSync("dist/main.js", "utf8");
assert.ok(
  mainJs.includes("default-src 'none'"),
  "dist/main.js must preserve strict Webview CSP default-src 'none'",
);
assert.ok(
  !mainJs.includes("unsafe-eval"),
  "dist/main.js must not enable unsafe-eval in CSP",
);

console.log("PASS: dist security assertions (zero network/exec, strict CSP)");
