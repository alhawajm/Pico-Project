import type { FastifyInstance } from "fastify";
import { checkDatabaseHealth } from "../database/prisma";

export async function registerHealthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({
    data: {
      ok: true,
      service: "wathiqa-api",
      checkedAt: new Date().toISOString()
    }
  }));

  app.get("/health/deep", async () => {
    const database = await checkDatabaseHealth();

    return {
      data: {
        ok: database !== "unreachable",
        dependencies: {
          database,
          search: process.env.OPENSEARCH_URL ? "configured" : "not_configured",
          redis: process.env.REDIS_URL ? "configured" : "not_configured",
          storage: process.env.S3_ENDPOINT || process.env.S3_BUCKET_ORIGINALS ? "configured" : "not_configured"
        },
        checkedAt: new Date().toISOString()
      }
    };
  });
}
