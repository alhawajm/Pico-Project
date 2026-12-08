import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { registerAdminRecordRoutes } from "./modules/admin-records/routes";
import { registerAdminUserRoutes } from "./modules/admin-users/routes";
import { registerAdminAuthRoutes } from "./modules/auth/routes";
import { registerHealthRoutes } from "./modules/health/routes";
import { registerIngestRoutes } from "./modules/ingest/routes";
import { registerMediaRoutes } from "./modules/media/routes";
import { registerMuseumRoutes } from "./modules/museum/routes";
import { registerPublicRecordRoutes } from "./modules/public-records/routes";
import { registerSearchRoutes } from "./modules/search/routes";

export async function buildApp() {
  const app = Fastify({
    logger: process.env.NODE_ENV === "test" || process.env.VITEST ? false : {
      level: process.env.LOG_LEVEL ?? "info"
    }
  });

  const allowedOrigins = browserOrigins();
  await app.register(cors, {
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.has(origin));
    },
    credentials: true
  });
  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    frameguard: false
  });
  await app.register(rateLimit, {
    max: Number(process.env.API_RATE_LIMIT_MAX ?? 600),
    timeWindow: process.env.API_RATE_LIMIT_WINDOW ?? "1 minute"
  });
  await app.register(multipart, {
    limits: {
      fileSize: Number(process.env.MEDIA_UPLOAD_MAX_BYTES ?? 250 * 1024 * 1024),
      files: Number(process.env.MEDIA_BULK_UPLOAD_MAX_FILES ?? 75),
      fields: 6,
      parts: Number(process.env.MEDIA_BULK_UPLOAD_MAX_PARTS ?? 100)
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    const maybeStatus = typeof error === "object" && error !== null && "statusCode" in error
      ? Number((error as { statusCode?: number }).statusCode)
      : undefined;
    const message = error instanceof Error ? error.message : "Request failed";
    const status = maybeStatus && maybeStatus >= 400 ? maybeStatus : 500;
    void reply.status(status).send({
      error: {
        code: status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
        message: status === 500 ? "Unexpected server error" : message
      }
    });
  });

  await app.register(registerHealthRoutes, { prefix: "/v1" });
  await app.register(registerAdminAuthRoutes, { prefix: "/v1" });
  await app.register(registerAdminUserRoutes, { prefix: "/v1" });
  await app.register(registerIngestRoutes, { prefix: "/v1" });
  await app.register(registerAdminRecordRoutes, { prefix: "/v1" });
  await app.register(registerSearchRoutes, { prefix: "/v1" });
  await app.register(registerPublicRecordRoutes, { prefix: "/v1" });
  await app.register(registerMediaRoutes, { prefix: "/v1" });
  await app.register(registerMuseumRoutes, { prefix: "/v1" });

  return app;
}

function browserOrigins() {
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

  if (configured.length) {
    return new Set(configured);
  }

  if (process.env.NODE_ENV === "production") {
    return new Set<string>();
  }

  return new Set([
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:3002",
    "http://localhost:3100",
    "http://localhost:3101",
    "http://localhost:3102",
    "http://127.0.0.1:3100",
    "http://127.0.0.1:3101",
    "http://127.0.0.1:3102"
  ]);
}
