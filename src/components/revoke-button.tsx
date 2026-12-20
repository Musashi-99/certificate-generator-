"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";
import { Dialog } from "./dialog";
import { useToast } from "./toast";

export function RevokeButton({ id, number }: { id: string; number: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setOpen(false);
    setReview(false);
  };

  async function revoke() {
    setBusy(true);
    try {
      await api(`/api/certificates/${id}/revoke`, { body: { reason } });
      toast("Certificate revoked");
      close();
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
        Revoke
      </button>
      <Dialog open={open} onClose={close} title={`Revoke ${number}`}>
        {!review ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setReview(true);
            }}
          >
            <label className="label" htmlFor="reason">
              Reason (required, recorded in the audit log)
            </label>
            <textarea
              id="reason"
              className="input"
              rows={3}
              minLength={5}
              maxLength={500}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn" onClick={close}>
                Cancel
              </button>
              <button className="btn btn-primary">Review</button>
            </div>
          </form>
        ) : (
          <>
            <p className="mb-2">
              The public verification page will show this certificate as revoked. The record and PDF are kept. This cannot be undone.
            </p>
            <p className="alert alert-warning">{reason}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setReview(false)}>
                Back
              </button>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={revoke}>
                Revoke certificate
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
