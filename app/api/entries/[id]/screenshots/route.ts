import { NextResponse } from "next/server";

import { createFsStore } from "@/lib/storage/fs-store";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const screenshots = await createFsStore().listScreenshotMetaByEntry(id);
  return NextResponse.json(screenshots);
}
