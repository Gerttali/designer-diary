"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { DiaryScreenshot } from "@/domain/models";
import { compressImage } from "@/lib/storage/image-processing";

interface ScreenshotInputProps {
  idPrefix: string;
  onAdd(file: File): Promise<void>;
  onCaption(id: string, caption: string): void;
  onMove(id: string, direction: "up" | "down"): void;
  onRemove(id: string): void;
  screenshots: DiaryScreenshot[];
}

export function ScreenshotInput({
  idPrefix,
  onAdd,
  onCaption,
  onMove,
  onRemove,
  screenshots,
}: ScreenshotInputProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputId = `${idPrefix}-screenshots`;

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
    <div className="screenshot-field">
      <Field id={inputId} label="Screenshots" optional error={error}>
        <input
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          id={inputId}
          onChange={(event) => void handleFile(event.target.files?.[0])}
          type="file"
        />
      </Field>
      {screenshots.length > 0 ? (
        <ol className="screenshot-list">
          {screenshots.map((screenshot, index) => (
            <li key={screenshot.id}>
              <Field
                id={`${idPrefix}-screenshot-caption-${screenshot.id}`}
                label={`Caption for screenshot ${index + 1}`}
                optional
              >
                <input
                  id={`${idPrefix}-screenshot-caption-${screenshot.id}`}
                  onChange={(event) => onCaption(screenshot.id, event.target.value)}
                  value={screenshot.caption}
                />
              </Field>
              <div className="button-row">
                <Button
                  aria-label={`Move screenshot ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => onMove(screenshot.id, "up")}
                  type="button"
                  variant="secondary"
                >
                  ↑
                </Button>
                <Button
                  aria-label={`Move screenshot ${index + 1} down`}
                  disabled={index === screenshots.length - 1}
                  onClick={() => onMove(screenshot.id, "down")}
                  type="button"
                  variant="secondary"
                >
                  ↓
                </Button>
                <Button
                  aria-label={`Remove screenshot ${index + 1}`}
                  onClick={() => onRemove(screenshot.id)}
                  type="button"
                  variant="danger"
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
