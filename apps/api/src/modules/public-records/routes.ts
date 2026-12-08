import type { FastifyInstance } from "fastify";
import { findPublishedRecord } from "./sample-records";

export async function registerPublicRecordRoutes(app: FastifyInstance) {
  app.get("/records/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const record = await findPublishedRecord(id);

    if (!record) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Record not found"
        }
      });
    }

    return { data: record };
  });
}
