"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { createBlankEntry } from "@/domain/entry-rules";
import { useRepositories } from "@/lib/storage/repository-context";

export default function NewEntryPage() {
  const repositories = useRepositories();
  const router = useRouter();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [draft] = useState(() => createBlankEntry());

  useEffect(() => {
    let cancelled = false;

    void repositories.entries
      .save(draft)
      .then(() => {
        if (!cancelled) {
          router.replace(`/diary/${draft.id}`);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(
            cause instanceof Error ? cause.message : "Couldn’t create a new entry.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [repositories, router, attempt, draft]);

  if (error) {
    return (
      <main className="diary-doc">
        <p role="status">{error}</p>
        <Button
          onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
          type="button"
          variant="primary"
        >
          Try again
        </Button>
      </main>
    );
  }

  return <p role="status">Creating entry…</p>;
}
