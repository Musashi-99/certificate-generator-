"use client";
import { createContext, useCallback, useContext, useState } from "react";

const ToastContext = createContext<(message: string, kind?: "success" | "error") => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: string; id: number } | null>(null);
  const show = useCallback((message: string, kind: "success" | "error" = "success") => {
    const id = Date.now();
    setToast({ message, kind, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 6000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="fixed right-4 bottom-4 z-50 max-w-sm">
        {toast && (
          <div className={`alert animate-rise shadow-lift ${toast.kind === "error" ? "alert-error" : "alert-success"}`}>
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
