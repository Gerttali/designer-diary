import type { DiaryScreenshot, Entry } from "@/domain/models";

import type {
  EntryRepository,
  RepositoryBundle,
  ScreenshotRepository,
} from "./repositories";
import type { ScreenshotMeta } from "./fs-store";

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function createHttpRepositories(
  baseUrl = "",
): RepositoryBundle {
  const entries: EntryRepository = {
    async save(entry) {
      const response = await fetch(`${baseUrl}/api/entries`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      });
      if (!response.ok) {
        throw new Error(await response.text());
      }
    },
    async get(id) {
      const response = await fetch(`${baseUrl}/api/entries/${id}`);
      if (response.status === 404) return undefined;
      return parseJson<Entry>(response);
    },
    async listAll() {
      return parseJson<Entry[]>(await fetch(`${baseUrl}/api/entries`));
    },
    async remove(id) {
      const response = await fetch(`${baseUrl}/api/entries/${id}`, {
        method: "DELETE",
      });
      if (!response.ok && response.status !== 404) {
        throw new Error(await response.text());
      }
    },
  };

  const screenshots: ScreenshotRepository = {
    async save(screenshot) {
      const form = new FormData();
      const meta: ScreenshotMeta = {
        id: screenshot.id,
        entryId: screenshot.entryId,
        mimeType: screenshot.mimeType,
        caption: screenshot.caption,
        sortOrder: screenshot.sortOrder,
        createdAt: screenshot.createdAt,
      };
      form.append("meta", JSON.stringify(meta));
      form.append(
        "file",
        screenshot.blob,
        screenshot.id,
      );

      const response = await fetch(`${baseUrl}/api/screenshots`, {
        method: "PUT",
        body: form,
      });
      if (!response.ok) {
        throw new Error(await response.text());
      }
    },
    async listByEntry(entryId) {
      const metas = await parseJson<ScreenshotMeta[]>(
        await fetch(`${baseUrl}/api/entries/${entryId}/screenshots`),
      );

      return Promise.all(
        metas.map(async (meta) => {
          const fileResponse = await fetch(
            `${baseUrl}/api/screenshots/${meta.id}/file`,
          );
          if (!fileResponse.ok) {
            throw new Error(`Screenshot ${meta.id} could not be loaded.`);
          }
          const blob = await fileResponse.blob();
          return { ...meta, blob } satisfies DiaryScreenshot;
        }),
      );
    },
    async remove(id) {
      const response = await fetch(`${baseUrl}/api/screenshots/${id}`, {
        method: "DELETE",
      });
      if (!response.ok && response.status !== 404) {
        throw new Error(await response.text());
      }
    },
  };

  const transfer: RepositoryBundle["transfer"] = {
    async exportBundle() {
      const response = await fetch(`${baseUrl}/api/diary/export`);
      if (!response.ok) throw new Error(await response.text());
      return response.blob();
    },
    async analyzeImport(file) {
      const form = new FormData();
      form.append("bundle", file);
      return parseJson(
        await fetch(`${baseUrl}/api/diary/import/analyze`, {
          method: "POST",
          body: form,
        }),
      );
    },
    async applyImport(request) {
      return parseJson(
        await fetch(`${baseUrl}/api/diary/import/apply`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        }),
      );
    },
  };

  return {
    entries,
    screenshots,
    transfer,
    async healthcheck() {
      const response = await fetch(`${baseUrl}/api/health`);
      if (!response.ok) {
        throw new Error("Local diary storage is unavailable.");
      }
    },
    close() {
      // HTTP client has nothing to close.
    },
  };
}
