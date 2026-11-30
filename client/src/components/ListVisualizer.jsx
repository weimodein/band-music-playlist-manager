// "Under the hood": the list as the server holds it, HEAD ⇄ node chips ⇄ TAIL, built by following
// nextId from headId. (M6 adds the current-node mark, the glow on touched nodes and an op history.)

const short = (title) => (title.length > 14 ? `${title.slice(0, 13)}…` : title);

export default function ListVisualizer({ playlist, nodes, op, hits }) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain = [];
  for (let id = playlist.headId; id !== null && byId.has(id); id = byId.get(id).nextId) {
    chain.push(byId.get(id));
  }

  return (
    <section aria-label="Under the hood: the linked list" className="flex flex-col gap-3.5 rounded-card bg-panel px-5 py-4">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-display text-base font-bold">Under the hood</h2>
        <span className="text-[13px] text-muted">
          {op
            ? `last op: ${op.label ?? op.name} · ${op.pointersChanged} ${op.pointersChanged === 1 ? 'pointer' : 'pointers'} changed · ${op.complexity}`
            : 'last op: none yet'}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-accent-text">HEAD</span>
        {chain.map((node) => {
          const hit = hits ? hits.matches.has(node.id) : false;
          return (
            <span key={node.id} className="flex items-center gap-2">
              <span className="text-sm text-muted" aria-hidden="true">
                ⇄
              </span>
              <span
                className={`flex min-w-[84px] flex-col rounded-ctl px-3 py-2 ${
                  hit ? 'border-2 border-accent bg-node-current' : 'border border-border bg-raised'
                }`}
                title={`#${node.id} ${node.song.title}: prev ${node.prevId === null ? 'null' : `#${node.prevId}`}, next ${node.nextId === null ? 'null' : `#${node.nextId}`}`}
              >
                <span className="text-[11px] text-muted">#{node.id}</span>
                <span className="text-[13px] font-medium">{short(node.song.title)}</span>
              </span>
            </span>
          );
        })}
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-sm text-muted" aria-hidden="true">
            {chain.length ? '→' : '⇄'}
          </span>
          <span className="text-xs font-semibold text-accent-text">TAIL · null</span>
        </span>
      </div>
    </section>
  );
}
