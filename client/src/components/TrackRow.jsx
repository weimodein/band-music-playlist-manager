import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripIcon, TrashIcon } from './icons';

// Wraps the part of `text` that matches the search in a <mark>.
function Highlight({ text, query }) {
  if (!query) return text;
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (at === -1) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded bg-accent px-0.5 text-on-accent">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

export default function TrackRow({ node, number, query, hit, faded, onRemove }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: node.id,
  });
  const { title, band } = node.song;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex items-center gap-3 rounded-ctl px-2 py-1.5 ${
        isDragging ? 'z-10 bg-active shadow-xl' : hit ? 'bg-active ring-1 ring-accent' : 'hover:bg-active/60'
      } ${faded ? 'opacity-50' : ''}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder: ${title}`}
        className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-dim hover:text-text active:cursor-grabbing"
      >
        <GripIcon size={16} />
      </button>
      <span className="w-6 shrink-0 text-[13px] tabular-nums text-muted">{number}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate text-[15px] font-semibold ${hit ? 'text-accent-text' : 'text-text'}`}>
          <Highlight text={title} query={query} />
        </span>
        <span className="truncate text-[13px] text-muted">
          <Highlight text={band} query={query} />
        </span>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${title} from playlist`}
        title="Remove from playlist"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-danger"
      >
        <TrashIcon size={16} />
      </button>
    </li>
  );
}
