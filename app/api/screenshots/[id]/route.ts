import { NextResponse } from "next/server";

import { createFsStore } from "@/lib/storage/fs-store";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  await createFsStore().removeScreenshot(id);
  return new NextResponse(null, { status: 204 });
}
