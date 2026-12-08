import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { museumBookPageSchema, museumDisplayHeartbeatSchema } from "@wathiqa/validation";
import { verifyAdminToken } from "../auth/admin-auth";
import { getMuseumDisplayHealth, registerMuseumDisplay } from "./display-registry";
import { clearMuseumSession, getMuseumSession, selectMuseumRecord, setMuseumBookPage } from "./session-store";

export async function registerMuseumRoutes(app: FastifyInstance) {
  app.get("/museum/session", async () => ({
    data: await getMuseumSession()
  }));

  app.post("/museum/session", { preHandler: requireMuseumControl }, async (request, reply) => {
    const body = request.body as { recordId?: string };
    if (!body.recordId) {
      return reply.status(400).send({
        error: {
          code: "BAD_REQUEST",
          message: "recordId is required"
        }
      });
    }

    const session = await selectMuseumRecord(body.recordId);
    if (!session) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Published record not found"
        }
      });
    }

    return { data: session };
  });

  app.delete("/museum/session", { preHandler: requireMuseumControl }, async () => ({
    data: await clearMuseumSession()
  }));

  app.patch("/museum/session", { preHandler: requireMuseumControl }, async (request, reply) => {
    const parsed = museumBookPageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: { code: "BAD_REQUEST", message: "A non-negative book page index is required." }
      });
    }

    const session = await setMuseumBookPage(parsed.data.bookPageIndex);
    if (!session) {
      return reply.status(409).send({
        error: { code: "NO_ACTIVE_RECORD", message: "Select a museum record before changing book pages." }
      });
    }

    return { data: session };
  });

  app.get("/museum/displays", { preHandler: requireMuseumControl }, async () => ({
    data: await getMuseumDisplayHealth()
  }));

  app.post("/museum/displays/heartbeat", { preHandler: requireMuseumControl }, async (request, reply) => {
    const parsed = museumDisplayHeartbeatSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: { code: "BAD_REQUEST", message: "A valid display heartbeat is required." }
      });
    }

    const userAgent = request.headers["user-agent"];
    return {
      data: await registerMuseumDisplay(parsed.data, Array.isArray(userAgent) ? userAgent[0] : userAgent)
    };
  });
}

async function requireMuseumControl(request: FastifyRequest, reply: FastifyReply) {
  const authorization = request.headers.authorization;
  if (authorization?.startsWith("Bearer ") && verifyAdminToken(authorization.slice("Bearer ".length).trim())) {
    return;
  }

  const expected = process.env.MUSEUM_CONTROL_TOKEN;
  if (!expected && process.env.NODE_ENV !== "production") return;
  const received = request.headers["x-wathiqa-museum-token"];
  const token = Array.isArray(received) ? received[0] : received;
  if (expected && token && safeEqual(expected, token)) return;

  return reply.status(401).send({
    error: { code: "MUSEUM_CONTROL_UNAUTHORIZED", message: "Museum control authentication is required." }
  });
}

function safeEqual(expected: string, received: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}
