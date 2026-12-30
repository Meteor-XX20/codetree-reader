const v = require("vscode"),
  fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict");
const log = (...args) =>
  fs.appendFileSync(
    path.join(__dirname, "../.test-results.txt"),
    args.join(" ") + "\n",
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
exports.run = async function () {
  let api;
  try {
    log("begin");
    api = await v.extensions
      .getExtension("meteor-xx20.codetree-reader")
      .activate();
    await v.commands.executeCommand("codetree.open");
    const wait = async (fn) => {
      for (let i = 0; i < 120; i++) {
        if (fn()) return;
        await sleep(150);
      }
      throw Error("timeout " + fn);
    };
    await wait(() => api.testLog.some((t) => t === "render files 7"));
    assert.equal(api.getModel().functions.length, 6);
    const click = async (file, line) => {
      await api.send({ type: "click", file });
      await wait(
        () =>
          v.window.activeTextEditor?.document.uri.path.endsWith("/" + file) &&
          v.window.activeTextEditor.selection.active.line === line,
      );
      log(
        "OK",
        file,
        "line",
        line + 1,
        "group",
        v.window.activeTextEditor.viewColumn,
      );
      assert.equal(v.window.activeTextEditor.viewColumn, 2);
    };
    await click("account/page.cpp", 0);
    await click("store/page.cpp", 0);
    await api.send({ type: "edge" });
    await wait(
      () =>
        v.window.activeTextEditor?.document.uri.path.endsWith(
          "/account/page.cpp",
        ) && v.window.activeTextEditor.selection.active.line === 3,
    );
    log("OK arrow to call site");
    for (const ext of ["png", "svg", "md", "mmd", "json"]) {
      await api.send({ type: "export" });
      await sleep(200);
      await api.send({ type: "format", ext });
      await wait(() =>
        api.testLog.some(
          (t) =>
            t.startsWith("saved " + ext + " ") && Number(t.split(" ")[2]) > 60,
        ),
      );
    }
    await api.send({type:'inspect'})
    await wait(()=>api.testLog.some(s=>s.includes('main.cpp（程序入口）')))
    await api.send({type:'stars'})
    await wait(()=>api.testLog.includes('render stars files 7'))
    await sleep(600)
    await api.send({type:'inspect'})
    await wait(()=>api.testLog.filter(s=>s.includes('main.cpp（程序入口）')).length===2)
    await click('main.cpp',0)
    await api.send({type:'export'})
    await sleep(300)
    await api.send({type:'format',ext:'png'})
    await wait(()=>api.testLog.filter(s=>s.startsWith('saved png')).length===2)
    fs.writeFileSync(path.join(__dirname,'../.test-stars.png'),Buffer.from(api.getImage(),'base64'))
    await click('store/page.cpp',0)
    await api.send({type:'edge'})
    await wait(()=>v.window.activeTextEditor.selection.active.line===3)
    await api.send({type:'scale'})
    await wait(()=>api.testLog.includes('render stars functions 6'))
    await sleep(450)
    await click('main.cpp',2)
    await api.send({type:'normal'})
    await api.send({ type: "mode" });
    await wait(() => api.testLog.some((t) => t === "render functions 6"));
    await click("account/page.cpp", 2);
    await click("store/page.cpp", 2);
    await click("main.cpp", 2);
    await sleep(400);
    log(JSON.stringify(api.testLog));
    assert.ok(api.testLog.every((s) => /^(render|clicked|saved)/.test(s)));
    log("PASS");
  } catch (e) {
    log(
      "FAIL",
      e.stack,
      JSON.stringify(api?.testLog),
      JSON.stringify(api?.getModel()?.warnings),
    );
    throw e;
  }
};
