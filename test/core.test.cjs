const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Worker } = require("node:worker_threads");
const { once } = require("node:events");
const fs = require("node:fs");
const {
  graph,
  defaults,
  status,
  shortest,
  caption,
  withSummary,
} = require("../dist/graph");
async function analyze(t, files) {
  const w = new Worker("./dist/worker.js");
  t.after(() => w.terminate());
  const run = async (changes, ids = Object.keys(files)) => {
    w.postMessage({ files: ids, changes: Object.entries(changes) });
    const [model] = await once(w, "message");
    assert.equal(model.error, undefined);
    assert.deepEqual(model.warnings, []);
    return model;
  };
  return [await run(files), run];
}
test("project routes keep both page.cpp paths, preserve direct calls and share data.cpp", async (t) => {
  const files = fs
    .readdirSync("demo", { recursive: true })
    .filter((p) => /\.(cpp|h)$/.test(p))
    .map((p) => p.replaceAll("\\", "/"));
  const [m] = await analyze(
    t,
    Object.fromEntries(
      files.map((p) => [p, fs.readFileSync("demo/" + p, "utf8")]),
    ),
  );
  const g = graph(m, defaults);
  assert.deepEqual(g.order, [
    "main.cpp",
    "account/page.cpp",
    "account/user.cpp",
    "data.cpp",
    "store/page.cpp",
    "store/product.cpp",
    "reader.h",
  ]);
  assert.equal(g.incoming.get("data.cpp").length, 2);
  assert.deepEqual(
    g.out.get("main.cpp").map((e) => e.to),
    ["account/page.cpp", "store/page.cpp"],
  );
  assert.deepEqual(shortest(g, "main.cpp", "data.cpp"), g.order.slice(0, 4));
  assert.equal(g.edges.length, 6);
  assert.equal(
    graph(m, { ...defaults, bfs: true, root: "main.cpp" }).order[2],
    "store/page.cpp",
  );
  assert.equal(
    graph(m, { ...defaults, reverse: true, root: "data.cpp" }).order.length,
    6,
  );
  assert.equal(graph(m, { ...defaults, fold: ["main.cpp"] }).order.length, 2);
  assert.equal(graph(m, { ...defaults, kinds: ["include"] }).edges.length, 6);
});
test("cycles, recursion, multiple roots, indirect and direct edges", async (t) => {
  const [m] = await analyze(t, {
    "a.cpp": "void a(){b();a();}",
    "b.cpp": "void b(){a();}",
    "c.cpp": "int main(){d(); e();}",
    "d.cpp": "void d(){e();}",
    "e.cpp": "void e(){}",
    "f.c": "int main(void){return 0;}",
  });
  const g = graph(m, defaults);
  assert.equal(g.roots.length, 3);
  assert.equal(g.edges.filter((e) => e.cycle).length, 2);
  assert.equal(g.out.get("c.cpp").length, 2);
  assert.equal(
    graph(m, { ...defaults, fn: true }).edges.filter((e) => e.cycle).length,
    3,
  );
});
test("Qt, constructor, inherited class and object methods", async (t) => {
  const [m] = await analyze(t, {
    "a.cpp":
      "int main(){ Window w(42); w.show(); connect(button, &Button::clicked, &w, &Window::run); }",
    "w.cpp":
      "Window::Window(int n){} void Window::show(){} void Window::run(){}",
    "w.h": "class Window: public Base {};",
    "b.h": "class Base {};",
  });
  assert.deepEqual(
    m.links.map((s) => s.kind),
    ["call", "call", "signal", "base"],
  );
  assert.equal(graph(m, defaults).items.size, 3);
  assert.equal(graph(m, { ...defaults, merge: false }).items.size, 4);
});
test("ambiguous overload is not resolved by guessing, incremental delete and edit", async (t) => {
  const [m, run] = await analyze(t, {
    "main.c": "int main(){ f(1); }",
    "a.cpp": "void f(int n){}",
    "b.cpp": "void f(float n){}",
  });
  assert.equal(m.links.length, 0);
  assert.match(m.issues[0].label, /多个候选/);
  const r = await run({ "main.c": "int main(){\n f(3);\n}" }, [
    "main.c",
    "a.cpp",
  ]);
  assert.equal(r.links[0].line, 1);
  assert.equal(r.files.length, 2);
  assert.equal(
    status(r.files[1], { "main.c": { state: 2, hash: m.files[2].hash } }),
    5,
  );
});
test("UTF-16 locations, comments, nested calls and string literals", async (t) => {
  const [m] = await analyze(t, {
    "a.cpp": 'int main(){/*中文*/ f(); const char* x="g()"; }',
    "b.cpp": "void f(){} void g(){}",
  });
  assert.equal(m.links.length, 1);
  assert.equal(m.links[0].col, "int main(){/*中文*/ ".length);
});
test("file summaries, captions, snake_case roles and merged header descriptions", async (t) => {
  const files = fs
    .readdirSync("demo", { recursive: true })
    .filter((p) => /\.(cpp|h)$/.test(p))
    .map((p) => p.replaceAll("\\", "/"));
  const [demo] = await analyze(
    t,
    Object.fromEntries(
      files.map((p) => [p, fs.readFileSync("demo/" + p, "utf8")]),
    ),
  );
  const g = graph(demo, defaults);
  assert.deepEqual(
    g.order.map((id) => caption(g.items.get(id))),
    [
      "main.cpp（程序入口）",
      "page.cpp（用户登录）",
      "user.cpp（查找用户）",
      "data.cpp（读取数据）",
      "page.cpp（浏览内容）",
      "product.cpp（加载商品）",
      "reader.h（函数接口声明）",
    ],
  );
  assert.ok(demo.functions.every((fn) => Boolean(fn.summary)));
  assert.equal(caption(demo.functions[0]), demo.functions[0].name);
  assert.equal(withSummary("x.cpp", undefined), "x.cpp");

  const [m] = await analyze(t, {
    "server_main.cpp": "int main(){ return 0; }",
    "login_dialog.h": "class LoginDialog {};",
    "user_service.cpp": "void register_user(){}",
    "net.h": "// @brief 网络封包调度器\nclass Dispatcher {};",
    "net.cpp": '#include "net.h"\n',
    "cache.cpp": "// 本地内存缓存模块\nvoid clearCache(){}",
  });
  const merged = graph(m, defaults);
  assert.equal(
    caption(merged.items.get("server_main.cpp")),
    "server_main.cpp（服务端入口）",
  );
  assert.equal(
    caption(merged.items.get("login_dialog.h")),
    "login_dialog.h（登录界面声明）",
  );
  assert.equal(
    caption(merged.items.get("user_service.cpp")),
    "user_service.cpp（用户业务处理）",
  );
  assert.equal(
    caption(merged.items.get("net.cpp")),
    "net.cpp（网络封包调度器）",
  );
  assert.equal(
    caption(merged.items.get("cache.cpp")),
    "cache.cpp（本地内存缓存模块）",
  );
});
