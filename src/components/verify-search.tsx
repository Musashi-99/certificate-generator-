"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function VerifySearch({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [number, setNumber] = useState(initial);
  return (
    <form
      action="/verify"
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (number.trim()) router.push(`/verify/${encodeURIComponent(number.trim().toUpperCase())}`);
      }}
    >
      <label htmlFor="number" className="sr-only">
        Certificate number
      </label>
      <input
        id="number"
        name="number"
        required
        className="input mono min-h-13 uppercase"
        placeholder="IEDC-2026-XXXXXXXX"
        value={number}
        onChange={(e) => setNumber(e.target.value)}
        maxLength={30}
        autoComplete="off"
      />
      <button className="btn btn-primary btn-lg">Verify</button>
    </form>
  );
}
