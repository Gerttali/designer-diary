import { NextResponse } from "next/server";

import type { Entry } from "@/domain/models";
import { createFsStore } from "@/lib/storage/fs-store";

export const runtime = "nodejs";

export async function GET() {
  const entries = await createFsStore().listEntries();
  return NextResponse.json(entries);
}

export async function PUT(request: Request) {
  const entry = (await request.json()) as Entry;
  if (!entry?.id || !entry.entryDate) {
    return NextResponse.json({ error: "Invalid entry" }, { status: 400 });
  }
  await createFsStore().saveEntry(entry);
  return NextResponse.json(entry);
}
