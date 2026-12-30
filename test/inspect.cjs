const { Worker } = require("node:worker_threads"),
  fs = require("node:fs"),
  path = require("node:path");
const { graph, defaults, caption } = require("../dist/graph.js");
const root = process.argv[2] ?? "demo";
const files = fs
  .readdirSync(root, { recursive: true })
  .filter(
    (f) =>
      /\.(cpp|c|h|hpp)$/i.test(f) &&
      !/(build|third_party|_autogen|node_modules|ui_|moc_)/.test(f),
  )
  .map((f) => f.replaceAll("\\", "/"));
const w = new Worker(path.resolve("dist/worker.js"));
w.on("message", (m) => {
  w.terminate();
  if (m.error) throw Error(m.error);
  const g = graph(m, defaults);
  console.log(
    m.files.length,
    "files",
    m.functions.length,
    "functions",
    m.links.length,
    "links",
    m.issues.length,
    "unresolved",
    m.warnings.length,
    "warnings",
  );
  for (const id of g.order.slice(0, 40))
    console.log(
      g.items.get(id).entry ? "*" : " ",
      caption(g.items.get(id)),
      "->",
      g.out
        .get(id)
        .map((e) => caption(g.items.get(e.to)))
        .join(", "),
    );
});
w.postMessage({
  files,
  changes: files.map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]),
});
