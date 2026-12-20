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
        className="input mono min-h-12 text-base uppercase"
        placeholder="IEDC-2026-XXXXXXXX"
        value={number}
        onChange={(e) => setNumber(e.target.value)}
        maxLength={30}
        autoComplete="off"
      />
      <button className="btn btn-primary min-h-12 px-6">Verify</button>
    </form>
  );
}
