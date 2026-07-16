import type { ProofOfProgress } from "@/domain/proof-of-progress";

export function ProofCard({ proof }: { proof: ProofOfProgress }) {
  return (
    <article className="proof-card">
      <p className="proof-card__label">Proof of Progress · {proof.projectName}</p>
      <h2>{proof.title}</h2>
      <p className="proof-card__narrative">{proof.narrative || "Your progress narrative will appear here."}</p>
      <div className="proof-card__evidence">
        <span>{proof.evidence.screenshots} screenshot{proof.evidence.screenshots === 1 ? "" : "s"}</span>
        <span>{proof.evidence.gitSummary} Git summary</span>
      </div>
      {proof.productImpact ? <ProofSection label="Product impact" value={proof.productImpact} /> : null}
      {proof.decisions ? <ProofSection label="Decision" value={proof.decisions} /> : null}
      {proof.friction ? <ProofSection label="Open friction" value={proof.friction} /> : null}
      {proof.nextStep ? <ProofSection label="Next move" value={proof.nextStep} /> : null}
    </article>
  );
}

function ProofSection({ label, value }: { label: string; value: string }) {
  return (
    <section className="proof-card__section">
      <h3>{label}</h3>
      <p>{value}</p>
    </section>
  );
}
