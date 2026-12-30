import {describe} from "./describe";
import { parentPort } from "node:worker_threads";
import { posix, join } from "node:path";
import { createHash } from "node:crypto";
import type { Node as N } from "@vscode/tree-sitter-wasm";
import type { Item, Site, Model } from "./graph";
const {
  Parser,
  Language,
}: typeof import("@vscode/tree-sitter-wasm") = require("./tree-sitter.js");
const parser = (async () => {
  await Parser.init({ locateFile: () => join(__dirname, "tree-sitter.wasm") });
  const p = new Parser();
  p.setLanguage(await Language.load(join(__dirname, "tree-sitter-cpp.wasm")));
  return p;
})();
type Fn = Item & { min: number; max: number; local: boolean };
type Use = Site & {
  from: string;
  name: string;
  argc: number;
  signal?: string;
  receiver?: string;
  ctor?: boolean;
};
type Unit = {
  info: Item;
  defs: Fn[];
  uses: Use[];
  classes: string[];
  fields: [string, string][];
  bases: (Site & { name: string })[];
  includes: (Site & { name: string })[];
  error: boolean;
};
const units = new Map<string, Unit>();
const kids = (n?: N | null) =>
  n?.namedChildren.filter((x): x is N => !!x && x.type !== "comment") ?? [];
const find = (n: N, t: string[]) =>
  n.descendantsOfType(t).filter((x): x is N => !!x);
const field = (n: N, k: string) => n.childForFieldName(k);
const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex").slice(0, 18);
const clean = (s: string) =>
  s
    .replace(/\s+/g, "")
    .replace(/<[^<>]*>/g, "")
    .replace(/^::/, "");
const leaf = (s: string) => s.split("::").pop()!;
function scope(n: N) {
  const parts: string[] = [];
  for (let p = n.parent; p; p = p.parent)
    if (
      ["class_specifier", "struct_specifier", "namespace_definition"].includes(
        p.type,
      )
    ) {
      const id = field(p, "name");
      if (id) parts.unshift(id.text);
    }
  return parts.length ? parts.join("::") + "::" : "";
}
function unpack(n: N | null): N | null {
  while (n && field(n, "declarator")) n = field(n, "declarator");
  return n;
}
async function parse(file: string, text: string): Promise<Unit> {
  const tree = (await parser).parse(text)!;
  try {
    const root = tree.rootNode;
    const at = (n: N): Site => ({
      file,
      line: n.startPosition.row,
      col: n.startPosition.column,
    });
    const info: Item = {
      id: file,
      file,
      line: 0,
      col: 0,
      name: posix.basename(file),
      end: root.endPosition.row,
      hash: digest(text),
      count: 0,
    };
    const unit: Unit = {
      info,
      defs: [],
      uses: [],
      classes: [],
      fields: [],
      bases: [],
      includes: [],
      error: root.hasError,
    };
    for (const inc of find(root, ["preproc_include"])) {
      const path = field(inc, "path");
      if (path)
        unit.includes.push({
          ...at(path),
          name: path.text.slice(1, -1).replace(/\\/g, "/"),
        });
    }
    for (const cls of find(root, ["class_specifier", "struct_specifier"])) {
      const name = field(cls, "name");
      if (!name || !field(cls, "body")) continue;
      unit.classes.push(name.text);
      for (const member of kids(field(cls, "body")).filter(
        (m) => m.type === "field_declaration",
      )) {
        const t = field(member, "type"),
          d = field(member, "declarator"),
          key = unpack(d);
        if (t && key && d?.type !== "function_declarator")
          unit.fields.push([scope(member) + key.text, clean(t.text)]);
      }
      const base = kids(cls).find((x) => x.type === "base_class_clause");
      for (const b of kids(base))
        if (b.type !== "access_specifier")
          unit.bases.push({ ...at(b), name: leaf(clean(b.text)) });
    }
    const occurrences = new Map<string, number>();
    for (const fn of find(root, ["function_definition"])) {
      const decl = field(fn, "declarator"),
        body = field(fn, "body");
      const ident = unpack(decl);
      if (!ident || !body || !decl) continue;
      const name = scope(fn) + clean(ident.text);
      const params = find(decl, ["parameter_list"])[0];
      const args = kids(params).filter((a) => a.text !== "void");
      const key =
        file + "#" + name + (params?.text.replace(/\s+/g, "") ?? "()");
      const k = occurrences.get(key) ?? 0;
      occurrences.set(key, k + 1);
      const id = key + "@" + k,
        entry = /^(main|wmain|WinMain|wWinMain)$/.test(name);
      const min = args.filter((a) => a.type === "parameter_declaration").length;
      const max = params?.text.includes("...") ? Infinity : args.length;
      unit.defs.push({
        ...at(ident),
        id,
        name,
        entry,
        end: fn.endPosition.row,
        hash: digest(fn.text),
        count: 0,
        min,
        max,
        local:
          !name.includes("::") && kids(fn).some((x) => x.text === "static"),
      });
      info.count++;
      if (entry) info.entry = true;
      const types = new Map<string, string>();
      for (const v of find(fn, ["declaration", "parameter_declaration"])) {
        const t = field(v, "type"),
          d = field(v, "declarator"),
          varName = unpack(d);
        if (t && varName && t.text !== "auto") {
          types.set(varName.text, clean(t.text));
          const init = d && field(d, "value");
          if (
            v.type === "declaration" &&
            t.type === "type_identifier" &&
            (d?.type === "identifier" ||
              init?.type === "argument_list" ||
              init?.type === "initializer_list")
          ) {
            unit.uses.push({
              ...at(t),
              from: id,
              name: t.text + "::" + t.text,
              argc: kids(init).length,
              ctor: true,
            });
          }
        }
      }
      for (const call of find(fn, ["call_expression", "new_expression"])) {
        const f = field(call, "function") ?? field(call, "type");
        if (!f) continue;
        const a = kids(field(call, "arguments"));
        let target = clean(f.text),
          receiver = "",
          where = f;
        if (call.type === "new_expression") target += "::" + leaf(target);
        if (f.type === "field_expression") {
          const obj = field(f, "argument")?.text ?? "";
          where = field(f, "field") ?? f;
          const cls = types.get(obj);
          target = (cls ? cls + "::" : "") + clean(where.text);
          receiver = obj !== "this" && !cls ? obj || "?" : "";
        }
        if (leaf(target) === "connect" && a.length >= 3) {
          const slot =
              a.find((x) => x.type === "lambda_expression") ?? a[3] ?? a[2],
            signal = a[1].text;
          if (slot.type === "lambda_expression") continue;
          const m = slot.text.match(/^(?:&\s*([\w:]+)|SLOT\s*\(\s*([\w:]+))/);
          if (m) {
            unit.uses.push({
              ...at(slot),
              from: id,
              name: m[1] || m[2],
              argc: -1,
              signal,
            });
            continue;
          }
        }
        let signal: string | undefined;
        for (let p = call.parent; p && p.id !== fn.id; p = p.parent) {
          if (p.type === "lambda_expression") {
            const outer = p.parent?.parent;
            if (
              outer?.type === "call_expression" &&
              field(outer, "function")?.text.endsWith("connect")
            )
              signal = kids(p.parent)[1]?.text;
            break;
          }
        }
        if (/^[\p{L}_~][\p{L}\d_:~]*$/u.test(target))
          unit.uses.push({
            ...at(where),
            from: id,
            name: target,
            argc: a.length,
            receiver,
            signal,
          });
      }
    }
    info.summary = describe(
      info,
      text,
      unit.defs,
      unit.classes,
      unit.includes.length,
    );
    for (const d of unit.defs) d.summary = info.summary;
    return unit;
  } finally {
    tree.delete();
  }
}
function link(): Model {
  const all = [...units.values()].sort((a, b) =>
    a.info.file.localeCompare(b.info.file),
  );
  const defs = all.flatMap((u) => u.defs);
  const model: Model = {
    files: all.map((u) => u.info),
    functions: defs,
    links: [],
    issues: [],
    warnings: [],
  };
  const classes = new Map<string, string[]>(),
    names = new Map<string, Fn[]>(),
    paths = new Map<string, string[]>();
  function add<T>(m: Map<string, T[]>, key: string, item: T) {
    if (!m.has(key)) m.set(key, []);
    m.get(key)!.push(item);
  }
  for (const d of defs) {
    add(names, leaf(d.name), d);
    d.count = 0;
  }
  for (const u of all) {
    for (const cls of u.classes) add(classes, cls, u.info.file);
    add(paths, u.info.name, u.info.file);
  }
  const byId = new Map(defs.map((d) => [d.id, d]));
  const fields = new Map(all.flatMap((u) => u.fields));
  for (const u of all) {
    const file = u.info.id;
    if (u.error) model.warnings.push(file + " 有语法或宏未完全解析");
    for (const i of u.includes) {
      const rel = posix.join(posix.dirname(file), i.name);
      const choices =
        paths
          .get(posix.basename(i.name))
          ?.filter((p) => p === i.name || p.endsWith("/" + i.name)) ?? [];
      const to = units.has(rel)
        ? rel
        : choices.length === 1
          ? choices[0]
          : null;
      if (to)
        model.links.push({
          ...i,
          from: file,
          to,
          label: "#include " + i.name,
          kind: "include",
        });
    }
    for (const b of u.bases) {
      const targets = classes.get(b.name);
      if (targets?.length === 1)
        model.links.push({
          ...b,
          from: file,
          to: targets[0],
          label: "继承 " + b.name,
          kind: "base",
        });
    }
    for (const raw of u.uses.sort((a, b) => a.line - b.line || a.col - b.col)) {
      const caller = byId.get(raw.from)!;
      const cls =
        raw.receiver &&
        fields.get(
          caller.name.split("::").slice(0, -1).concat(raw.receiver).join("::"),
        );
      const c = cls
        ? { ...raw, receiver: "", name: cls + "::" + raw.name }
        : raw;
      if (c.ctor && !names.has(leaf(c.name))) continue;
      let choices = (names.get(leaf(c.name)) ?? []).filter(
        (d) =>
          (!d.local || file === d.file) &&
          (c.argc < 0 || (d.min <= c.argc && d.max >= c.argc)),
      );
      if (c.name.includes("::"))
        choices = choices.filter(
          (d) => d.name === c.name || d.name.endsWith("::" + c.name),
        );
      else if (!c.receiver) {
        const prefix = caller.name.split("::").slice(0, -1);
        while (true) {
          const exact = choices.filter(
            (d) => d.name === [...prefix, c.name].join("::"),
          );
          if (exact.length) {
            choices = exact;
            break;
          }
          if (!prefix.length) break;
          prefix.pop();
        }
      }
      const local = choices.filter((d) => d.local && d.file === file);
      if (local.length) choices = local;
      if (choices.length !== 1 || c.receiver) {
        model.issues.push({
          file,
          line: c.line,
          col: c.col,
          label:
            c.name +
            " · " +
            (choices.length > 1
              ? "多个候选"
              : c.receiver
                ? "对象类型未知"
                : "未解析或外部调用"),
          from: c.from,
          external: !names.has(leaf(c.name)),
        });
        continue;
      }
      const dest = choices[0];
      caller.count++;
      model.links.push({
        file,
        line: c.line,
        col: c.col,
        from: c.from,
        to: dest.id,
        kind: c.signal ? "signal" : "call",
        label: (c.signal ? c.signal + " → " : "") + dest.name + "()",
      });
    }
  }
  return model;
}
let chain = Promise.resolve();
parentPort!.on(
  "message",
  ({ changes, files }: { changes: [string, string][]; files: string[] }) => {
    chain = chain
      .then(async () => {
        const keep = new Set(files);
        for (const id of units.keys()) if (!keep.has(id)) units.delete(id);
        const errors: string[] = [];
        for (const [id, text] of changes)
          try {
            units.set(id, await parse(id, text));
          } catch (e) {
            units.delete(id);
            errors.push(id + " " + String(e));
          }
        const model = link();
        model.warnings.push(...errors);
        parentPort!.postMessage(model);
      })
      .catch((e) => {
        parentPort!.postMessage({ error: String(e) });
      });
  },
);
