// "Under the hood": the list as the server holds it, HEAD ⇄ node chips ⇄ TAIL, built by following
// nextId from headId. The playing node is marked, and the nodes an operation touched glow for 600 ms.
import { useEffect, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import OpLog from './OpLog';

const GLOW_MS = 600;

const short = (title) => (title.length > 14 ? `${title.slice(0, 13)}…` : title);

export default function ListVisualizer({ playlist, nodes, op, hits }) {
  const { currentNodeId } = usePlayer();
  const [glowing, setGlowing] = useState(() => new Set());
  useEffect(() => {
    if (!op || !op.touched || op.touched.length === 0) return undefined;
    setGlowing(new Set(op.touched));
    const timer = setTimeout(() => setGlowing(new Set()), GLOW_MS);
    return () => clearTimeout(timer);
  }, [op]);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain = [];
  for (let id = playlist.headId; id !== null && byId.has(id); id = byId.get(id).nextId) {
    chain.push(byId.get(id));
  }

  return (
    <section aria-label="Under the hood: the linked list" className="flex flex-col gap-3.5 rounded-card bg-panel px-5 py-4">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-display text-base font-bold">Under the hood</h2>
        <OpLog op={op} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-accent-text">{chain.length ? 'HEAD' : 'HEAD · null'}</span>
        {chain.map((node) => {
          const hit = hits ? hits.matches.has(node.id) : false;
          const playing = node.id === currentNodeId;
          const glow = glowing.has(node.id);
          return (
            <span key={node.id} className="flex items-center gap-2">
              <span className="text-sm text-muted" aria-hidden="true">
                ⇄
              </span>
              <span
                aria-current={playing ? 'true' : undefined}
                className={`flex min-w-[84px] flex-col rounded-ctl px-3 py-2 transition-shadow duration-150 ${
                  hit || playing ? 'border-2 border-accent bg-node-current' : 'border border-border bg-raised'
                } ${glow ? 'shadow-[0_0_0_3px_var(--accent),0_0_18px_4px_var(--accent)]' : ''}`}
                title={`#${node.id} ${node.song.title}: prev ${node.prevId === null ? 'null' : `#${node.prevId}`}, next ${node.nextId === null ? 'null' : `#${node.nextId}`}`}
              >
                <span className="text-[11px] text-muted">
                  #{node.id}
                  {playing && <span className="font-semibold text-accent-text"> · playing</span>}
                </span>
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
