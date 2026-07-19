"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { createHttpRepositories } from "./http-repositories";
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
    () => suppliedRepositories ?? createHttpRepositories(),
  );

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
        <h1>Dev Diary needs local storage</h1>
        <p>
          Entries are saved on disk via the local app server. Make sure{" "}
          <code>pnpm dev</code> is running and try again.
        </p>
        <button
          type="button"
          onClick={() => {
            setState("checking");
            setAttempt((value) => value + 1);
          }}
        >
          Try again
        </button>
      </main>
    );
  }

  return children;
}
