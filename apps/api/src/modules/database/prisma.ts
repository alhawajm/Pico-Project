import { PrismaClient } from "@prisma/client";

let prisma: PrismaClient | undefined;

export type DependencyHealth = "ok" | "not_configured" | "unreachable";

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export function getPrismaClient() {
  if (!isDatabaseConfigured()) {
    throw new Error("DATABASE_URL is not configured.");
  }

  prisma ??= new PrismaClient();
  return prisma;
}

export async function checkDatabaseHealth(): Promise<DependencyHealth> {
  if (!isDatabaseConfigured()) {
    return "not_configured";
  }

  try {
    await getPrismaClient().$queryRaw`SELECT 1`;
    return "ok";
  } catch {
    return "unreachable";
  }
}

export async function disconnectPrisma() {
  if (!prisma) {
    return;
  }

  await prisma.$disconnect();
  prisma = undefined;
}
