import type { FastifyInstance } from "fastify";
import { adminLoginRequestSchema } from "@wathiqa/validation";
import { createAdminToken, requireAdminRole } from "./admin-auth";
import {
  authenticateAdminCredentials,
  authenticateTrustedAdminIdentity,
  getAdminAuthCapabilities
} from "./admin-identity-provider";

export async function registerAdminAuthRoutes(app: FastifyInstance) {
  app.get("/admin/auth/provider", async () => ({
    data: getAdminAuthCapabilities()
  }));

  app.post("/admin/auth/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
    const parsed = adminLoginRequestSchema.parse(request.body);
    const principal = await authenticateAdminCredentials(parsed.email, parsed.password);

    if (!principal) {
      return reply.status(401).send({
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid admin email or password."
        }
      });
    }

    return {
      data: {
        token: createAdminToken(principal),
        principal,
        expiresAt: principal.expiresAt
      }
    };
  });

  app.post("/admin/auth/sso", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request, reply) => {
    const principal = authenticateTrustedAdminIdentity(
      {
        email: headerValue(request.headers["x-wathiqa-admin-email"]),
        role: headerValue(request.headers["x-wathiqa-admin-role"]),
        name: headerValue(request.headers["x-wathiqa-admin-name"]),
        userId: headerValue(request.headers["x-wathiqa-admin-id"])
      },
      headerValue(request.headers["x-wathiqa-sso-secret"])
    );

    if (!principal) {
      return reply.status(401).send({
        error: {
          code: "INVALID_SSO_HANDOFF",
          message: "Invalid admin SSO handoff."
        }
      });
    }

    return {
      data: {
        token: createAdminToken(principal),
        principal,
        expiresAt: principal.expiresAt
      }
    };
  });

  app.get("/admin/auth/me", { preHandler: requireAdminRole() }, async (request) => ({
    data: request.admin
  }));
}

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
