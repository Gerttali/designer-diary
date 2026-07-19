import { NextResponse } from "next/server";

import type { DiaryScreenshot } from "@/domain/models";
import { createFsStore, type ScreenshotMeta } from "@/lib/storage/fs-store";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const form = await request.formData();
  const metaRaw = form.get("meta");
  const file = form.get("file");

  if (typeof metaRaw !== "string" || !(file instanceof File)) {
    return NextResponse.json({ error: "Invalid screenshot payload" }, { status: 400 });
  }

  let meta: ScreenshotMeta;
  try {
    meta = JSON.parse(metaRaw) as ScreenshotMeta;
  } catch {
    return NextResponse.json({ error: "Invalid screenshot metadata" }, { status: 400 });
  }

  if (!meta.id || !meta.entryId) {
    return NextResponse.json({ error: "Invalid screenshot metadata" }, { status: 400 });
  }

  const screenshot: DiaryScreenshot = {
    ...meta,
    mimeType: meta.mimeType || file.type || "application/octet-stream",
    blob: file,
  };

  await createFsStore().saveScreenshot(screenshot);
  return NextResponse.json(meta);
}
