export type BookLeaf = { mediaIndex: number; half: "whole" | "left" | "right"; hard: boolean };

export type BookDisplayProfile = "standard" | "chariot";

// The manual specifies 1280 x 800 spread artwork, not a verified projector output mode.
export function bookPageSize(profile: BookDisplayProfile) {
  return profile === "chariot" ? { width: 640, height: 800 } : { width: 500, height: 700 };
}

export function bookKeyStep(key: string, rtl: boolean): number | null {
  if (key === "PageDown" || key === (rtl ? "ArrowLeft" : "ArrowRight")) return 1;
  if (key === "PageUp" || key === (rtl ? "ArrowRight" : "ArrowLeft")) return -1;
  return null;
}

// Keep each stored scan as one navigation step, including pre-scanned spreads.
// Only the display windows are split; the source asset stays intact.
export function bookLeaves(count: number, rtl: boolean): BookLeaf[] {
  if (count < 1) return [];
  const leaves: BookLeaf[] = [{ mediaIndex: 0, half: "whole", hard: true }];
  for (let index = 1; index < count - 1; index++) {
    leaves.push({ mediaIndex: index, half: rtl ? "right" : "left", hard: false });
    leaves.push({ mediaIndex: index, half: rtl ? "left" : "right", hard: false });
  }
  if (count > 1) leaves.push({ mediaIndex: count - 1, half: "whole", hard: true });
  return leaves;
}

export function leafForScan(index: number): number { return index === 0 ? 0 : index * 2 - 1; }

export function bookPointer(clientX: number, clientY: number, bounds: { left: number; top: number; width: number }, rtl: boolean) {
  return { x: rtl ? bounds.width - (clientX - bounds.left) : clientX - bounds.left, y: clientY - bounds.top };
}
