import type { FastifyInstance, FastifyReply } from "fastify";
import { adminUserCreateRequestSchema, adminUserPasswordRequestSchema, adminUserUpdateRequestSchema } from "@wathiqa/validation";
import { appendAuditLogEntry } from "../archive/archive-repository";
import { requireAdminPermission } from "../auth/admin-auth";
import {
  AdminUserConflictError,
  AdminUserNotFoundError,
  changeManagedAdminUserPassword,
  createManagedAdminUser,
  deleteManagedAdminUser,
  listManagedAdminUsers,
  updateManagedAdminUser
} from "../auth/admin-user-store";

export async function registerAdminUserRoutes(app: FastifyInstance) {
  app.get("/admin/users", { preHandler: requireAdminPermission("MANAGE_ADMINS") }, async () => ({
    data: await listManagedAdminUsers()
  }));

  app.post("/admin/users", { preHandler: requireAdminPermission("MANAGE_ADMINS") }, async (request, reply) => {
    const parsed = adminUserCreateRequestSchema.parse(request.body);

    try {
      const user = await createManagedAdminUser(parsed);
      await appendAuditLogEntry({
        actorId: request.admin?.userId,
        action: "ADMIN_USER_CREATED",
        targetType: "ADMIN_USER",
        targetId: user.id,
        after: user,
        reason: "Admin account created"
      });

      return reply.status(201).send({ data: user });
    } catch (error) {
      return handleAdminUserError(error, reply);
    }
  });

  app.patch("/admin/users/:id", { preHandler: requireAdminPermission("MANAGE_ADMINS") }, async (request, reply) => {
    const parsed = adminUserUpdateRequestSchema.parse(request.body);
    const { id } = request.params as { id: string };
    const before = (await listManagedAdminUsers()).find((user) => user.id === id);

    try {
      const user = await updateManagedAdminUser(id, parsed);
      await appendAuditLogEntry({
        actorId: request.admin?.userId,
        action: "ADMIN_USER_UPDATED",
        targetType: "ADMIN_USER",
        targetId: user.id,
        ...(before ? { before } : {}),
        after: user,
        reason: "Admin account details updated"
      });

      return { data: user };
    } catch (error) {
      return handleAdminUserError(error, reply);
    }
  });

  app.post("/admin/users/:id/password", { preHandler: requireAdminPermission("MANAGE_ADMINS") }, async (request, reply) => {
    const parsed = adminUserPasswordRequestSchema.parse(request.body);
    const { id } = request.params as { id: string };

    try {
      const user = await changeManagedAdminUserPassword(id, parsed.password);
      await appendAuditLogEntry({
        actorId: request.admin?.userId,
        action: "ADMIN_USER_PASSWORD_CHANGED",
        targetType: "ADMIN_USER",
        targetId: user.id,
        after: user,
        reason: "Admin account password changed"
      });

      return { data: user };
    } catch (error) {
      return handleAdminUserError(error, reply);
    }
  });

  app.delete("/admin/users/:id", { preHandler: requireAdminPermission("MANAGE_ADMINS") }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (request.admin?.userId === id) {
      return reply.status(409).send({
        error: {
          code: "SELF_DELETE_BLOCKED",
          message: "The signed-in admin account cannot delete itself."
        }
      });
    }

    try {
      const user = await deleteManagedAdminUser(id);
      await appendAuditLogEntry({
        actorId: request.admin?.userId,
        action: "ADMIN_USER_DELETED",
        targetType: "ADMIN_USER",
        targetId: user.id,
        after: user,
        reason: "Admin account deleted"
      });

      return { data: user };
    } catch (error) {
      return handleAdminUserError(error, reply);
    }
  });
}

function handleAdminUserError(error: unknown, reply: FastifyReply) {
  if (error instanceof AdminUserConflictError) {
    return reply.status(409).send({
      error: {
        code: "ADMIN_USER_CONFLICT",
        message: error.message
      }
    });
  }

  if (error instanceof AdminUserNotFoundError) {
    return reply.status(404).send({
      error: {
        code: "ADMIN_USER_NOT_FOUND",
        message: error.message
      }
    });
  }

  throw error;
}
