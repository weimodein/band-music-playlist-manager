import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Cover from './Cover';
import { GripIcon, PlayIcon, TrashIcon } from './icons';

// three bars that bounce while the song plays and hold still while it is paused
function Equalizer({ paused }) {
  return (
    <span className={`eq flex h-3.5 items-end gap-[2px] ${paused ? 'is-paused' : ''}`} aria-hidden="true">
      <span className="h-full w-[3px] rounded-full bg-accent-text" />
      <span className="h-full w-[3px] rounded-full bg-accent-text" />
      <span className="h-full w-[3px] rounded-full bg-accent-text" />
    </span>
  );
}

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

export default function TrackRow({ node, number, query, hit, faded, playing, paused, onPlay, onRemove }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: node.id,
  });
  const { title, band } = node.song;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex items-center gap-3 rounded-ctl px-2 py-1.5 ${
        isDragging ? 'z-10 bg-active shadow-xl' : playing ? 'bg-active' : hit ? 'bg-active ring-1 ring-accent' : 'hover:bg-active/60'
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
      <button
        type="button"
        onClick={onPlay}
        aria-label={playing ? (paused ? `Resume ${title}` : `Pause ${title}`) : `Play ${title}`}
        aria-current={playing ? 'true' : undefined}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
      >
        <span className={`flex w-6 shrink-0 justify-center text-[13px] tabular-nums ${playing ? 'text-accent-text' : 'text-muted'}`}>
          {playing ? (
            <Equalizer paused={paused} />
          ) : (
            <>
              <span className="group-hover:hidden">{number}</span>
              <PlayIcon size={14} className="hidden text-text group-hover:block" />
            </>
          )}
        </span>
        <Cover title={title} band={band} size={40} />
        <span className="flex min-w-0 flex-1 flex-col py-1">
          <span className={`truncate text-[15px] font-semibold ${hit || playing ? 'text-accent-text' : 'text-text'}`}>
            <Highlight text={title} query={query} />
          </span>
          <span className="truncate text-[13px] text-muted">
            <Highlight text={band} query={query} />
          </span>
        </span>
      </button>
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
