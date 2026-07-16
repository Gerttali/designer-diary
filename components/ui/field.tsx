import type { ReactNode } from "react";

export function Field({
  children,
  error,
  hint,
  id,
  label,
  optional = false,
}: {
  children: ReactNode;
  error?: string;
  hint?: string;
  id: string;
  label: string;
  optional?: boolean;
}) {
  return (
    <div className="field">
      <div className="field__label-row">
        <label htmlFor={id}>{label}</label>
        {optional ? <span>Optional</span> : null}
      </div>
      {children}
      {hint ? <p className="field__hint">{hint}</p> : null}
      {error ? <p className="field__error">{error}</p> : null}
    </div>
  );
}
