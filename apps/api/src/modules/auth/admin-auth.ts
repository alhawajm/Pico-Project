import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ADMIN_ROLES, type AdminPrincipal, type AdminRole } from "@wathiqa/shared-types";
import { hasAdminPermission, type AdminPermission } from "./admin-auth-policy";

interface AdminTokenPayload {
  sub: string;
  email: string;
  role: AdminRole;
  iat: number;
  exp: number;
  name?: string | undefined;
}

declare module "fastify" {
  interface FastifyRequest {
    admin?: AdminPrincipal;
  }
}

export function requireAdminRole(allowedRoles: AdminRole[] = [...ADMIN_ROLES]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const principal = getPrincipalFromRequest(request);

    if (!principal) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Admin authentication is required."
        }
      });
    }

    if (!allowedRoles.includes(principal.role)) {
      return reply.status(403).send({
        error: {
          code: "FORBIDDEN",
          message: "Admin role is not permitted for this action."
        }
      });
    }

    request.admin = principal;
  };
}

export function requireAdminPermission(permission: AdminPermission) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const principal = getPrincipalFromRequest(request);

    if (!principal) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Admin authentication is required."
        }
      });
    }

    if (!hasAdminPermission(principal.role, permission)) {
      return reply.status(403).send({
        error: {
          code: "FORBIDDEN",
          message: "Admin role is not permitted for this action."
        }
      });
    }

    request.admin = principal;
  };
}

export function createAdminToken(principal: AdminPrincipal): string {
  const payload: AdminTokenPayload = {
    sub: principal.userId,
    email: principal.email,
    role: principal.role,
    iat: Math.floor(new Date(principal.issuedAt).getTime() / 1000),
    exp: Math.floor(new Date(principal.expiresAt).getTime() / 1000),
    ...(principal.name ? { name: principal.name } : {})
  };
  const encodedHeader = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = sign(signingInput);

  return `${signingInput}.${signature}`;
}

export function verifyAdminToken(token: string): AdminPrincipal | undefined {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return undefined;
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  if (!encodedHeader || !encodedPayload || !signature) {
    return undefined;
  }

  const expectedSignature = sign(`${encodedHeader}.${encodedPayload}`);
  if (!safeEqual(expectedSignature, signature)) {
    return undefined;
  }

  const payload = parseJson<AdminTokenPayload>(base64UrlDecode(encodedPayload));
  if (!payload || !ADMIN_ROLES.includes(payload.role) || payload.exp <= Math.floor(Date.now() / 1000)) {
    return undefined;
  }

  return {
    userId: payload.sub,
    email: payload.email,
    role: payload.role,
    issuedAt: new Date(payload.iat * 1000).toISOString(),
    expiresAt: new Date(payload.exp * 1000).toISOString(),
    ...(payload.name ? { name: payload.name } : {})
  };
}

function getPrincipalFromRequest(request: FastifyRequest): AdminPrincipal | undefined {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    return undefined;
  }

  return verifyAdminToken(authorization.slice("Bearer ".length).trim());
}

function getAuthSecret() {
  const secret = process.env.ADMIN_AUTH_SECRET;
  if (secret) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_AUTH_SECRET is required in production.");
  }

  return "wathiqa-local-admin-secret";
}

function sign(input: string) {
  return base64UrlEncode(createHmac("sha256", getAuthSecret()).update(input).digest());
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function base64UrlEncode(input: string | Buffer) {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(input: string) {
  return Buffer.from(input, "base64url").toString("utf8");
}

function parseJson<T>(input: string): T | undefined {
  try {
    return JSON.parse(input) as T;
  } catch {
    return undefined;
  }
}
