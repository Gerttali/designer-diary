import { BundleError, type ApplyImportRequest } from "@/lib/storage/bundle-types";
import type { DiaryBundleService } from "@/lib/storage/bundle-service";

const NO_STORE = { "Cache-Control": "no-store" };

function errorStatus(error: BundleError): number {
  if (error.code === "conflict_changed") return 409;
  if (error.code === "plan_expired") return 410;
  if (error.code === "transaction_failed") return 500;
  return 400;
}

function errorResponse(error: unknown): Response {
  if (error instanceof BundleError) {
    return Response.json(
      { error: error.message },
      { status: errorStatus(error), headers: NO_STORE },
    );
  }
  return Response.json(
    { error: "Diary transfer failed." },
    { status: 500, headers: NO_STORE },
  );
}

export function createDiaryTransferHandlers(
  service: DiaryBundleService,
  options: { now?: () => Date } = {},
) {
  const now = options.now ?? (() => new Date());

  return {
    async exportDiary(): Promise<Response> {
      try {
        const bytes = await service.exportBundle();
        const date = now().toISOString().slice(0, 10);
        return new Response(Buffer.from(bytes), {
          headers: {
            ...NO_STORE,
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="designer-diary-${date}.zip"`,
          },
        });
      } catch (error) {
        return errorResponse(error);
      }
    },

    async analyzeImport(request: Request): Promise<Response> {
      try {
        const form = await request.formData();
        const bundle = form.get("bundle");
        if (!bundle || typeof bundle === "string") {
          return Response.json(
            { error: "Choose a diary ZIP bundle to import." },
            { status: 400, headers: NO_STORE },
          );
        }
        const analysis = await service.analyzeImport(
          new Uint8Array(await bundle.arrayBuffer()),
        );
        return Response.json(analysis, { headers: NO_STORE });
      } catch (error) {
        return errorResponse(error);
      }
    },

    async applyImport(request: Request): Promise<Response> {
      try {
        const body = (await request.json()) as ApplyImportRequest;
        if (!body?.planToken || !body.resolutions || typeof body.resolutions !== "object") {
          return Response.json(
            { error: "Import choices are incomplete." },
            { status: 400, headers: NO_STORE },
          );
        }
        return Response.json(await service.applyImport(body), {
          headers: NO_STORE,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
