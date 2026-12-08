import type { MuseumSessionState } from "@wathiqa/shared-types";
import { getPrismaClient, isDatabaseConfigured } from "../database/prisma";
import { findPublishedRecord } from "../public-records/sample-records";

const sessionId = "primary";
let memorySession: {
  recordId?: string;
  selectedAt?: string;
  bookPageIndex: number;
  revision: number;
  updatedAt: string;
} = {
  bookPageIndex: 0,
  revision: 0,
  updatedAt: new Date(0).toISOString(),
};

export async function selectMuseumRecord(recordId: string): Promise<MuseumSessionState | undefined> {
  const record = await findPublishedRecord(recordId);
  if (!record) return undefined;

  const now = new Date();
  if (isDatabaseConfigured()) {
    const session = await getPrismaClient().museumSession.upsert({
      where: { id: sessionId },
      create: { id: sessionId, recordId, selectedAt: now, bookPageIndex: 0, revision: 1 },
      update: { recordId, selectedAt: now, bookPageIndex: 0, revision: { increment: 1 } },
    });
    return {
      mode: "REVEAL",
      record,
      ...(session.selectedAt ? { selectedAt: session.selectedAt.toISOString() } : {}),
      updatedAt: session.updatedAt.toISOString(),
      revision: session.revision,
      bookPageIndex: session.bookPageIndex,
    };
  }

  memorySession = {
    recordId,
    selectedAt: now.toISOString(),
    bookPageIndex: 0,
    revision: memorySession.revision + 1,
    updatedAt: now.toISOString(),
  };
  return toSessionState(memorySession, record);
}

export async function clearMuseumSession(): Promise<MuseumSessionState> {
  const now = new Date();
  if (isDatabaseConfigured()) {
    const session = await getPrismaClient().museumSession.upsert({
      where: { id: sessionId },
      create: { id: sessionId, bookPageIndex: 0, revision: 1 },
      update: { recordId: null, selectedAt: null, bookPageIndex: 0, revision: { increment: 1 } },
    });
    return {
      mode: "ATTRACT",
      updatedAt: session.updatedAt.toISOString(),
      revision: session.revision,
      bookPageIndex: 0,
    };
  }

  memorySession = {
    bookPageIndex: 0,
    revision: memorySession.revision + 1,
    updatedAt: now.toISOString(),
  };
  return toSessionState(memorySession);
}

export async function getMuseumSession(): Promise<MuseumSessionState> {
  if (isDatabaseConfigured()) {
    const session = await getPrismaClient().museumSession.findUnique({ where: { id: sessionId } });
    if (!session) return { mode: "ATTRACT", revision: 0 };
    if (!session.recordId) {
      return {
        mode: "ATTRACT",
        updatedAt: session.updatedAt.toISOString(),
        revision: session.revision,
        bookPageIndex: 0,
      };
    }

    const record = await findPublishedRecord(session.recordId);
    if (!record) {
      return clearMuseumSession();
    }
    return {
      mode: "REVEAL",
      record,
      ...(session.selectedAt ? { selectedAt: session.selectedAt.toISOString() } : {}),
      updatedAt: session.updatedAt.toISOString(),
      revision: session.revision,
      bookPageIndex: session.bookPageIndex,
    };
  }

  if (!memorySession.recordId) return toSessionState(memorySession);
  const record = await findPublishedRecord(memorySession.recordId);
  if (!record) return clearMuseumSession();
  return toSessionState(memorySession, record);
}

export async function setMuseumBookPage(bookPageIndex: number): Promise<MuseumSessionState | undefined> {
  const current = await getMuseumSession();
  if (current.mode !== "REVEAL" || !current.record) return undefined;

  const pageCount = current.record.mediaItems.filter(
    (item) => item.collection === "BOOK" && item.status === "READY"
  ).length;
  const resolvedIndex = Math.max(0, Math.min(bookPageIndex, Math.max(0, pageCount - 1)));
  const now = new Date();

  if (isDatabaseConfigured()) {
    const session = await getPrismaClient().museumSession.update({
      where: { id: sessionId },
      data: { bookPageIndex: resolvedIndex, revision: { increment: 1 } },
    });
    return {
      ...current,
      bookPageIndex: session.bookPageIndex,
      updatedAt: session.updatedAt.toISOString(),
      revision: session.revision,
    };
  }

  memorySession = {
    ...memorySession,
    bookPageIndex: resolvedIndex,
    revision: memorySession.revision + 1,
    updatedAt: now.toISOString(),
  };
  return toSessionState(memorySession, current.record);
}

function toSessionState(
  session: { selectedAt?: string; bookPageIndex: number; revision: number; updatedAt: string },
  record?: Awaited<ReturnType<typeof findPublishedRecord>>,
): MuseumSessionState {
  return {
    mode: record ? "REVEAL" : "ATTRACT",
    ...(record ? { record } : {}),
    ...(session.selectedAt ? { selectedAt: session.selectedAt } : {}),
    bookPageIndex: session.bookPageIndex,
    updatedAt: session.updatedAt,
    revision: session.revision,
  };
}
