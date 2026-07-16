import { Field } from "@/components/ui/field";
import type { Entry } from "@/domain/models";

type UpdateEntry = <K extends keyof Entry>(field: K, value: Entry[K]) => void;

export function ReflectStep({ entry, onUpdate }: { entry: Entry; onUpdate: UpdateEntry }) {
  return (
    <div className="ritual-fields">
      <Field id="progress-narrative" label="Progress narrative">
        <textarea
          id="progress-narrative"
          onChange={(event) => onUpdate("progressNarrative", event.target.value)}
          placeholder="What became clearer, stronger, or more complete?"
          value={entry.progressNarrative}
        />
      </Field>
      <Field id="product-impact" label="Product impact" optional>
        <textarea id="product-impact" onChange={(event) => onUpdate("productImpact", event.target.value)} value={entry.productImpact} />
      </Field>
      <Field id="decisions" label="Decisions made" optional>
        <textarea id="decisions" onChange={(event) => onUpdate("decisions", event.target.value)} value={entry.decisions} />
      </Field>
      <Field id="friction" label="Open friction" optional>
        <textarea id="friction" onChange={(event) => onUpdate("friction", event.target.value)} value={entry.friction} />
      </Field>
      <Field id="next-step" label="Next step" optional>
        <textarea id="next-step" onChange={(event) => onUpdate("nextStep", event.target.value)} value={entry.nextStep} />
      </Field>
    </div>
  );
}
