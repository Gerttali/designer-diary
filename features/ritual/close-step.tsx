import { Button } from "@/components/ui/button";
import type { CompletionErrors } from "@/domain/entry-rules";
import type { ProofOfProgress } from "@/domain/proof-of-progress";

import { ProofCard } from "./proof-card";

export function CloseStep({
  errors,
  onComplete,
  proof,
}: {
  errors: CompletionErrors;
  onComplete(): Promise<void>;
  proof: ProofOfProgress;
}) {
  return (
    <div>
      <ProofCard proof={proof} />
      {Object.keys(errors).length > 0 ? (
        <div className="completion-errors" role="alert">
          {Object.values(errors).map((error) => <p key={error}>{error}</p>)}
        </div>
      ) : null}
      <Button type="button" onClick={() => void onComplete()}>
        Complete today’s proof
      </Button>
    </div>
  );
}
