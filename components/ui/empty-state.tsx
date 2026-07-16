import type { ReactNode } from "react";

export function EmptyState({
  action,
  description,
  title,
}: {
  action?: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <section className="empty-state">
      <p className="eyebrow">Start here</p>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </section>
  );
}
