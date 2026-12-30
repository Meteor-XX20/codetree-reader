import {
  caption,
  Graph,
  RecordsMap,
  states,
  status,
  withSummary,
} from "./graph";
export function documentFor(ext: string, g: Graph, r: RecordsMap) {
  const nodes = g.order.map((id) => g.items.get(id)!);
  if (ext === "json") return JSON.stringify({ nodes, edges: g.edges }, null, 2);
  const flow = [
    "flowchart TD",
    ...nodes.map(
      (n) =>
        "  n" +
        g.rank.get(n.id) +
        '["' +
        caption(n).replace(/[^（）\p{L}\p{N}._: -]/gu, "_") +
        '"]',
    ),
    ...g.edges.map(
      (e) => "  n" + g.rank.get(e.from) + " --> n" + g.rank.get(e.to),
    ),
  ].join("\n");
  if (ext === "mmd") return flow;
  return (
    "# CodeTree 阅读顺序\n\n" +
    nodes
      .map(
        (n) =>
          g.rank.get(n.id) +
          ". " +
          caption(n) +
          " （" +
          (n.file === n.id ? n.file : withSummary(n.file, n.summary)) +
          " L" +
          (n.line + 1) +
          "） · " +
          states[status(n, r)] +
          (r[n.id]?.note ? " — " + r[n.id].note : ""),
      )
      .join("\n") +
    "\n\n```mermaid\n" +
    flow +
    "\n```\n"
  );
}
