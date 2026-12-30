const fs = require("node:fs"),
  bundle = require("esbuild").buildSync;
fs.mkdirSync("dist", { recursive: true });
const root = "node_modules/@vscode/tree-sitter-wasm/wasm/";
for (const name of [
  "tree-sitter.js",
  "tree-sitter.wasm",
  "tree-sitter-cpp.wasm",
])
  fs.copyFileSync(root + name, "dist/" + name);
fs.copyFileSync("node_modules/elkjs/lib/elk-worker.min.js", "dist/layout.js");
const base = {
  bundle: true,
  outdir: "dist",
  target: "es2022",
  legalComments: "eof",
};
bundle({
  ...base,
  platform: "node",
  entryPoints: ["src/main.ts", "src/worker.ts", "src/graph.ts"],
  external: ["vscode", "./tree-sitter.js"],
});
const result = bundle({
  ...base,
  platform: "browser",
  entryPoints: ["src/view.tsx"],
  minify: true,
  metafile: true,
});
const modules = new Set(["elkjs", "@vscode/tree-sitter-wasm"]);
for (const p of Object.keys(result.metafile.inputs)) {
  const m = p.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (m) modules.add(m[1]);
}
let licenses =
  "Tree-sitter C++ grammar: https://github.com/tree-sitter/tree-sitter-cpp (MIT, Copyright (c) 2014 Max Brunsfeld)\nELK source: https://github.com/kieler/elkjs\n";
for (const mod of modules) {
  const dir = "node_modules/" + mod;
  const lic = fs
    .readdirSync(dir)
    .find((n) => /^license(\.md|\.txt)?$/i.test(n));
  licenses +=
    "\n" +
    mod +
    "\n" +
    (lic
      ? fs.readFileSync(dir + "/" + lic, "utf8")
      : require("./" + dir + "/package.json").license) +
    "\n";
}
const normalized = licenses.replace(/\r\n/g, "\n");
const current = fs.existsSync("THIRD_PARTY.txt")
  ? fs.readFileSync("THIRD_PARTY.txt", "utf8").replace(/\r\n/g, "\n")
  : "";
if (normalized !== current) fs.writeFileSync("THIRD_PARTY.txt", normalized);
