import React, { useState as state, useMemo, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  Node,
  NodeProps,
  ReactFlowInstance,
  Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import ELK from "elkjs/lib/elk-api";
import { toPng, toSvg } from "html-to-image";
import {
  graph,
  Model,
  Item,
  Site,
  Options,
  defaults,
  empty,
  RecordsMap,
  states,
  status,
  shortest,
  Pair,
  Kind,
} from "./graph";
import { caption, withSummary } from "./graph";
import {constellation} from './stars'
import {Star,skyEdges,skyBackground,skyWidth,skyHeight} from './sky'
import { documentFor } from "./export";
declare function acquireVsCodeApi(): { postMessage: (o: any) => void };
const vscode = acquireVsCodeApi(),
  app = document.getElementById("app")!;
const post = (type: string, data: object = {}) =>
  vscode.postMessage({ ...data, type });
const test = app.dataset.test === "true";
const report = (e: unknown) =>
  post(test ? "test" : "error", { text: String(e) });
window.addEventListener("error", (e) => report(e.message));
const elk = fetch(app.dataset.worker!)
  .then((r) => r.blob())
  .then((blob) => new ELK({ workerUrl: URL.createObjectURL(blob) }));
const names = {
  call: "直接调用",
  signal: "Qt 信号",
  include: "头文件",
  base: "类继承",
};
const colors = {
  call: "#529cf1",
  signal: "#2db99e",
  include: "#ab89ee",
  base: "#dc85b6",
};
const W = 250,
  H = 102;
type CardData = { star:boolean; degree:number;shared:boolean;item: Item; rank: number; fn: boolean; horiz: boolean };
type Box = Node<CardData, "card">;
const context = React.createContext<{
  records: RecordsMap;
  active: string;
  path: string[];
  fold: string[];
  toggle: (id: string) => void;
  children: Set<string>;
}>({
  records: {},
  active: "",
  path: [],
  fold: [],
  toggle: () => {},
  children: new Set(),
});
function Card({ data: { item: n, rank, fn, horiz, star,degree,shared } }: NodeProps<Box>) {
  const { active, records, path, fold, toggle, children } =
    React.useContext(context);
  const s = status(n, records);
  if(star)return <Star n={n} rank={rank} fn={fn} degree={degree} shared={shared} read={s} selected={active===n.id} route={path.includes(n.id)}/>
  const cls =
    active === n.id ? " selected" : path.includes(n.id) ? " route" : "";
  return (
    <div
      className={"card" + cls}
      title={
        withSummary(n.file, n.summary) +
        " · L" +
        (n.line + 1) +
        "\n单击打开源码"
      }
      data-file={n.file}
      data-id={n.id}
    >
      <Handle type="target" position={horiz ? Position.Left : Position.Top} />
      <div className="mini">
        <b>{String(rank).padStart(2, "0")}</b>
        <span>
          {n.entry
            ? "程序入口"
            : fn
              ? "函数"
              : n.file.split("/").slice(-2, -1)[0] || "文件"}
        </span>
        <i className={"s" + s} />
        {states[s]}
      </div>
      <strong>
        {fn?n.name+"()":caption(n)}
      </strong>
      <div className="mini">
        <span>
          {fn
            ? withSummary(n.file.split("/").pop()!, n.summary) +
              " · L" +
              (n.line + 1)
            : n.count + " 个函数 · " + (n.end + 1) + " 行"}
          {records[n.id]?.note ? "  ✎" : ""}
        </span>
        {children.has(n.id) && (
          <button
            className="nodrag fold"
            title="折叠或展开直接下级"
            onClick={(e) => {
              e.stopPropagation();
              toggle(n.id);
            }}
          >
            {fold.includes(n.id) ? "＋" : "−"}
          </button>
        )}
      </div>
      <Handle
        type="source"
        position={horiz ? Position.Right : Position.Bottom}
      />
    </div>
  );
}
const types = { card: Card };
function App() {
  const [model, setModel] = state<Model>(empty),
    [records, setRecords] = state<RecordsMap>({}),
    [message, msg] = state("正在分析…");
  const [stars,setStars]=state(false), [motion,setMotion]=state(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
 const w=stars?skyWidth:W,h=stars?skyHeight:H
 const [opt, options] = state<Options>(defaults),
    [tree, setTree] = state(false),
    [horiz, direction] = state(false);
  const [query, search] = state(""),
    [selected, choose] = state(""),
    [drawer, show] = state(""),
    [pair, setPair] = state<Pair>();
  const [external, externalToggle] = state(false);
  const issues = useMemo(
    () => model.issues.filter((i) => external || !i.external),
    [model, external],
  );
  const [from, start] = state(""),
    [to, end] = state(""),
    [rev, relayout] = state(0),
    [limit, more] = state(180);
  const [nodes, setNodes, onNodesChange] = useNodesState<Box>([]);
  const [edges, setEdges] = state<Edge[]>([]);
  const flow = useRef<ReactFlowInstance<Box, Edge> | null>(null);
  const g = useMemo(() => graph(model, opt), [model, opt]);
  const id = g.resolve(selected),
    active = g.rank.has(id) ? id : g.order[0],
    item = g.items.get(active);
  const rank = g.rank.get(active) ?? 0;
  const ids = useMemo(() => g.order.slice(0, limit), [g, limit]);
  const mapping = useMemo(
    () => new Map(ids.map((s, i) => [s, "n" + i])),
    [ids],
  );
  const visible = useMemo(
    () =>
      g.edges.filter(
        (e) =>
          mapping.has(e.from) &&
          mapping.has(e.to) &&
          (stars || !tree || g.parent.get(e.to) === e.from),
      ),
    [g, tree, mapping,stars],
  );
  const branch = useMemo(
    () => new Set([...g.out].filter(([, a]) => a.length).map(([k]) => k)),
    [g],
  );
  const path = useMemo(
    () => (from && to ? shortest(g, from, to) : []),
    [from, to, g],
  );
  const fold = opt.fold ?? [];
  const change = (p: Partial<Options>) => {
    options((v) => ({ ...v, ...p }));
    start("");
    end("");
    show("");
  };
  const open = (key: string) => {
    choose(key);
    post("open", { id: key });
    search("");
  };
  const go = (s: Site) => post("site", s);
  const toggle = (key: string) =>
    change({
      fold: fold.includes(key) ? fold.filter((i) => i !== key) : [...fold, key],
    });
  const menu = (key: string) => show(drawer === key ? "" : key);
  function mode(fn: boolean, isTree: boolean) {
    setTree(isTree);
    const target = fn
      ? (model.functions.find((n) => n.id === selected) ??
        model.functions.find((n) => n.file === item?.file))
      : item;
    choose((fn ? target?.id : target?.file) ?? "");
    change({ fn, root: undefined, fold: [] });
  }
  useEffect(() => {
    const receive = (ev: MessageEvent) => {
      const m = ev.data;
      if (m.type === "data") {
        if (m.current?.includes("#") && !model.files.length && m.initialFocus)
          options({ ...defaults, fn: true });
        setModel(m.model);
        setRecords(m.records);
        msg(m.message);
        choose(m.current);
        show("");
      }
      if (m.type === "records") setRecords(m.records);
      if (m.type === "select" || m.type === "focus") {
        choose(m.id);
        if (!m.id.includes("#"))
          options((prev) =>
            prev.fn ? { ...prev, fn: false, root: undefined, fold: [] } : prev,
          );
        if (m.type === "focus")
          options({ ...defaults, fn: m.id.includes("#") });
      }
      if(test&&m.type==="normal")setStars(false)
      if(test&&m.type==="stars") document.querySelector<HTMLButtonElement>('#stars')?.click()
      if(test&&m.type==="scale") document.querySelector<HTMLButtonElement>('#scale')?.click()
      if(test&&m.type==="inspect") post('test',{text:'render labels '+Array.from(document.querySelectorAll('.star-label, .card strong')).map(el=>el.textContent).join('|')})
      if (test && m.type === "click") {
        const hit = Array.from(
          document.querySelectorAll<HTMLElement>("[data-file]"),
        ).find((el) => el.dataset.file === m.file);
        if(hit){
 const orb=hit.querySelector<HTMLElement>('.orb')
 if(orb){
 const b=orb.getBoundingClientRect()
 const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
 if(!top?.closest('.stellar'))post('test',{text:'blocked '+top?.nodeName})
 else top.dispatchEvent(new MouseEvent('click',{bubbles:true}))
 }else hit.click()
}
        post("test", { text: hit ? "clicked " + m.file : "missing " + m.file });
      }
      if (test && m.type === "export")
        document.querySelector<HTMLButtonElement>("#export")?.click();
      if (test && m.type === "format")
        document.querySelector<HTMLButtonElement>("#save-" + m.ext)?.click();
      if (test && m.type === "edge")
        document
          .querySelector<SVGGElement>(".react-flow__edge")
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      if (test && m.type === "mode") options({ ...defaults, fn: true });
    };
    window.addEventListener("message", receive);
    post("ready");
    return () => window.removeEventListener("message", receive);
  }, []);
  useEffect(() => {
    let stale = false;
    async function layout() {
      const boxes: Box[] = ids.map((key, i) => ({
        id: "n" + i,
        type: "card",
        width:w,height:h,
        position: { x: 0, y: 0 },
        data: { item: g.items.get(key)!, rank: i + 1, horiz, fn: opt.fn,star:stars,shared:(g.incoming.get(key)?.length??0)>1,degree:(g.incoming.get(key)?.length??0)+(g.out.get(key)?.length??0) },
      }));
      if (!boxes.length) {
        setNodes([]);
        return;
      }
      if(stars){
         const points=constellation(ids,visible)
         boxes.forEach((b,i)=>b.position=points[i])
      } else try {
        const result = await (
          await elk
        ).layout({
          id: "root",
          layoutOptions: {
            "elk.algorithm": "layered",
            "elk.direction": horiz ? "RIGHT" : "DOWN",
            "elk.spacing.nodeNode": "34",
            "elk.layered.spacing.nodeNodeBetweenLayers": "68",
            "elk.separateConnectedComponents": "true",
          },
          children: boxes.map((b) => ({ id: b.id, width: W, height: H })),
          edges: visible.map((e, i) => ({
            id: "e" + i,
            sources: [mapping.get(e.from)!],
            targets: [mapping.get(e.to)!],
          })),
        });
        const coords = new Map(
          result.children?.map((n) => [n.id, { x: n.x!, y: n.y! }]),
        );
        for (const b of boxes) b.position = coords.get(b.id)!;
      } catch (e) {
        report(e);
        boxes.forEach(
          (b, i) =>
            (b.position = {
              x: (i % 4) * (W + 40),
              y: Math.floor(i / 4) * (H + 70),
            }),
        );
      }
      if (stale) return;
      setNodes(boxes);
      setTimeout(() => {
        if (!stale) {
          void flow.current?.fitView({
            padding: stars?.09:0.14,
            maxZoom: 1.1,
            minZoom: stars?.12:0.3,
          });
          if (test)
            post("test", {
              text:
                "render " + (stars?"stars ":"")+
                (opt.fn ? "functions" : "files") +
                " " +
                document.querySelectorAll("[data-file]").length,
            });
        }
      }, 220);
    }
    void layout();
    return () => {
      stale = true;
    };
  }, [g, horiz, visible, rev,stars]);
  useEffect(() => {
    setEdges(
      visible.map((e, i) => {
        const k = e.sites[0].kind,
          selected = e.from === active || e.to === active;
        const onPath = path.some(
          (s, j) => s === e.from && path[j + 1] === e.to,
        );
        const color = onPath ? "#21bd82" : e.cycle ? "#ef9743" : stars&&k==="call"?(selected?"#81eaff":"#75a3ee"):colors[k];
        const dim = path.length ? !onPath : active && !selected;
        return {
          id: "e" + i,
          source: mapping.get(e.from)!,
          target: mapping.get(e.to)!,
          data: { pair: e,lit:motion&&(path.length?onPath:selected) },
          type: stars?"trail":"default",
          interactionWidth: 24,
          markerEnd:stars?undefined:{
            type: MarkerType.ArrowClosed,
            color,
            width: 18,
            height: 18,
          },
          style: {
            stroke: color,
            strokeWidth:stars?(dim?1.3:2):onPath ? 3 : 2,
            opacity: dim ? 0.47 : 1,
            strokeDasharray: k === "call" ? undefined : "6 4",
          },
          label:
            e.sites.length > 1
              ? "×" + e.sites.length
              : k === "call"
                ? ""
                : names[k],
          labelStyle: { fill: "var(--vscode-foreground)" },
          labelBgStyle: { fill: "var(--vscode-editor-background)" },
        };
      }),
    );
  }, [visible, active, path, stars,motion]);
  useEffect(() => {
    const key = mapping.get(active);
    if (!key) {
      if (rank > limit) more(rank + 40);
      return;
    }
    const ins = flow.current,
      n = ins?.getNode(key);
    if (!n || !ins) return;
    const { x, y, zoom } = ins.getViewport(),
      a = n.position.x * zoom + x,
      b = n.position.y * zoom + y;
    const area = document.querySelector("main")!;
    if (
      a < 0 ||
      b < 0 ||
      a + w * zoom > area.clientWidth ||
      b + h * zoom > area.clientHeight ||
      zoom < 0.54
    )
      void ins.setCenter(n.position.x + w / 2, n.position.y + h / 2, {
        zoom: Math.max(0.85, zoom),
        duration: 240,
      });
  }, [active, rank]);
  const done = g.order.filter(
    (key) => status(g.items.get(key)!, records) === 2,
  ).length;
  const fileSummaries = useMemo(
    () => new Map(model.files.map((f) => [f.file, f.summary])),
    [model],
  );
  const results = query
    ? [...model.files, ...model.functions]
        .filter((n) =>
          (n.file + " " + n.name + " " + (n.summary ?? ""))
            .toLowerCase()
            .includes(query.toLowerCase()),
        )
        .slice(0, 40)
    : [];
  async function save(ext: string) {
    show("");
    if (ext === "svg" || ext === "png") {
      const ins = flow.current!,
        viewport = document.querySelector<HTMLElement>(
          ".react-flow__viewport",
        )!;
      const b = ins.getNodesBounds(nodes),
        z = Math.min(1, 8000 / (b.width + 80), 8000 / (b.height + 80));
      const cfg = {
        width: (b.width + 80) * z,
        height: (b.height + 80) * z,
        pixelRatio: 1,
        skipFonts: true,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        style: {
          transform:
            "scale(" +
            z +
            ") translate(" +
            (40 - b.x) +
            "px," +
            (40 - b.y) +
            "px)",
        },
      };
      const backdrop = document.createElement("div");
      const labels = stars
        ? Array.from(viewport.querySelectorAll<HTMLElement>(".star-label"))
        : [];
      for (const el of labels)
        el.style.width = Math.min(skyWidth + 8, el.offsetWidth + 8) + "px";
      if (stars) {
        Object.assign(backdrop.style, {
          position: "absolute",
          pointerEvents: "none",
          left: b.x - 40 + "px",
          top: b.y - 40 + "px",
          width: b.width + 80 + "px",
          height: b.height + 80 + "px",
          background: skyBackground(),
          zIndex: "-1",
        });
        viewport.prepend(backdrop);
        cfg.backgroundColor = "#050b1c";
      }
      let data: string;
      try {
        data = await (ext === "png" ? toPng : toSvg)(viewport, cfg);
      } finally {
        for (const el of labels) el.style.width = "";
        backdrop.remove();
      }
      post("save", {
        ext,
        content:
          ext === "png"
            ? data.split(",")[1]
            : decodeURIComponent(data.slice(data.indexOf(",") + 1)),
      });
    } else post("save", { ext, content: documentFor(ext, g, records) });
  }
  const sites = (e: Pair) => (
    <React.Fragment key={e.from + e.to}>
      {e.sites.map((s, i) => (
        <button className="row" key={i} onClick={() => go(s)}>
          {s.label}
          <small>
            {withSummary(s.file, fileSummaries.get(s.file))} · L{s.line + 1}
          </small>
        </button>
      ))}
    </React.Fragment>
  );
  const modeName = opt.fn
    ? tree
      ? "函数树"
      : "函数图"
    : tree
      ? "文件树"
      : "有向图";
  return (
    <div className="shell">
      <header>
        <div className="toolbar">
          <div className="brand">CodeTree</div>
          <div className="tabs">
            {["有向图", "文件树", "函数树"].map((t, i) => (
              <button
                key={t}
                className={!stars&&(modeName === t || (opt.fn && i === 2)) ? "on" : ""}
                onClick={() => {setStars(false);mode(i === 2, i !== 0)}}
              >
                {i === 2 && opt.fn ? modeName : t}
              </button>
            ))}
            <button id="stars" className={stars?"on":""} onClick={()=>{setStars(true);setTree(false);show('')}}>✦ 星空图</button>
          </div>
          <div className="search">
            <input
              placeholder="搜索文件或函数"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") search("");
              }}
            />
            {query && (
              <div className="results">
                {results.map((n) => (
                  <button
                    className="row"
                    key={n.id}
                    onClick={() => {
                      const fn = n.id !== n.file;
                      setTree(!stars&&fn);
                      change({
                        fn,
                        root: undefined,
                        fold: [],
                        merge: fn || !/[.](h|hpp|hh|hxx|inl)$/i.test(n.file),
                      });
                      open(n.id);
                    }}
                  >
                    {n.id === n.file ? caption(n) : n.name + "()"}
                    <small>
                      {withSummary(n.file, n.summary)} · L{n.line + 1}
                    </small>
                  </button>
                ))}
                {!results.length && "无匹配项"}
              </div>
            )}
          </div>
          <button onClick={() => post("refresh")} title="重新扫描项目">
            ↻ 刷新
          </button>
        </div>
        <div className="toolbar sub">
          <select
            value={+opt.bfs}
            onChange={(e) => change({ bfs: !!+e.target.value })}
          >
            <option value="0">深度优先</option>
            <option value="1">广度优先</option>
          </select>
          <button
            className={opt.reverse ? "on" : ""}
            onClick={() => change({ reverse: !opt.reverse, fold: [] })}
          >
            {opt.reverse ? "← 谁调用它" : "→ 它调用谁"}
          </button>
          {stars?<><button id="scale" onClick={()=>mode(!opt.fn,false)}>{opt.fn?'切到文件':'切到函数'}</button>
           <button onClick={()=>setMotion(!motion)}>{motion?'关闭动效':'开启动效'}</button></>:<button onClick={() => direction(!horiz)}>
            {horiz ? "横向" : "纵向"}
          </button>}
          <button onClick={() => relayout(rev + 1)}>自动布局</button>
          <button onClick={() => menu("筛选")}>筛选</button>
          <button onClick={() => menu("路径")}>路径</button>
          <button id="export" onClick={() => menu("导出")}>
            导出
          </button>
          <button onClick={() => menu("分析详情")}>
            待核对{" "}
            {model.issues.filter((i) => !i.external).length +
              model.warnings.length}
          </button>
          {(opt.root || fold.length > 0) && (
            <button
              className="on"
              onClick={() => change({ root: undefined, fold: [] })}
            >
              恢复全图
            </button>
          )}
        </div>
      </header>
      <main className={stars?"night"+(motion?" twinkle":""):""} style={stars?{background:skyBackground()}:undefined}>
        <context.Provider
          value={{ records, active, path, fold, toggle, children: branch }}
        >
          <ReactFlow<Box, Edge>
            nodes={nodes}
            edges={edges}
            nodeTypes={types}
            edgeTypes={skyEdges}
            onNodesChange={onNodesChange}
            onInit={(i) => {
              flow.current = i;
            }}
            nodesConnectable={false}
            minZoom={0.07}
            maxZoom={2}
            deleteKeyCode={null}
            onPaneClick={() => {
              show("");
              search("");
            }}
            onNodeClick={(_, n) => {
              open(n.data.item.id);
              show("");
            }}
            onNodeContextMenu={(ev, n) => {
              ev.preventDefault();
              choose(n.data.item.id);
              show("节点详情");
            }}
            onEdgeClick={(_, e) => {
              const p = e.data!.pair as Pair;
              setPair(p);
              if (p.sites.length === 1) go(p.sites[0]);
              show("调用位置");
            }}
          >
            {!stars&&<Background gap={22} size={1} color="var(--vscode-panel-border)" />}
            <Controls showInteractive={false} />
          </ReactFlow>
        </context.Provider>
        {stars&&<div className="legend"><span>✦ 入口</span><span>✦ {opt.fn?'函数':'文件'}</span><span>✦ 多处调用</span></div>}
        {(!ids.length || message) && (
          <div className="empty">
            {message || "没有解析到函数，请切回文件视图"}
          </div>
        )}
        {g.order.length > limit && (
          <button className="limit" onClick={() => more(limit + 180)}>
            当前显示前 {limit} 项 · 加载更多
          </button>
        )}
        {drawer && (
          <aside>
            <h3>
              {drawer}
              <button onClick={() => show("")}>×</button>
            </h3>
            {drawer === "筛选" && (
              <>
                {(Object.keys(names) as Kind[]).map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={opt.kinds.includes(k)}
                      disabled={opt.fn && (k === "base" || k === "include")}
                      onChange={(e) =>
                        change({
                          kinds: e.target.checked
                            ? [...opt.kinds, k]
                            : opt.kinds.filter((t) => k !== t),
                        })
                      }
                    />
                    <i style={{ background: colors[k] }} />
                    {names[k]}
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={opt.merge}
                    disabled={opt.fn}
                    onChange={() => change({ merge: !opt.merge })}
                  />
                  合并同目录同名头文件
                </label>
                <p>
                  橙色线表示循环关系。树中仅画首次访问的边，右键节点可查看其他直接关系。
                </p>
                {opt.fn && !stars && (
                  <button onClick={() => setTree(!tree)}>
                    {tree ? "显示完整函数图" : "只显示函数树"}
                  </button>
                )}
              </>
            )}
            {drawer === "导出" && (
              <>
                {["png", "svg", "md", "mmd", "json"].map((k, i) => (
                  <button
                    className="row"
                    key={k}
                    id={"save-" + k}
                    onClick={() => save(k).catch(report)}
                  >
                    {
                      [
                        "PNG 图片",
                        "SVG 图片",
                        "Markdown 阅读文档（含笔记）",
                        "Mermaid 关系图",
                        "JSON 调用数据",
                      ][i]
                    }
                  </button>
                ))}
                <p>图片导出当前布局，文档导出当前阅读范围。</p>
              </>
            )}
            {drawer === "路径" && (
              <>
                {!stars&&tree && <p>切到有向图可以查看所有跨分支连线。</p>}
                {[from, to].map((v, i) => (
                  <label key={i}>
                    {i ? "终点" : "起点"}{" "}
                    <select
                      value={v}
                      onChange={(e) => (i ? end : start)(e.target.value)}
                    >
                      <option value="">请选择</option>
                      {g.order.map((k) => (
                        <option value={k} key={k}>
                          {g.rank.get(k)} · {caption(g.items.get(k)!)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {from && to && !path.length && <p>当前方向无可达路径</p>}
                {path.map((k) => (
                  <button className="row" key={k} onClick={() => open(k)}>
                    {caption(g.items.get(k)!)}
                  </button>
                ))}
                <button
                  onClick={() => {
                    start("");
                    end("");
                  }}
                >
                  清除路径
                </button>
              </>
            )}
            {drawer === "分析详情" && (
              <>
                <p>
                  {model.files.length} 个文件 · {model.functions.length} 个函数
                </p>
                {model.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={external}
                    onChange={() => externalToggle(!external)}
                  />
                  包含项目外或未知符号（
                  {model.issues.filter((i) => i.external).length}）
                </label>
                {issues.slice(0, 500).map((s, i) => (
                  <div className="summary" key={i}>
                    <button
                      className="row"
                      style={{ flex: 1 }}
                      onClick={() => go(s)}
                    >
                      {s.label}
                      <small>
                        {withSummary(s.file, fileSummaries.get(s.file))} · L
                        {s.line + 1}
                      </small>
                    </button>
                    <button
                      title="通过 VS Code 的语言服务转到定义"
                      onClick={() => post("lookup", s)}
                    >
                      查定义
                    </button>
                  </div>
                ))}
                {issues.length > 500 && "仅显示前 500 条"}
              </>
            )}
            {drawer === "调用位置" && pair && sites(pair)}
            {drawer === "节点详情" && item && (
              <>
                <p>
                  {withSummary(item.file, item.summary)} · L{item.line + 1}
                </p>
                <button onClick={()=>post("summary",{file:item.file})}>编辑文件说明</button>
                <button onClick={() => open(active)}>打开源码</button>{" "}
                <button onClick={() => change({ root: active, fold: [] })}>
                  以此为根
                </button>
                <button
                  onClick={() =>
                    change({ root: active, reverse: true, fold: [] })
                  }
                >
                  追踪上游
                </button>
                <p>{records[active]?.note}</p>
                {!opt.fn &&
                  model.files
                    .filter(
                      (n) => n.id !== active && g.resolve(n.id) === active,
                    )
                    .map((n) => (
                      <button
                        key={n.id}
                        className="row"
                        onClick={() => post("open", { id: n.id })}
                      >
                        打开头文件 · {caption(n)}
                      </button>
                    ))}
                {!opt.fn && (
                  <>
                    <h4>文件中的函数</h4>
                    {model.functions
                      .filter((n) => g.resolve(n.id) === active)
                      .map((f) => (
                        <button
                          className="row"
                          key={f.id}
                          onClick={() => {
                            mode(true, !stars);
                            open(f.id);
                          }}
                        >
                          {f.name} · L{f.line + 1}
                        </button>
                      ))}
                  </>
                )}
                <h4>{opt.reverse ? "谁调用它" : "它调用谁"}</h4>
                {g.out.get(active)?.map((e) => (
                  <div key={e.to}>
                    <b>→ {caption(g.items.get(e.to)!)}</b>
                    {sites(e)}
                  </div>
                ))}
                <h4>{opt.reverse ? "它调用谁" : "谁调用它"}</h4>
                {g.incoming.get(active)?.map((e) => (
                  <div key={e.from}>
                    <b>← {caption(g.items.get(e.from)!)}</b>
                    {sites(e)}
                  </div>
                ))}
              </>
            )}
          </aside>
        )}
      </main>
      <footer>
        {item && (
          <>
            <div className="summary">
              <button
                disabled={rank <= 1}
                onClick={() => open(g.order[rank - 2])}
              >
                ‹ 上一个
              </button>
              <b>
                {rank} / {g.order.length}
              </b>
              <button
                disabled={!rank || rank === g.order.length}
                onClick={() => open(g.order[rank])}
              >
                下一个 ›
              </button>
              <button
                className="title"
                title={withSummary(item.file, item.summary)}
                onClick={() => menu("节点详情")}
              >
                {opt.fn
                  ? item.name +
                    "() · " +
                    withSummary(item.file.split("/").pop()!, item.summary)
                  : caption(item)}{" "}
                ⌃
              </button>
              <select
                value={status(item, records)}
                onChange={(e) =>
                  post("state", {
                    id: active,
                    merge: opt.merge,
                    state: +e.target.value,
                  })
                }
              >
                {states.map((s, i) => (
                  <option key={s} disabled={i === 5} value={i}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                title={records[active]?.note || "编辑笔记"}
                onClick={() => post("note", { id: active })}
              >
                ✎ 笔记
              </button>
            </div>
            <div className="progress">
              <progress value={done} max={g.order.length || 1} />
              {done} / {g.order.length} 已读
              <span>单击打开源码 · 右键查看关系 · 点击箭头定位调用</span>
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
createRoot(app).render(<App />);
