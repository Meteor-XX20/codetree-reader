export type Site = { file: string; line: number; col: number };
export type Item = Site & {
  id: string;
  name: string;
  summary?: string;
  end: number;
  entry?: boolean;
  hash: string;
  count: number;
};
export function withSummary(label: string, summary?: string) {
  return label + (summary ? "（" + summary + "）" : "");
}
export function caption(n: Item) {
  return n.file === n.id ? withSummary(n.name, n.summary) : n.name;
}
export type Kind = "call" | "signal" | "include" | "base";
export type Link = Site & {
  from: string;
  to: string;
  kind: Kind;
  label: string;
};
export type Model = {
  files: Item[];
  functions: Item[];
  links: Link[];
  issues: (Site & { label: string; from: string; external: boolean })[];
  warnings: string[];
};
export const empty: Model = {
  files: [],
  functions: [],
  links: [],
  issues: [],
  warnings: [],
};
export const states = [
  "未阅读",
  "阅读中",
  "已阅读",
  "有疑问",
  "重点",
  "已更新",
];
export type RecordsMap = Record<
  string,
  { state: number; note: string; hash: string }
>;
export function status(n: Item, r: RecordsMap) {
  const a = r[n.id];
  return a?.state === 2 && a.hash !== n.hash ? 5 : (a?.state ?? 0);
}
export type Options = {
  fn: boolean;
  reverse: boolean;
  bfs: boolean;
  merge: boolean;
  kinds: Kind[];
  root?: string;
  fold?: string[];
};
export const defaults: Options = {
  fn: false,
  reverse: false,
  bfs: false,
  merge: true,
  kinds: ["call", "signal"],
};
export type Pair = { from: string; to: string; sites: Link[]; cycle: boolean };
export function graph(model: Model, opt: Options) {
  const items = new Map(
    (opt.fn ? model.functions : model.files).map((n) => [n.id, n]),
  );
  const aliases = new Map<string, string>();
  if (!opt.fn && opt.merge) {
    const impl = new Map<string, string>();
    for (const id of items.keys())
      if (/\.(c|cc|cpp|cxx)$/i.test(id))
        impl.set(id.replace(/\.[^.]+$/, ""), id);
    for (const [id, n] of items)
      if (/\.(h|hh|hpp|hxx|inl)$/i.test(id)) {
        const target = impl.get(id.replace(/\.[^.]+$/, ""));
        if (target) {
          const t = items.get(target)!;
          const weak =
            !t.summary || /^(用途待补充|引入依赖头文件)$/.test(t.summary);
          const summary =
            weak &&
            n.summary &&
            !/^(头文件声明|函数接口声明|引入依赖头文件|用途待补充)$/.test(
              n.summary,
            )
              ? n.summary
              : t.summary;
          items.set(target, {
            ...t,
            summary,
            hash: t.hash + n.hash,
            count: t.count + n.count,
            entry: t.entry || n.entry,
          });
          aliases.set(id, target);
          items.delete(id);
        }
      }
  }
  const owner = new Map(model.functions.map((f) => [f.id, f.file]));
  const resolve = (id: string) => {
    const file = owner.get(id) ?? id;
    return opt.fn ? id : (aliases.get(file) ?? file);
  };
  const out = new Map<string, Pair[]>(),
    incoming = new Map<string, Pair[]>(),
    pairs = new Map<string, Pair>();
  for (const id of items.keys()) {
    out.set(id, []);
    incoming.set(id, []);
  }
  for (const s of model.links) {
    if (!opt.kinds.includes(s.kind)) continue;
    let from = resolve(s.from),
      to = resolve(s.to);
    if (!items.has(from) || !items.has(to) || (!opt.fn && from === to))
      continue;
    if (opt.reverse) [from, to] = [to, from];
    const key = from + "\0" + to;
    let e = pairs.get(key);
    if (!e) {
      e = { from, to, sites: [], cycle: false };
      pairs.set(key, e);
      out.get(from)!.push(e);
      incoming.get(to)!.push(e);
    }
    e.sites.push(s);
  }
  // Iterative Kosaraju keeps deep call chains off the JS stack.
  const visited = new Set<string>(),
    finish: string[] = [];
  for (const id of items.keys()) {
    if (visited.has(id)) continue;
    const stack: [string, number][] = [[id, 0]];
    visited.add(id);
    while (stack.length) {
      const top = stack[stack.length - 1],
        edge = out.get(top[0])![top[1]++];
      if (!edge) {
        finish.push(top[0]);
        stack.pop();
      } else if (!visited.has(edge.to)) {
        visited.add(edge.to);
        stack.push([edge.to, 0]);
      }
    }
  }
  const component = new Map<string, string>(),
    sources = new Set<string>();
  for (const id of finish.reverse()) {
    if (component.has(id)) continue;
    sources.add(id);
    component.set(id, id);
    const stack = [id];
    while (stack.length)
      for (const { from } of incoming.get(stack.pop()!)!)
        if (!component.has(from)) {
          component.set(from, id);
          stack.push(from);
        }
  }
  for (const e of pairs.values()) {
    e.cycle = component.get(e.from) === component.get(e.to);
    if (!e.cycle) sources.delete(component.get(e.to)!);
  }
  const roots: string[] = [],
    seen = new Set<string>(),
    fold = new Set(opt.fold);
  const solo = (id: string) =>
    !out.get(id)!.length && !incoming.get(id)!.length;
  const priority = (id: string) =>
    !opt.reverse && items.get(id)!.entry ? 0 : solo(id) ? 2 : 1;
  const start =
    opt.root && items.has(resolve(opt.root))
      ? [resolve(opt.root)]
      : [...items.keys()]
          .sort((a, b) => priority(a) - priority(b))
          .filter((id) => {
            const c = component.get(id)!;
            return sources.delete(c) || (!opt.reverse && items.get(id)!.entry);
          });
  const order: string[] = [],
    parent = new Map<string, string>(),
    depth = new Map<string, number>();
  const pending: [string, string?, number?][] = [];
  function walk() {
    let i = 0;
    while (opt.bfs ? i < pending.length : pending.length) {
      const [id, p, d = 0] = opt.bfs ? pending[i++] : pending.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      order.push(id);
      depth.set(id, d);
      if (p) parent.set(id, p);
      else roots.push(id);
      if (fold.has(id)) continue;
      const children = out.get(id)!;
      for (const e of opt.bfs ? children : [...children].reverse())
        if (!seen.has(e.to)) pending.push([e.to, id, d + 1]);
    }
  }
  for (const id of start) {
    pending.push([id]);
    if (!opt.bfs) walk();
  }
  if (opt.bfs) walk();
  const edges = [...pairs.values()].filter(
    (e) => seen.has(e.from) && seen.has(e.to) && !fold.has(e.from),
  );
  return {
    items,
    order,
    edges,
    roots,
    out,
    incoming,
    parent,
    depth,
    resolve,
    solo,
    rank: new Map(order.map((id, i) => [id, i + 1])),
  };
}
export type Graph = ReturnType<typeof graph>;
export function shortest(g: Graph, a: string, b: string) {
  const queue = [a],
    prev = new Map([[a, ""]]);
  for (let i = 0; i < queue.length; i++) {
    const v = queue[i];
    if (v === b) {
      const path: string[] = [];
      for (let p = b; p; p = prev.get(p)!) path.push(p);
      return path.reverse();
    }
    for (const { to } of g.out.get(v) ?? [])
      if (!prev.has(to) && g.rank.has(to)) {
        prev.set(to, v);
        queue.push(to);
      }
  }
  return [];
}
