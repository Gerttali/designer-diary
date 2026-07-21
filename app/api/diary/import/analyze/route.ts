import { createDiaryBundleService } from "@/lib/storage/bundle-service";
import { createFsStore } from "@/lib/storage/fs-store";

import { createDiaryTransferHandlers } from "../../transfer-handlers";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return createDiaryTransferHandlers(
    createDiaryBundleService(createFsStore()),
  ).analyzeImport(request);
}
