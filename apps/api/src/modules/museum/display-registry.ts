import {
  MUSEUM_SCREEN_KINDS,
  type Locale,
  type MuseumDisplayHealth,
  type MuseumDisplayHeartbeat,
  type MuseumDisplayStatus,
  type MuseumScreenKind
} from "@wathiqa/shared-types";
import { getPrismaClient, isDatabaseConfigured } from "../database/prisma";

interface StoredDisplay extends MuseumDisplayHeartbeat {
  lastSeenAt: string;
  userAgent?: string | undefined;
}

const memoryDisplays = new Map<MuseumScreenKind, StoredDisplay>();

export async function registerMuseumDisplay(
  heartbeat: MuseumDisplayHeartbeat,
  userAgent?: string
): Promise<MuseumDisplayStatus> {
  const now = new Date();

  if (isDatabaseConfigured()) {
    const display = await getPrismaClient().museumDisplay.upsert({
      where: { screen: heartbeat.screen },
      create: {
        screen: heartbeat.screen,
        instanceId: heartbeat.instanceId,
        locale: heartbeat.locale,
        route: heartbeat.route,
        userAgent: userAgent ?? null,
        lastSeenAt: now
      },
      update: {
        instanceId: heartbeat.instanceId,
        locale: heartbeat.locale,
        route: heartbeat.route,
        userAgent: userAgent ?? null,
        lastSeenAt: now
      }
    });

    return toDisplayStatus({
      screen: toMuseumScreen(display.screen),
      instanceId: display.instanceId,
      locale: toLocale(display.locale),
      route: display.route,
      lastSeenAt: display.lastSeenAt.toISOString(),
      ...(display.userAgent ? { userAgent: display.userAgent } : {})
    }, now);
  }

  const display: StoredDisplay = {
    ...heartbeat,
    lastSeenAt: now.toISOString(),
    ...(userAgent ? { userAgent } : {})
  };
  memoryDisplays.set(heartbeat.screen, display);
  return toDisplayStatus(display, now);
}

export async function getMuseumDisplayHealth(): Promise<MuseumDisplayHealth> {
  const now = new Date();
  let displays: StoredDisplay[];

  if (isDatabaseConfigured()) {
    const stored = await getPrismaClient().museumDisplay.findMany();
    displays = stored.map((display) => ({
      screen: toMuseumScreen(display.screen),
      instanceId: display.instanceId,
      locale: toLocale(display.locale),
      route: display.route,
      lastSeenAt: display.lastSeenAt.toISOString(),
      ...(display.userAgent ? { userAgent: display.userAgent } : {})
    }));
  } else {
    displays = [...memoryDisplays.values()];
  }

  const byScreen = new Map(displays.map((display) => [display.screen, display]));
  return {
    generatedAt: now.toISOString(),
    offlineAfterSeconds: offlineAfterSeconds(),
    displays: MUSEUM_SCREEN_KINDS.map((screen) => {
      const display = byScreen.get(screen);
      return display ? toDisplayStatus(display, now) : { screen, online: false };
    })
  };
}

function toDisplayStatus(display: StoredDisplay, now: Date): MuseumDisplayStatus {
  const ageMs = now.getTime() - new Date(display.lastSeenAt).getTime();
  return {
    screen: display.screen,
    online: ageMs <= offlineAfterSeconds() * 1000,
    instanceId: display.instanceId,
    locale: display.locale,
    route: display.route,
    lastSeenAt: display.lastSeenAt
  };
}

function offlineAfterSeconds() {
  const configured = Number(process.env.MUSEUM_DISPLAY_OFFLINE_SECONDS ?? 18);
  return Number.isFinite(configured) ? Math.min(120, Math.max(10, Math.round(configured))) : 18;
}

function toMuseumScreen(value: string): MuseumScreenKind {
  return MUSEUM_SCREEN_KINDS.includes(value as MuseumScreenKind) ? value as MuseumScreenKind : "document";
}

function toLocale(value: string): Locale {
  return value === "en" ? "en" : "ar";
}
