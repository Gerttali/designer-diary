import type { ReactNode } from "react";

export function StatusMessage({ children }: { children: ReactNode }) {
  return (
    <p className="status-message" role="status" aria-live="polite">
      {children}
    </p>
  );
}
