"use client";
import { useToast } from "./toast";

export function CopyLinkButton({
  url,
  label = "Copy link",
  className = "btn btn-sm",
}: {
  url: string;
  label?: string;
  className?: string;
}) {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast("Verification link copied");
    } catch {
      // Clipboard access needs HTTPS; let the user copy by hand.
      window.prompt("Copy the verification link", url);
    }
  }
  return (
    <button type="button" className={className} onClick={copy} aria-label={`${label}: ${url}`}>
      {label}
    </button>
  );
}
