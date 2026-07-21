"use client";

import { useState } from "react";

import type {
  ConflictResolution,
  ImportAnalysis,
  ImportResult,
} from "@/lib/storage/bundle-types";
import { useRepositories } from "@/lib/storage/repository-context";

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function resultMessage(result: ImportResult): string {
  const parts: string[] = [];
  if (result.imported) parts.push(countLabel(result.imported, "new entry", "new entries"));
  if (result.replaced) parts.push(`replaced ${countLabel(result.replaced, "entry", "entries")}`);
  if (result.copied) parts.push(`${countLabel(result.copied, "entry", "entries")} as copies`);
  if (result.kept) parts.push(`kept ${countLabel(result.kept, "existing entry", "existing entries")}`);
  const summary =
    parts.length < 2
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return summary ? `Imported ${summary}.` : "Nothing needed to be imported.";
}

function analysisSummary(analysis: ImportAnalysis): string {
  return `${countLabel(analysis.newEntryCount, "new entry", "new entries")} and ${countLabel(
    analysis.screenshotCount,
    "screenshot",
  )} are ready.`;
}

export function DiaryTransfer({ onImported }: { onImported: () => void }) {
  const repositories = useRepositories();
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null);
  const [resolutions, setResolutions] = useState<
    Record<string, ConflictResolution>
  >({});
  const [applyAll, setApplyAll] = useState(false);
  const [busy, setBusy] = useState<"export" | "analyze" | "apply" | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function handleExport() {
    setBusy("export");
    setError("");
    setStatus("");
    try {
      const blob = await repositories.transfer.exportBundle();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `designer-diary-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatus("Diary exported as a ZIP bundle.");
    } catch (exportError) {
      setError(
        exportError instanceof Error ? exportError.message : "Diary export failed.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setStatus("");
    setAnalysis(null);
    setResolutions({});
    setApplyAll(false);
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setError("Choose a .zip diary bundle.");
      return;
    }

    setBusy("analyze");
    try {
      const next = await repositories.transfer.analyzeImport(file);
      setAnalysis(next);
      setStatus("Bundle checked and ready for review.");
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "Diary bundle could not be checked.",
      );
    } finally {
      setBusy(null);
    }
  }

  function chooseResolution(entryId: string, resolution: ConflictResolution) {
    if (applyAll && analysis) {
      setResolutions(
        Object.fromEntries(
          analysis.conflicts.map((conflict) => [conflict.entryId, resolution]),
        ),
      );
      return;
    }
    setResolutions((current) => ({ ...current, [entryId]: resolution }));
  }

  function toggleApplyAll(checked: boolean) {
    setApplyAll(checked);
    if (!checked || !analysis) return;
    const selected = analysis.conflicts
      .map((conflict) => resolutions[conflict.entryId])
      .find((resolution) => resolution !== undefined);
    if (selected) {
      setResolutions(
        Object.fromEntries(
          analysis.conflicts.map((conflict) => [conflict.entryId, selected]),
        ),
      );
    }
  }

  async function confirmImport() {
    if (!analysis) return;
    setBusy("apply");
    setError("");
    setStatus("");
    try {
      const result = await repositories.transfer.applyImport({
        planToken: analysis.planToken,
        resolutions,
      });
      setAnalysis(null);
      setResolutions({});
      setApplyAll(false);
      setStatus(resultMessage(result));
      onImported();
    } catch (applyError) {
      setError(
        applyError instanceof Error ? applyError.message : "Diary import failed.",
      );
    } finally {
      setBusy(null);
    }
  }

  const allResolved =
    analysis?.conflicts.every((conflict) => resolutions[conflict.entryId]) ?? false;
  const replacing = Object.values(resolutions).some(
    (resolution) => resolution === "replace",
  );

  return (
    <section aria-label="Diary import and export" className="diary-transfer">
      <div className="diary-transfer__actions">
        <button
          className="button button--secondary"
          disabled={busy !== null}
          onClick={() => void handleExport()}
          type="button"
        >
          {busy === "export" ? "Exporting…" : "Export diary"}
        </button>
        <label
          aria-disabled={busy !== null}
          className={`button button--secondary diary-transfer__import${
            busy !== null ? " diary-transfer__import--disabled" : ""
          }`}
        >
          {busy === "analyze" ? "Checking…" : "Import diary"}
          <input
            accept=".zip,application/zip"
            aria-label="Import diary bundle"
            disabled={busy !== null}
            onChange={(event) => {
              void handleFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
            type="file"
          />
        </label>
      </div>

      {status ? <p role="status">{status}</p> : null}
      {error ? <p role="alert">{error}</p> : null}

      {analysis ? (
        <div className="diary-transfer__review">
          <div className="diary-transfer__review-heading">
            <div>
              <p className="eyebrow">Import review</p>
              <h2>
                {analysis.conflicts.length === 0
                  ? "Ready to import"
                  : `${countLabel(analysis.conflicts.length, "entry", "entries")} conflict with this diary`}
              </h2>
            </div>
            <button
              className="diary-transfer__cancel"
              disabled={busy === "apply"}
              onClick={() => {
                setAnalysis(null);
                setResolutions({});
                setStatus("");
              }}
              type="button"
            >
              Cancel
            </button>
          </div>
          <p className="diary-transfer__summary">{analysisSummary(analysis)}</p>

          {analysis.conflicts.length > 0 ? (
            <div className="diary-transfer__conflicts">
              <label className="diary-transfer__apply-all">
                <input
                  checked={applyAll}
                  disabled={busy === "apply"}
                  onChange={(event) => toggleApplyAll(event.currentTarget.checked)}
                  type="checkbox"
                />
                Apply to all conflicts
              </label>
              {analysis.conflicts.map((conflict) => (
                <fieldset key={conflict.entryId}>
                  <legend>
                    <time dateTime={conflict.entryDate}>{conflict.entryDate}</time>
                    <span>{conflict.entryId}</span>
                  </legend>
                  <div className="diary-transfer__choices">
                    {(
                      [
                        ["replace", "Replace"],
                        ["keep", "Keep existing"],
                        ["copy", "Import as copy"],
                      ] as const
                    ).map(([value, label]) => (
                      <label key={value}>
                        <input
                          checked={resolutions[conflict.entryId] === value}
                          disabled={busy === "apply"}
                          name={`conflict-${conflict.entryId}`}
                          onChange={() => chooseResolution(conflict.entryId, value)}
                          type="radio"
                          value={value}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          ) : null}

          {replacing ? (
            <p className="diary-transfer__warning">
              This replaces the existing entry and its screenshots with the version
              from this bundle.
            </p>
          ) : null}

          <div className="diary-transfer__confirm">
            <button
              className="button button--primary"
              disabled={!allResolved || busy === "apply"}
              onClick={() => void confirmImport()}
              type="button"
            >
              {busy === "apply" ? "Importing…" : "Import diary"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
