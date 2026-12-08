CREATE TABLE "museum_displays" (
    "screen" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "userAgent" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "museum_displays_pkey" PRIMARY KEY ("screen")
);

CREATE INDEX "museum_displays_lastSeenAt_idx" ON "museum_displays"("lastSeenAt");
