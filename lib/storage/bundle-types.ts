export type ConflictResolution = "replace" | "keep" | "copy";

export interface ImportConflict {
  entryId: string;
  entryDate: string;
}

export interface ImportAnalysis {
  planToken: string;
  newEntryCount: number;
  screenshotCount: number;
  conflicts: ImportConflict[];
}

export interface ApplyImportRequest {
  planToken: string;
  resolutions: Record<string, ConflictResolution>;
}

export interface ImportResult {
  imported: number;
  replaced: number;
  kept: number;
  copied: number;
}

export type BundleErrorCode =
  | "invalid_bundle"
  | "unsupported_version"
  | "unsafe_archive"
  | "conflict_changed"
  | "plan_expired"
  | "transaction_failed";

export class BundleError extends Error {
  constructor(
    public readonly code: BundleErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BundleError";
  }
}
