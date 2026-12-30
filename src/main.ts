import * as v from "vscode";
import { Worker } from "node:worker_threads";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import {
  graph,
  caption,
  withSummary,
  empty,
  defaults,
  status,
  states,
  RecordsMap,
  Site,
  Item,
  Model,
} from "./graph";

const glob = "**/*.{c,C,cc,cpp,cxx,h,H,hh,hpp,hxx,inl,CPP,HPP}";
type Row = { id: string; ref?: boolean; group?: string };
export function activate(ctx: v.ExtensionContext) {
  let model = empty,
    g = graph(model, defaults),
    panel: v.WebviewPanel | undefined,
    worker: Worker | undefined;
  let current = "",
    files = new Map<string, v.Uri>(),
    items = new Map<string, Item>();
  const summaries=ctx.workspaceState.get<Record<string,string>>('fileSummaries',{})
  let original=new Map<string,string>()
  function applySummaries(){
   for(const n of model.files)n.summary=summaries[n.file]||original.get(n.file)
   for(const n of model.functions)n.summary=summaries[n.file]||original.get(n.file)
   g=graph(model,defaults)
  }
  async function editSummary(file:string){
   const n=items.get(file)
   if(!n||!files.has(file))return
   const value=await v.window.showInputBox({title:'文件说明 · '+file,value:n.summary,prompt:'保存在本工作区，清空恢复自动说明',validateInput:s=>s.trim().length>28?'请简写到 28 字以内':undefined})
   if(value===undefined)return
   if(value.trim())summaries[file]=value.trim()
   else delete summaries[file]
   await ctx.workspaceState.update('fileSummaries',summaries)
   applySummaries();update()
  }
  let records = ctx.workspaceState.get<RecordsMap>("records", {});
  let message = "正在分析…",
    busy = false,
    again = false,
    force = false,
    loaded = false,
    dead = false;
  const dirty = new Set<string>();
  const change = new v.EventEmitter<void>();
  const send = (data: object) => panel?.webview.postMessage(data);
  let initialFocus = false;
  const sync = () =>
    send({ type: "data", model, records, current, message, initialFocus });
  function update() {
    change.fire();
    sync();
  }
  function onError(e: unknown) {
    void v.window.showErrorMessage("CodeTree · " + String(e));
  }
  function analyze(changes: [string, string][], ids: string[]) {
    const w = (worker ??= new Worker(join(__dirname, "worker.js")));
    return new Promise<Model>((resolve, reject) => {
      function cleanup() {
        w.off("message", ok);
        w.off("error", fail);
        w.off("exit", exit);
      }
      function fail(e: unknown) {
        cleanup();
        worker = undefined;
        void w.terminate();
        reject(e);
      }
      function exit() {
        fail("解析进程停止");
      }
      function ok(data: Model & { error?: string }) {
        if (data.error) return fail(data.error);
        cleanup();
        resolve(data);
      }
      w.once("message", ok);
      w.once("error", fail);
      w.once("exit", exit);
      w.postMessage({ changes, files: ids });
    });
  }
  async function scan(full = false) {
    if (dead) return;
    force ||= full;
    if (busy) {
      again = true;
      return;
    }
    const all = force || !worker;
    force = false;
    busy = true;
    const changed = new Set(dirty);
    dirty.clear();
    message = "正在分析…";
    update();
    try {
      const next = new Map<string, v.Uri>(),
        changes: [string, string][] = [],
        warnings: string[] = [];
      const roots = v.workspace.workspaceFolders ?? [];
      for (const folder of roots) {
        const config = v.workspace.getConfiguration("codetree", folder.uri);
        const max = config.get<number>("maxFiles")!;
        const found = await v.workspace.findFiles(
          new v.RelativePattern(folder, glob),
          config.get("exclude"),
          max + 1,
        );
        if (found.length > max)
          warnings.push(
            folder.name + " 已达 " + max + " 文件限制，可在设置调整",
          );
        for (const uri of found.slice(0, max)) {
          if (/\/(moc_|ui_|qrc_)[^/]+\.(cpp|h)$/i.test(uri.path)) continue;
          const id = (
            (roots.length > 1
              ? folder.index + 1 + "-" + folder.name + "/"
              : "") + v.workspace.asRelativePath(uri, false)
          ).replace(/\\/g, "/");
          if (
            all ||
            files.get(id)?.toString() !== uri.toString() ||
            changed.has(uri.toString())
          ) {
            try {
              if ((await v.workspace.fs.stat(uri)).size > 2 * 1024 * 1024) {
                warnings.push("超过 2 MB，跳过 " + id);
                continue;
              }
              const data = await v.workspace.fs.readFile(uri);
              changes.push([id, new TextDecoder().decode(data)]);
            } catch {
              warnings.push("无法读取 " + id);
              continue;
            }
          }
          next.set(id, uri);
        }
      }
      if (dead) return;
      const data = await analyze(changes, [...next.keys()]);
      data.warnings.push(...warnings);
      files = next;
      model = data;
      original=new Map(model.files.map(n=>[n.file,n.summary??'']))
      applySummaries()
      items = new Map(
        [...model.files, ...model.functions].map((n) => [n.id, n]),
      );
      if (!items.has(current)) current = g.order[0] ?? "";
      loaded = true;
      message = roots.length
        ? model.files.length
          ? ""
          : "未找到 C/C++ 文件，请检查排除设置或打开源码目录"
        : "请先打开一个 C/C++ 项目文件夹";
    } catch (e) {
      message = "分析失败 · " + String(e);
      if (!dead) onError(e);
    } finally {
      busy = false;
      if (!dead) update();
      if (again) {
        again = false;
        void scan();
      }
    }
  }
  const ensure = () => {
    if (!busy && !loaded) void scan();
  };
  function mark(id: string, state?: number, note?: string, merge = true) {
    const n = (merge ? g.items.get(id) : undefined) ?? items.get(id);
    if (!n) return;
    const old = records[id];
    records[id] = {
      state: state ?? old?.state ?? 0,
      hash: state === undefined && old ? old.hash : n.hash,
      note: note ?? old?.note ?? "",
    };
    void ctx.workspaceState.update("records", records);
    change.fire();
    send({ type: "records", records });
  }
  async function jump(site: Site, id?: string) {
    const uri = files.get(site.file);
    if (!uri) return;
    const doc = await v.workspace.openTextDocument(uri);
    const pos = doc.validatePosition(new v.Position(site.line, site.col));
    const group = panel?.viewColumn;
    const viewColumn = group
      ? group === 1
        ? v.ViewColumn.Two
        : v.ViewColumn.One
      : v.ViewColumn.Active;
    await v.window.showTextDocument(doc, {
      viewColumn,
      preview: true,
      selection: new v.Range(pos, pos),
    });
    if (id && items.has(id)) {
      current = id;
      if (!records[id]?.state) mark(id, 1);
      send({ type: "select", id });
    }
  }
  function select(id: string) {
    const item = items.get(id);
    if (item) return jump(item, id);
  }
  async function note(id = current) {
    const n = items.get(id);
    if (!n) return;
    const value = await v.window.showInputBox({
      title: "阅读笔记 · " + n.name,
      value: records[id]?.note ?? "",
      prompt: "回车保存，清空可删除",
    });
    if (value !== undefined) mark(id, undefined, value);
  }
  async function save(m: any) {
    if (
      !["md", "mmd", "json", "png", "svg"].includes(m.ext) ||
      typeof m.content !== "string"
    )
      return;
    const base = v.workspace.workspaceFolders?.[0]?.uri;
    const uri = await v.window.showSaveDialog({
      defaultUri: base && v.Uri.joinPath(base, "CodeTree." + m.ext),
      filters: { CodeTree: [m.ext] },
    });
    if (uri) {
      await v.workspace.fs.writeFile(
        uri,
        Buffer.from(m.content, m.ext === "png" ? "base64" : "utf8"),
      );
      void v.window.showInformationMessage("已导出 " + uri.fsPath);
    }
  }
  function open() {
    if (panel) {
      panel.reveal(panel.viewColumn);
      ensure();
      return;
    }
    const dir = v.Uri.joinPath(ctx.extensionUri, "dist");
    const p = (panel = v.window.createWebviewPanel(
      "codetree.graph",
      "CodeTree · 代码阅读图",
      v.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [dir],
      },
    ));
    p.onDidDispose(() => {
      panel = undefined;
    });
    const web = p.webview,
      asset = (f: string) => web.asWebviewUri(v.Uri.joinPath(dir, f)),
      nonce = randomBytes(16).toString("hex");
    web.onDidReceiveMessage(async (m) => {
      try {
        switch (m.type) {
          case "ready":
            sync();
            initialFocus = false;
            break;
          case "refresh":
            await scan(true);
            break;
          case "open":
            await select(m.id);
            break;
          case "lookup": {
            const issue = model.issues.find(
              (i) => i.file === m.file && i.line === m.line && i.col === m.col,
            );
            if (!issue) break;
            await jump(issue);
            await v.commands.executeCommand("editor.action.revealDefinition");
            break;
          }
          case "site":
            if (Number.isInteger(m.line) && Number.isInteger(m.col))
              await jump(m);
            break;
          case "state":
            if (Number.isInteger(m.state) && states[m.state])
              mark(m.id, m.state, undefined, m.merge);
            break;
          case "summary":await editSummary(m.file);break;
          case "note":
            await note(m.id);
            break;
          case "save":
            if (ctx.extensionMode === v.ExtensionMode.Test)
              {testLog.push("saved " + m.ext + " " + m.content.length);
 if(m.ext==='png')testImage=m.content;}
            else await save(m);
            break;
          case "error":
            onError(m.text);
            break;
          case "test":
            if (ctx.extensionMode === v.ExtensionMode.Test)
              testLog.push(m.text);
        }
      } catch (e) {
        onError(e);
      }
    });
    web.html =
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-' +
      nonce +
      "'; style-src " +
      web.cspSource +
      " 'unsafe-inline'; worker-src blob:; connect-src " +
      web.cspSource +
      '; img-src data: blob:;"><link rel="stylesheet" href="' +
      asset("view.css") +
      '"></head><body><div id="app" data-worker="' +
      asset("layout.js") +
      '" data-test="' +
      (ctx.extensionMode === v.ExtensionMode.Test) +
      '"></div><script nonce="' +
      nonce +
      '" src="' +
      asset("view.js") +
      '"></script></body></html>';
    ensure();
  }
  const tree = v.window.createTreeView<Row>("codetree.files", {
    treeDataProvider: {
      onDidChangeTreeData: change.event,
      getChildren(row) {
        if (!row) {
          ensure();
          const roots = g.roots
            .filter((id) => !g.solo(id) || g.items.get(id)?.entry)
            .map((id) => ({ id }));
          if (roots.length < g.roots.length) roots.push({ id: "@solo" });
          return [{ id: "@open" }, ...roots];
        }
        if (row.id === "@open") return [];
        if (row.id === "@solo")
          return g.roots
            .filter((id) => g.solo(id) && !g.items.get(id)?.entry)
            .map((id) => ({ id }));
        if (row.ref) return [];
        return (g.out.get(row.id) ?? []).map((e) => ({
          id: e.to,
          ref: g.parent.get(e.to) !== row.id,
        }));
      },
      getTreeItem(row) {
        if (row.id === "@open") {
          const open = new v.TreeItem("打开代码阅读图");
          open.iconPath = new v.ThemeIcon("type-hierarchy");
          open.command = { command: "codetree.open", title: "打开代码阅读图" };
          return open;
        }
        if (row.id === "@solo") return new v.TreeItem("无已知调用关系", 1);
        const n = g.items.get(row.id)!;
        const item = new v.TreeItem(
          (row.ref ? "↗ " : "") + g.rank.get(row.id) + "  " + caption(n),
          !row.ref && g.out.get(row.id)?.length ? 1 : 0,
        );
        item.description = states[status(n, records)];
        item.tooltip = withSummary(row.id, n.summary);
        item.iconPath = new v.ThemeIcon(
          n.entry ? "run" : status(n, records) === 2 ? "pass" : "file-code",
        );
        item.command = {
          command: "codetree.jump",
          title: "打开源码",
          arguments: [row.id],
        };
        return item;
      },
    },
  });
  function locate(ed?: v.TextEditor) {
    if (!ed) return;
    const id = [...files].find(
      ([, u]) => u.toString() === ed.document.uri.toString(),
    )?.[0];
    const line = ed.selection.active.line;
    if (id)
      return (
        model.functions.find(
          (f) => f.file === id && line >= f.line && line <= f.end,
        )?.id ?? id
      );
  }
  const nav = (d: number) =>
    select(g.order[g.order.indexOf(g.resolve(current)) + d]);
  const commands: Record<string, (...a: any[]) => unknown> = {
    open,
    refresh: () => scan(true),
    jump: select,
    note: () => note(locate(v.window.activeTextEditor) ?? current),
    prev: () => nav(-1),
    next: () => nav(1),
    focus: async () => {
      const ed = v.window.activeTextEditor;
      if (!loaded && !busy) await scan();
      while (busy && !dead)
        await new Promise((resolve) => setTimeout(resolve, 60));
      const id = locate(ed);
      if (id) {
        current = id;
        initialFocus = !panel;
      }
      open();
      if (id) send({ type: "focus", id });
    },
  };
  for (const [name, run] of Object.entries(commands))
    ctx.subscriptions.push(v.commands.registerCommand("codetree." + name, run));
  let timer: NodeJS.Timeout;
  function schedule(uri?: v.Uri) {
    if (uri) dirty.add(uri.toString());
    else force = true;
    clearTimeout(timer);
    timer = setTimeout(() => void scan(), 550);
  }
  const watcher = v.workspace.createFileSystemWatcher(glob);
  let testImage=""
  const testLog: string[] = [];
  ctx.subscriptions.push(
    tree,
    change,
    watcher,
    tree.onDidChangeVisibility((e) => {
      if (e.visible) ensure();
    }),
    change.event(() => {
      tree.message =
        message ||
        g.order.filter((id) => status(g.items.get(id)!, records) === 2).length +
          " / " +
          g.order.length +
          " 已阅读";
    }),
    watcher.onDidChange(schedule),
    watcher.onDidCreate(schedule),
    watcher.onDidDelete(schedule),
    v.workspace.onDidChangeWorkspaceFolders(() => schedule()),
    v.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("codetree")) schedule();
    }),
    v.window.onDidChangeTextEditorSelection((e) => {
      if (!panel || !e.kind) return;
      const id = locate(e.textEditor);
      if (id) {
        current = id;
        send({ type: "select", id });
      }
    }),
    {
      dispose() {
        dead = true;
        clearTimeout(timer);
        panel?.dispose();
        void worker?.terminate();
      },
    },
  );
  if (ctx.extensionMode === v.ExtensionMode.Test)
    return { send, testLog, getModel: () => model, getImage:()=>testImage };
}
