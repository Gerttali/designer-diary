"use client";

import { useState } from "react";

import { Field } from "@/components/ui/field";
import { compressImage } from "@/lib/storage/image-processing";

export function ScreenshotInput({ onAdd }: { onAdd(file: File): Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");

    try {
      await onAdd(await compressImage(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This screenshot could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Field id="screenshots" label="Screenshots" optional error={error}>
      <input
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        id="screenshots"
        onChange={(event) => void handleFile(event.target.files?.[0])}
        type="file"
      />
    </Field>
  );
}
