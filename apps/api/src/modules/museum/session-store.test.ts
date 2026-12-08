import { describe, expect, it } from "vitest";
import { clearMuseumSession, getMuseumSession, selectMuseumRecord, setMuseumBookPage } from "./session-store";

describe("museum session store", () => {
  it("selects only published records for display", async () => {
    await clearMuseumSession();
    await expect(selectMuseumRecord("rec_unpublished_guard")).resolves.toBeUndefined();
    await expect(getMuseumSession()).resolves.toMatchObject({ mode: "ATTRACT" });

    const selected = await selectMuseumRecord("rec_mohamed_hawaj_001");
    expect(selected?.mode).toBe("REVEAL");
    expect(selected?.record?.id).toBe("rec_mohamed_hawaj_001");
    expect(selected?.bookPageIndex).toBe(0);
    expect(selected?.revision).toBeGreaterThan(0);

    const cleared = await clearMuseumSession();
    expect(cleared.mode).toBe("ATTRACT");
    expect(cleared.revision).toBeGreaterThan(selected?.revision ?? 0);
  });

  it("synchronizes book navigation and resets it for each selected record", async () => {
    await clearMuseumSession();
    const selected = await selectMuseumRecord("rec_mohamed_hawaj_001");
    expect(selected?.mode).toBe("REVEAL");

    const changed = await setMuseumBookPage(0);
    expect(changed?.bookPageIndex).toBe(0);
    expect(changed?.revision).toBeGreaterThan(selected?.revision ?? 0);
    await expect(getMuseumSession()).resolves.toMatchObject({ bookPageIndex: 0 });

    const clamped = await setMuseumBookPage(999);
    expect(clamped?.bookPageIndex).toBe(0);

    const nextRecord = await selectMuseumRecord("rec_al_hawaj_family");
    expect(nextRecord?.bookPageIndex).toBe(0);
  });
});
