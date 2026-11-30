import { useEffect, useId, useRef } from 'react';
import { CloseIcon } from './icons';

// A native <dialog>: the browser traps focus, closes on Escape and returns focus to the opener.
// The children are only mounted while it is open, so forms start fresh each time.
export default function Modal({ open, onClose, title, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // a click on the backdrop
      }}
      className="m-auto w-[min(92vw,520px)] rounded-card border border-border bg-panel p-0 text-text shadow-2xl"
    >
      {open && (
        <div className="flex max-h-[90vh] flex-col gap-4 overflow-y-auto p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 id={titleId} className="font-display text-xl font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-ctl text-muted hover:bg-active hover:text-text"
            >
              <CloseIcon />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
