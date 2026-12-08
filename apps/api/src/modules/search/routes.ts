import type { FastifyInstance } from "fastify";
import { searchPublishedRecords } from "../public-records/sample-records";
import { searchQuerySchema } from "@wathiqa/validation";

export async function registerSearchRoutes(app: FastifyInstance) {
  app.get("/search", async (request) => {
    const parsed = searchQuerySchema.parse(request.query);
    const query = parsed.q.trim();
    const limit = parsed.all ? Number.MAX_SAFE_INTEGER : parsed.limit;
    const data = await searchPublishedRecords(query, parsed.type, limit, parsed.locale);
    const suggestions = query.length >= 2
      ? data.slice(0, 6).map((record) => (
          parsed.locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr
        ))
      : [];

    return {
      data,
      meta: {
        suggestions
      }
    };
  });
}
