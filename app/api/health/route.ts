import { NextResponse } from "next/server";

import { createFsStore } from "@/lib/storage/fs-store";

export const runtime = "nodejs";

export async function GET() {
  try {
    await createFsStore().healthcheck();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Storage unavailable",
      },
      { status: 500 },
    );
  }
}
