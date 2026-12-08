import type { FastifyInstance, FastifyReply } from "fastify";
import type { AuditLogEntry } from "@wathiqa/shared-types";
import {
  findAdminRecord,
  getArchiveMonitoringSummary,
  listAdminRecords,
  listAuditLogs,
  publishRecord,
  RecordTransitionError,
  updateRecordMetadata,
  verifyRecord,
  withholdRecord
} from "../archive/archive-repository";
import { requireAdminPermission } from "../auth/admin-auth";
import { adminRecordUpdateRequestSchema, adminRecordsQuerySchema, recordActionRequestSchema } from "@wathiqa/validation";

export async function registerAdminRecordRoutes(app: FastifyInstance) {
  app.get("/admin/records", { preHandler: requireAdminPermission("ADMIN_READ") }, async (request) => {
    const parsed = adminRecordsQuerySchema.parse(request.query);
    const data = await listAdminRecords(parsed.status);

    return {
      data,
      meta: {
        total: data.length
      }
    };
  });

  app.get("/admin/records/:id", { preHandler: requireAdminPermission("ADMIN_READ") }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const record = await findAdminRecord(id);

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

  app.patch("/admin/records/:id", { preHandler: requireAdminPermission("CURATE_RECORDS") }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = adminRecordUpdateRequestSchema.parse(request.body);
    return applyRecordAction(reply, () => updateRecordMetadata(id, parsed, request.admin?.userId));
  });

  app.post("/admin/records/:id/verify", { preHandler: requireAdminPermission("CURATE_RECORDS") }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = recordActionRequestSchema.parse(request.body);
    return applyRecordAction(reply, () => verifyRecord(id, { ...parsed, actorId: request.admin?.userId }));
  });

  app.post("/admin/records/:id/publish", { preHandler: requireAdminPermission("CURATE_RECORDS") }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = recordActionRequestSchema.parse(request.body);
    return applyRecordAction(reply, () => publishRecord(id, { ...parsed, actorId: request.admin?.userId }));
  });

  app.post("/admin/records/:id/withhold", { preHandler: requireAdminPermission("CURATE_RECORDS") }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = recordActionRequestSchema.parse(request.body);
    return applyRecordAction(reply, () => withholdRecord(id, { ...parsed, actorId: request.admin?.userId }));
  });

  app.get("/admin/audit", { preHandler: requireAdminPermission("ADMIN_READ") }, async () => ({
    data: await listAuditLogs()
  }));

  app.get("/admin/audit/export", { preHandler: requireAdminPermission("EXPORT_AUDIT") }, async (_request, reply) => {
    const csv = auditLogsToCsv(await listAuditLogs());
    const date = new Date().toISOString().slice(0, 10);

    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", `attachment; filename="wathiqa-audit-${date}.csv"`)
      .send(csv);
  });

  app.get("/admin/monitoring", { preHandler: requireAdminPermission("ADMIN_READ") }, async () => ({
    data: await getArchiveMonitoringSummary()
  }));
}

async function applyRecordAction(
  reply: FastifyReply,
  action: () => ReturnType<typeof verifyRecord>
) {
  try {
    const record = await action();

    if (!record) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Record not found"
        }
      });
    }

    return { data: record };
  } catch (error) {
    if (error instanceof RecordTransitionError) {
      return reply.status(409).send({
        error: {
          code: "INVALID_TRANSITION",
          message: error.message
        }
      });
    }

    throw error;
  }
}

function auditLogsToCsv(entries: AuditLogEntry[]) {
  const header = ["id", "occurredAt", "actorId", "action", "targetType", "targetId", "reason", "before", "after"];
  const rows = entries.map((entry) => [
    entry.id,
    entry.occurredAt,
    entry.actorId ?? "",
    entry.action,
    entry.targetType,
    entry.targetId ?? "",
    entry.reason ?? "",
    jsonCell(entry.before),
    jsonCell(entry.after)
  ]);

  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function jsonCell(value: unknown) {
  return value === undefined ? "" : JSON.stringify(value);
}

function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, "\"\"")}"`;
}
