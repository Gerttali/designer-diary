"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { createDexieRepositories } from "./dexie-repositories";
import type { RepositoryBundle } from "./repositories";

const RepositoryContext = createContext<RepositoryBundle | null>(null);

export function RepositoryProvider({
  children,
  repositories: suppliedRepositories,
}: {
  children: ReactNode;
  repositories?: RepositoryBundle;
}) {
  const [repositories] = useState(
    () => suppliedRepositories ?? createDexieRepositories(),
  );

  useEffect(() => () => repositories.close(), [repositories]);

  return (
    <RepositoryContext.Provider value={repositories}>
      {children}
    </RepositoryContext.Provider>
  );
}

export function useRepositories() {
  const repositories = useContext(RepositoryContext);

  if (!repositories) {
    throw new Error("RepositoryProvider is missing.");
  }

  return repositories;
}

export function StorageGuard({ children }: { children: ReactNode }) {
  const repositories = useRepositories();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"checking" | "ready" | "failed">(
    "checking",
  );

  useEffect(() => {
    let active = true;
    setState("checking");

    repositories.healthcheck().then(
      () => active && setState("ready"),
      () => active && setState("failed"),
    );

    return () => {
      active = false;
    };
  }, [attempt, repositories]);

  if (state === "checking") {
    return <p role="status">Opening your diary…</p>;
  }

  if (state === "failed") {
    return (
      <main>
        <h1>Designer Diary needs browser storage</h1>
        <p>
          Entries cannot be saved until browser storage is available. Your diary
          has not been changed.
        </p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </main>
    );
  }

  return children;
}
