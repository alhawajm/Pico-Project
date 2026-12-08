import type { FastifyInstance } from "fastify";
import { dryRunIngestBatch, ingestBatch, listIngestBatches } from "../archive/archive-repository";
import { requireAdminPermission } from "../auth/admin-auth";
import { ingestBatchRequestSchema } from "@wathiqa/validation";

export async function registerIngestRoutes(app: FastifyInstance) {
  app.post("/admin/ingest/dry-run", { preHandler: requireAdminPermission("INGEST_MANIFEST") }, async (request) => {
    const parsed = ingestBatchRequestSchema.parse(request.body);
    const report = await dryRunIngestBatch(parsed.source, parsed.records);

    return {
      data: report
    };
  });

  app.post("/admin/ingest/batches", { preHandler: requireAdminPermission("INGEST_MANIFEST") }, async (request) => {
    const parsed = ingestBatchRequestSchema.parse(request.body);
    const report = await ingestBatch(parsed.source, parsed.records);

    return {
      data: report
    };
  });

  app.get("/admin/ingest/batches", { preHandler: requireAdminPermission("ADMIN_READ") }, async () => ({
    data: await listIngestBatches()
  }));
}
