'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';

/** A form over the page. Escape, the close button and a click outside all close it. */
export function FormDialog({ title, onSubmit, onClose, children }: {
  title: string;
  onSubmit: (data: FormData) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    // Opening a dialog focuses its first button, which here would be Close.
    dialog.current.querySelector('input')?.focus();
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  };

  return (
    <dialog
      ref={dialog} aria-labelledby={titleId} onClose={onClose}
      onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}
    >
      <form onSubmit={submit}>
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" onClick={() => dialog.current?.close()} aria-label="Close"><X size={20} /></button>
        </header>
        {children}
      </form>
    </dialog>
  );
}
