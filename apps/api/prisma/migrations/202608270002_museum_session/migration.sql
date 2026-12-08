CREATE TABLE "museum_sessions" (
    "id" TEXT NOT NULL,
    "recordId" TEXT,
    "selectedAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "museum_sessions_pkey" PRIMARY KEY ("id")
);
