"use client";
import { useEffect, useRef } from "react";

/** Native modal dialog: traps focus, closes on Escape and restores focus. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className={`m-auto animate-rise rounded-2xl border border-border p-7 text-ink shadow-lift backdrop:bg-navy-deep/55 backdrop:backdrop-blur-sm ${wide ? "w-[min(960px,95vw)]" : "w-[min(480px,95vw)]"}`}
    >
      {open && (
        <>
          <h2 className="mb-3">{title}</h2>
          {children}
        </>
      )}
    </dialog>
  );
}
