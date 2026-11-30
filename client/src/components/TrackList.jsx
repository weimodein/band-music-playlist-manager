import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { usePlayer } from '../context/PlayerContext';
import TrackRow from './TrackRow';
import { PlusIcon } from './icons';

export default function TrackList({ nodes, query, hits, onMove, onRemove, onAdd }) {
  const { currentNodeId, isPlaying, play, pause } = usePlayer();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const titleOf = (id) => nodes.find((n) => n.id === id)?.song.title ?? 'song';
  const place = (id) => nodes.findIndex((n) => n.id === id) + 1;
  const announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}, position ${place(active.id)} of ${nodes.length}.`,
    onDragOver: ({ active, over }) =>
      over ? `${titleOf(active.id)} is over position ${place(over.id)} of ${nodes.length}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over ? `Dropped ${titleOf(active.id)} at position ${place(over.id)} of ${nodes.length}.` : `Dropped ${titleOf(active.id)}.`,
    onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} was cancelled.`,
  };

  function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    const from = nodes.findIndex((n) => n.id === active.id);
    const to = nodes.findIndex((n) => n.id === over.id);
    const reordered = arrayMove(nodes, from, to);
    // the server moves one node: after the node now above it, or to the head
    const afterId = to === 0 ? null : reordered[to - 1].id;
    onMove(active.id, afterId, reordered);
  }

  if (nodes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card bg-panel px-6 py-12 text-center">
        <p className="font-display text-lg font-bold">No songs in this playlist yet</p>
        <p className="max-w-sm text-sm text-muted">
          An empty list has no head and no tail. Add a song and it becomes both.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-1 flex h-11 items-center gap-2 rounded-ctl bg-accent px-4 text-sm font-semibold text-on-accent hover:brightness-110"
        >
          <PlusIcon size={16} />
          Add song
        </button>
      </div>
    );
  }

  const searching = query.trim() !== '' && hits !== null;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements }}
    >
      <SortableContext items={nodes.map((n) => n.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-0.5 rounded-card bg-panel p-1.5" aria-label="Songs in playlist order">
          {nodes.map((node, i) => (
            <TrackRow
              key={node.id}
              node={node}
              number={i + 1}
              query={searching ? query.trim() : ''}
              hit={searching && hits.matches.has(node.id)}
              faded={searching && !hits.matches.has(node.id)}
              playing={node.id === currentNodeId}
              paused={node.id === currentNodeId && !isPlaying}
              onPlay={() => (node.id === currentNodeId && isPlaying ? pause() : play(node.id))}
              onRemove={() => onRemove(node.id)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
